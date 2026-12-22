// Copyright © The Daybrite Project, SPDX-License-Identifier: MPL-2.0
// Runs once, in the bundled editor site. Never interpret document text as markup.
'use strict'
if(window.dayEditor?.extensionApi!==config.extensionApi)return false
const {labels:L,icons,examples,css} = config
const ch = window.dayChannel
const style = document.createElement('style')
style.textContent = css
document.head.append(style)
const root = document.documentElement
const main = document.querySelector('main')
function node(tag, cls, text) {
  const el = document.createElement(tag)
  if (cls) el.className = cls
  if (text != null) el.textContent = text
  return el
}
function icon(key) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 24 24')
  svg.setAttribute('aria-hidden','true')
  const path = document.createElementNS(svg.namespaceURI,'path')
  path.setAttribute('d',icons[key] || icons.plain)
  svg.append(path)
  return svg
}
function label(el,text) {
  el.setAttribute('aria-label',text)
  el.title=text
  return el
}
function button(key, fn, text, glyph=key) {
  const b=node('button',text?'with-label':'icon')
  label(b,text?.trim() || L[key])
  if (icons[glyph]) b.append(icon(glyph))
  if (text) b.append(node('span','',text))
  b.dataset.action=key
  b.onclick=()=>fn ? fn() : command(key)
  return b
}
function input(key,type='text') {
  const el=label(node('input'),L[key])
  el.type=type
  el.id=key
  if(type==='text') el.placeholder=L[key]
  return el
}
function select(key,choices,value,change) {
  const el=label(node('select'),L[key])
  el.id=key
  if(key.startsWith("mobile_")) label(el,L[key==="mobile_encoding"?"encoding":"line_ending"])
  for(const item of choices) {
    const title=key==='appearance'?themeName(item):L[item]||String(item)
    const opt=node('option','',title)
    opt.value=item
    el.append(opt)
  }
  el.value=value
  el.onchange=()=>change(el.value)
  return el
}
function section(name) {return node('h2','',L[name])}
const bar=node('header'), body=node('div','layout'), side=node('aside'), content=node('section','content')
const tabs=label(node('nav','tabs'),L.documents), foot=node('footer'), toast=node('output','notice')
const shelf=node('div','shelf'), outline=node('div','outline'), top=node('div','top')
const fly=node('section','fly'), findBar=node('section','findbar'), shade=node('div','shade')
const modal=node('div','modal'), overlay=node('div','overlay')
const exit=button('exit_focus')
modal.setAttribute('role','dialog')
modal.setAttribute('aria-modal','true')
toast.setAttribute('role','status')
toast.hidden=fly.hidden=findBar.hidden=overlay.hidden=true
const badge=node('div','brand')
badge.append(icon('mark'))
top.append(badge,node('strong','',L.workspace),button('new_doc'),button('open'))
side.append(top,section('documents'),shelf,section('outline'),outline)
const rail=node('div','rail')
rail.append(button('sidebar'),button('new_doc'),button('open'),button('save'),node('i','divider'),button('undo'),button('redo'))
const tools=node('div','tools')
tools.append(button('find'),button('focus'),button('settings'),button('file_actions'))
const fileTitle=node('strong','title')
bar.append(rail,fileTitle,tools)
const page=node('div','page')
main.replaceWith(body)
content.append(bar,tabs,findBar,page,foot)
page.append(main,exit)
body.append(side,shade,content)
overlay.append(modal)
document.body.append(fly,overlay,toast)
const mobile=matchMedia('(max-width: 760px)')
shade.onclick=()=>root.classList.remove('drawer')
let prefs, docs=[], current, closed, recent=[], serial=0, captureTimer, refreshTimer, noticeTimer
let working=null, panel='', confirmAction, lastTitle='', recoveryQueue=Promise.resolve()
let dark=config.dark
const registry=new dayEditor.ExtensionRegistry()
const catalog=Symbol()
const languageName=key=>key==='plain'?L.plain:key==='markdown'?L.markdown:registry.languages.get(key)?.label
const themeName=key=>['system','daylight','midnight','forest','sepia'].includes(key)?L[key]:registry.themes.get(key)?.label
document.addEventListener('day-syntax-error',()=>notify('syntax_error'))
const defaults=()=>({theme:'system',size:15,indent:4,numbers:true,font:'mono',words:'',colors:{},modes:{},sidebar:true})
function language(name) { return registry.detect(name) }
function glyph(d) { return ['markdown','json','plain'].includes(d.lang) ? d.lang : 'code' }
function notify(key) {
  clearTimeout(noticeTimer)
  toast.textContent=L[key]
  toast.hidden=false
  noticeTimer=setTimeout(()=>toast.hidden=true,4800)
}
function options(d) {
  const prose=d.lang==='plain'||d.lang==='markdown'
  const mode=prefs.modes[d.lang]||{}
  return {label:L.editor+' · '+d.name, language:d.lang, numbers:prefs.numbers, indent:prefs.indent,
    spellcheck:mode.spellcheck ?? prose, wrap:mode.wrap ?? prose, words:prefs.words.split(/[,\s]+/).filter(Boolean)}
}
function appearance() {
  const theme=prefs.theme==='system'?(dark?'midnight':'daylight'):prefs.theme
  registry.appearance(theme,dark,prefs.colors[theme])
  root.dataset.font=prefs.font
  root.style.setProperty('--font-size',prefs.size+'px')
  root.classList.toggle('collapsed',!prefs.sidebar)
}
function configure() {
  appearance()
  cm.configure(options(current))
  status()
  ch.request('settings',prefs).catch(()=>notify('save_error'))
}
function mode(key, value) {
  prefs.modes[current.lang]={...prefs.modes[current.lang],[key]:value}
  configure()
}
const cm=dayEditor.create(main,(state,changed)=>{
  if(!current) return
  current.state=state
  if(changed) {
    refreshDirty(current)
    clearTimeout(refreshTimer)
    refreshTimer=setTimeout(analyze,180)
    recoverSoon()
  }
  status()
},registry)
const view=cm.view
function refreshDirty(d) {
  const before=d.dirty
  d.dirty=!d.base || !d.state.doc.eq(d.base) || d.eol!==d.originalEol || d.bom!==d.originalBom
  if(before!==d.dirty) list()
}
function add(name,text='',id=null,example=false,recover=false) {
  const lang=language(name)
  const eol=text.includes('\r\n')?'crlf':text.includes('\r')?'cr':'lf'
  const bom=text.charCodeAt(0)===0xfeff
  const d={name,id,example,lang,eol,bom,originalEol:eol,originalBom:bom,dirty:recover,scroll:0}
  d.state=cm.state(bom?text.slice(1):text,options(d))
  d.base=recover?null:d.state.doc
  docs.push(d)
  return d
}
function newDocument() {
  let name
  do {name=L.untitled+' '+(++serial)+'.txt'} while(docs.some(d=>d.name===name))
  activate(add(name))
}
function samples() {
  let first
  for(const sample of examples) {
    const d=docs.find(d=>d.example && d.name===sample.name)||add(sample.name,sample.text,null,true)
    first=first||d
  }
  activate(first,false)
}
function activate(d,focus=true) {
  if(!d) return
  if(current) current.scroll=view.scrollDOM.scrollTop
  hidePanel()
  root.classList.remove('drawer')
  current=d
  cm.activate(d.state,options(d))
  d.state=view.state
  root.dataset.language=d.lang
  list()
  analyze()
  if(focus) view.focus()
  requestAnimationFrame(()=>{ if(current===d) view.scrollDOM.scrollTop=d.scroll })
}
function list() {
  tabs.replaceChildren()
  shelf.replaceChildren()
  for(const d of docs) {
    for(const dest of [tabs,shelf]) {
      const row=node('div','doc'+(d===current?' selected':''))
      const b=button('document',()=>activate(d),d.name,glyph(d))
      b.title=d.name
      b.dataset.lang=d.lang
      if(d===current) b.setAttribute('aria-current','page')
      row.append(b)
      // A bare <i> has no role, so screen readers drop its aria-label without one.
      if(d.dirty) {const dot=label(node('i','dot'),L.unsaved);dot.setAttribute('role','img');row.append(dot)}
      // Every tab has a close button: name the document it closes.
      if(dest===tabs) row.append(label(button('close',()=>closeDoc(d)),L.close+' · '+d.name))
      dest.append(row)
    }
  }
  const selected=tabs.querySelector('.selected')
  if(selected) {
    if(selected.offsetLeft < tabs.scrollLeft) tabs.scrollLeft=selected.offsetLeft
    else if(selected.offsetLeft+selected.offsetWidth>tabs.scrollLeft+tabs.clientWidth)
      tabs.scrollLeft=selected.offsetLeft+selected.offsetWidth-tabs.clientWidth
  }
  fileTitle.textContent=current.name+(current.dirty?' •':'')
  document.title=fileTitle.textContent
  if(lastTitle!==document.title) {
    lastTitle=document.title
    ch.request('title',lastTitle).catch(()=>{})
  }
}
const locationButton=button('go_to',null,' '), stats=node('span','stats')
const spell=button('spelling'),wrap=button('wrap')
const syntax=select('syntax',[],'plain',v=>{
  current.manual=true
  current.lang=v
  root.dataset.language=v
  configure()
  analyze()
  list()
  view.focus()
})
const ending=select('line_ending',['lf','crlf','cr'],'lf',v=>metadata('eol',v))
const encoding=select('encoding',['utf8','bom'],'utf8',v=>metadata('bom',v==='bom'))
function metadata(key,v) {current[key]=v;refreshDirty(current);recoverSoon()}
foot.append(syntax,locationButton,stats,node('div','spacer'),encoding,ending,wrap,spell)
function status() {
  const state=current.state, selection=state.selection
  const head=selection.main.head, line=state.doc.lineAt(head)
  locationButton.textContent=L.line+' '+line.number+'   '+L.column+' '+(head-line.from+1)
  const n=selection.ranges.reduce((n,r)=>n+r.to-r.from,0)
  stats.textContent=selection.ranges.length>1?L.cursors+' '+selection.ranges.length:
    n?L.selection+' '+n:(current.count||'')
  syntax.value=current.lang; ending.value=current.eol; encoding.value=current.bom?'bom':'utf8'
  const config=options(current)
  wrap.setAttribute('aria-pressed',config.wrap)
  spell.setAttribute('aria-pressed',config.spellcheck)
  for(const el of outline.children) el.classList.toggle('here',+el.dataset.line<=line.number &&
    (!el.nextElementSibling || +el.nextElementSibling.dataset.line>line.number))
}
function analyze() {
  const d=current, doc=d.state.doc
  outline.replaceChildren()
  // Limit auxiliary work independently of the virtualized editor.
  if(doc.length<400000) {
    const text=doc.toString()
    d.count=L.words+' '+(text.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)||[]).length+'   '+L.characters+' '+Array.from(text).length
  } else d.count=L.characters+' '+doc.length
  for(let i=1;i<=Math.min(6000,doc.lines)&&outline.childElementCount<100;i++) {
    const text=doc.line(i).text.slice(0,240)
    const m=d.lang==='markdown'?/^(#{1,6})\s+(.+)/.exec(text):
      /^\s*(?:(?:pub|export|async|static)\s+)*(fn|function|def|class|struct|enum|impl|interface|type|const)\s+([\w$]+)/.exec(text)||
      /^\s*(")([^"]+)"\s*:/.exec(text)
    if(!m)continue
    const b=button('symbol',()=>{root.classList.remove('drawer');cm.line(i)},m[2],d.lang==='markdown'?'heading':'code')
    b.dataset.line=i
    if(m[1].length>1 && m[1][0]==='#') b.classList.add('nested')
    outline.append(b)
  }
  if(!outline.childElementCount) outline.append(node('p','empty',L.no_outline))
  status()
}
function printed(d) {
  const eol={crlf:'\r\n',lf:'\n',cr:'\r'}[d.eol]
  return (d.bom?'\ufeff':'')+d.state.doc.sliceString(0,undefined,eol)
}
function recoverSoon() {
  clearTimeout(captureTimer)
  captureTimer=setTimeout(recovery,500)
}
function recovery() {
  clearTimeout(captureTimer)
  const dirty=docs.filter(d=>d.dirty)
  if(dirty.reduce((n,d)=>n+d.state.doc.length,0)>262144) {notify('restore_error');return Promise.resolve()}
  const bytes=new TextEncoder().encode(dirty.length?JSON.stringify(dirty.map(d=>({name:d.name,text:printed(d),lang:d.lang}))):'')
  if(bytes.length>262144) {notify('restore_error');return Promise.resolve()}
  recoveryQueue=recoveryQueue.then(()=>ch.sendBytes('recovery',bytes)).catch(()=>notify('restore_error'))
  return recoveryQueue
}
document.addEventListener('visibilitychange',()=>{if(document.hidden && captureTimer) recovery()})
function choice(title,name,keys,field) {
  return new Promise(resolve=>{
    hidePanel()
    overlay.hidden=false
    modal.replaceChildren(node('strong','',L[title]),node('p','',name))
    if(field) modal.append(field)
    label(modal,L[title])
    confirmAction=key=>{
      confirmAction=null
      overlay.hidden=true
      view.focus()
      resolve(key)
    }
    for(const key of keys) modal.append(button(key,()=>confirmAction(key),L[key],null))
    if(field) {field.focus();field.select()} else modal.querySelector('button').focus()
  })
}
// Mobile WebKit consumes user activation before an asynchronous native
// round trip can show a file chooser. Open it in the original click handler.
function browserOpen() {
  const picker=node('input')
  picker.type='file'
  picker.multiple=true
  picker.onchange=async()=>{
    for(const file of picker.files) {
      try {
        if(file.size>33554432)throw Error('Size')
        const bytes=await file.arrayBuffer()
        const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)
        if(text.includes('\0'))throw Error('Binary')
        const d=add(file.name,text)
        d.downloadName=true
        activate(d)
      } catch {notify('open_error')}
    }
  }
  picker.hidden=true
  picker.oncancel=()=>picker.remove()
  picker.addEventListener('change',()=>picker.remove(),{once:true})
  document.body.append(picker)
  picker.click()
}
async function downloadName(d,copy) {
  let name=d.name
  if(copy || !d.downloadName) {
    const field=input('file_name')
    field.value=name
    const answer=await choice('save_as',L.file_name,['cancel','download'],field)
    if(answer!=='download')return null
    name=field.value.trim()
    if(!name || /[\\/\0]/.test(name))throw Error('Name')
  }
  return name
}
// The page can receive a file before the native picker request itself
// resolves. Queue dependent operations until the host acknowledges it.
function startIO() {
  let resolve
  working=new Promise(done=>{resolve=done})
  bar.setAttribute('aria-busy','true')
  return ()=>{
    bar.setAttribute('aria-busy','false')
    working=null
    resolve()
  }
}
async function save(d,copy=false) {
  while(working) await working
  if(!docs.includes(d)) return false
  const finish=startIO()
  const text=d.state.doc, bom=d.bom, eol=d.eol
  try {
    const bytes=new TextEncoder().encode(printed(d))
    if(bytes.length>33554432) {notify('save_limit');return false}
    const name=config.web ? await downloadName(d,copy) : d.name
    if(!name)return false
    await ch.sendBytes('save',bytes)
    const r=await ch.request('save',{id:d.id,copy,name},{timeout:600000})
    if(!r) return false
    if(config.web) {d.downloadName=true;r.name=name}
    d.id=r.id
    if(r.name && r.name!==d.name) {
      d.name=r.name
      d.lang=language(d.name)
      if(current===d) {root.dataset.language=d.lang;cm.configure(options(d))}
    }
    d.example=false
    recent=r.recent
    d.base=text
    d.originalBom=bom; d.originalEol=eol
    refreshDirty(d)
    list()
    status()
    await recovery()
    notify(config.web?'download_started':'saved')
    return !d.dirty
  } catch(error) {
    notify(error.message==='Conflict'?'conflict':'save_error')
    return false
  } finally {finish()}
}
async function accepted(d) {
  if(!d.dirty) return true
  const answer=await choice('confirm_close',d.name,['cancel','discard','save'])
  return answer==='discard'||(answer==='save' && await save(d))
}
async function closeDoc(d,blank=true) {
  while(working) await working
  if(confirmAction || !docs.includes(d) || !await accepted(d)) return false
  const at=docs.indexOf(d)
  if(at<0)return false
  closed=d
  if(d.id!=null) ch.request('forget',d.id).catch(()=>{})
  d.id=null
  docs.splice(at,1)
  if(!docs.length) {current=null;if(blank)newDocument()}
  else if(current===d) activate(docs[Math.min(docs.length-1,at)])
  else list()
  await recovery()
  return true
}
async function closeAll(quit) {
  while(working) await working
  if(confirmAction) return false
  for(const d of [...docs]) if(!await closeDoc(d,false)) return false
  if(!quit)newDocument()
  return true
}
async function open(index) {
  if(config.web) return browserOpen()
  while(working) await working
  const finish=startIO()
  try {await ch.request(index==null?'open':'recent',index,{timeout:600000})}
  catch {notify('open_error')}
  finally {finish()}
}
function hidePanel() {
  panel=''
  fly.hidden=true
  fly.replaceChildren()
}
function showPanel(key) {
  if(panel===key) {hidePanel();view.focus();return false}
  hidePanel()
  panel=key
  fly.hidden=false
  fly.dataset.panel=key
  label(fly,L[key])
  const title=section(key)
  title.append(button('close',()=>{hidePanel();view.focus()}))
  fly.append(title)
  return true
}
// Loaded packs, including the built-in catalog, follow the same data-only path.
const installed=new Map()
let modifying=false
function encode(bytes) {
  let data=''
  for(let n=0;n<bytes.length;n+=16384)data+=String.fromCharCode(...bytes.subarray(n,n+16384))
  return btoa(data)
}
function restorePackages(bytes) {
  try {
    for(const {name,encoded,enabled} of JSON.parse(new TextDecoder().decode(bytes))) {
      try {
        registry.register(name,Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)))
        registry.enable(name,enabled)
        installed.set(name,{name,encoded,enabled})
      } catch {notify('extension_error')}
    }
  } catch {notify('storage_error')}
}
async function changePacks(next,commit,rollback=()=>{}) {
  if(modifying)return
  modifying=true
  try {
    const bytes=new TextEncoder().encode(JSON.stringify(next))
    if(bytes.length>2097152)throw Error('Storage')
    await ch.sendBytes('packages',bytes)
    commit()
    refreshExtensions()
  } catch {
    rollback()
    notify('storage_error')
  } finally {
    modifying=false
    if(panel==='extensions'){hidePanel();extensionPanel()}
  }
}
async function install(name,bytes) {
  if(modifying)return
  try {
    if(!name || bytes.length>1048576)throw Error('Limit')
    const pack=registry.register(name,bytes)
    // Activate only after the host acknowledges durable storage.
    registry.enable(name,false)
    const entry={name,encoded:encode(bytes),enabled:true}
    await changePacks([...installed.values(),entry],()=>{
      installed.set(name,entry)
      registry.enable(name,true)
      if(pack.themes.size===1)prefs.theme=pack.themes.keys().next().value
    },()=>registry.remove(name))
  } catch {notify('extension_error')}
}
async function importPack() {
  if(config.web) {
    const picker=node('input')
    picker.type='file'
    picker.onchange=async()=>{
      try {
        const file=picker.files[0]
        if(!file||file.size>1048576)throw Error('Limit')
        await install(file.name,new Uint8Array(await file.arrayBuffer()))
      } catch {notify('extension_error')}
    }
    picker.hidden=true
    picker.oncancel=()=>picker.remove()
    picker.addEventListener('change',()=>picker.remove(),{once:true})
    document.body.append(picker)
    picker.click()
  } else {
    if(working)return
    const finish=startIO()
    try {
      const name=await ch.request('import',null,{timeout:600000})
      if(name)await install(name,inbound.get('import').bytes)
    } catch {notify('extension_error')}
    finally {inbound.delete('import');finish()}
  }
}
function refreshExtensions() {
  syntax.replaceChildren()
  for(const key of ['plain',...registry.languages.keys()]) {
    const opt=node('option','',languageName(key))
    opt.value=key
    syntax.append(opt)
  }
  for(const d of docs) {
    if(!registry.languages.has(d.lang) && d.lang!=='plain')d.lang=language(d.name)
    else if(!d.manual && d.lang==='plain')d.lang=language(d.name)
  }
  if(!registry.themes.has(prefs.theme))prefs.theme='system'
  if(current){
    root.dataset.language=current.lang
    configure()
    analyze()
    list()
  }
}
function extensionPanel() {
  if(!showPanel('extensions'))return
  const add=button('install_extension',importPack,L.install_extension,'open')
  add.disabled=modifying
  fly.append(add,node('p','hint',L.extension_hint))
  if(installed.size)fly.append(section('installed'))
  for(const {name,enabled} of installed.values()) {
    const group=node('div','pack')
    const row=node('div','row')
    const toggle=label(node('input'),L.extension_enabled+' · '+name)
    toggle.type='checkbox'
    toggle.checked=enabled
    toggle.disabled=modifying
    toggle.onchange=()=>changePacks([...installed.values()].map(p=>p.name===name?{...p,enabled:!enabled}:p),()=>{
      registry.enable(name,!enabled)
      installed.get(name).enabled=!enabled
    })
    const remove=button('remove_extension',async()=>{
      if(await choice('remove_extension',name,['cancel','remove_extension'])==='remove_extension') {
        await changePacks([...installed.values()].filter(p=>p.name!==name),()=>{
          registry.remove(name);installed.delete(name)
        })
      }
      extensionPanel()
    },L.remove_extension,null)
    label(remove,L.remove_extension+' · '+name)
    remove.disabled=modifying
    row.append(toggle,remove)
    group.append(node('strong','',name),row)
    fly.append(group)
  }
  const filter=input('filter')
  const results=node('div','results')
  fly.append(filter,results)
  const search=()=>{
    results.replaceChildren()
    for(const kind of ['themes','languages']) {
      const theme=kind==='themes'
      const display=theme?themeName:languageName
      const query=filter.value.trim().toLowerCase()
      const choices=[...registry[kind].values()].filter(d=>
        [display(d.id),d.id,...d.extensions||[],...d.filenames||[]].join(' ').toLowerCase().includes(query))
      if(!choices.length)continue
      results.append(section(kind))
      for(const item of choices) {
        const el=button(kind,()=>{
          if(theme){prefs.theme=item.id;configure()}
          else {syntax.value=item.id;syntax.onchange()}
          for(const option of results.querySelectorAll('button[data-action="'+kind+'"]'))
            option.setAttribute('aria-pressed',option===el)
          el.focus({preventScroll:true})
        },display(item.id),theme?null:'code')
        el.setAttribute('aria-pressed',item.id===(theme?root.dataset.theme:current.lang))
        if(theme) {
          const swatch=node('i','swatch')
          swatch.style.background=item.colors['editor.background']||'var(--paper)'
          swatch.style.borderColor=item.colors['editor.foreground']||'var(--ink)'
          el.prepend(swatch)
        } else el.append(node('small','',item.extensions.slice(0,3).join(' ')))
        results.append(el)
      }
    }
  }
  filter.oninput=search
  search()
  add.focus({preventScroll:true})
}


function settings() {
  if(!showPanel('settings'))return
  function row(key,control) {
    const r=node('label','row',L[key])
    r.append(control)
    fly.append(r)
  }
  function toggle(key,checked,fn) {
    const control=input(key,'checkbox')
    control.checked=checked
    control.onchange=()=>fn(control.checked)
    row(key,control)
  }
  row('appearance',select('appearance',['system',...registry.themes.keys()],prefs.theme,v=>{
    prefs.theme=v;configure();hidePanel();settings()
  }))
  fly.append(button('extensions',extensionPanel,L.extensions,'code'))
  row('font',select('font',['mono','sans','serif'],prefs.font,v=>{prefs.font=v;configure()}))
  row('font_size',select('font_size',[12,13,14,15,16,17,18,20,22,24,28,32],prefs.size,v=>{prefs.size=+v;configure()}))
  row('tab_size',select('tab_size',[2,4,8],prefs.indent,v=>{prefs.indent=+v;configure()}))
  if(mobile.matches) {
    row('encoding',select('mobile_encoding',['utf8','bom'],encoding.value,v=>{encoding.value=v;metadata('bom',v==='bom')}))
    row('line_ending',select('mobile_ending',['lf','crlf','cr'],ending.value,v=>{ending.value=v;metadata('eol',v)}))
  }
  toggle('numbers',prefs.numbers,v=>{prefs.numbers=v;configure()})
  fly.append(node('h2','',languageName(current.lang)))
  toggle('wrap',options(current).wrap,v=>mode('wrap',v))
  toggle('spelling',options(current).spellcheck,v=>mode('spellcheck',v))
  fly.append(node('p','hint',L.spell_hint),section('highlights'))
  const words=input('highlights')
  words.value=prefs.words
  words.maxLength=512
  words.oninput=()=>{prefs.words=words.value;configure()}
  fly.append(words,node('p','hint',L.highlight_help))
  for(const [prop,key] of [['highlight','highlight_color'],['keyword','keyword'],['string','string_color']]) {
    const swatch=input(key,'color')
    const theme=root.dataset.theme
    swatch.value=getComputedStyle(root).getPropertyValue('--'+prop).trim()
    swatch.oninput=()=>{
      prefs.colors[theme]={...prefs.colors[theme],[prop]:swatch.value}
      configure()
    }
    row(key,swatch)
  }
  fly.append(button('reset',()=>{prefs=defaults();configure();hidePanel();settings()},L.reset))
  fly.querySelector('select').focus()
}
function actions() {
  if(!showPanel('file_actions'))return
  function line(key,fn,disabled=false) {
    const b=button(key,()=>{hidePanel();fn?fn():command(key)},L[key])
    b.disabled=disabled
    fly.append(b)
  }
  for(const key of ['new_doc','open','save','save_as','save_all','duplicate_doc']) line(key)
  line('restore',null,!current.dirty || !current.base)
  line('reopen',null,!closed)
  line('close');line('close_all')
  if(recent.length) {
    fly.append(section('recent'))
    recent.forEach((name,i)=>fly.append(button('recent_file',()=>{hidePanel();open(i)},name,'recent')))
    line('clear_recent',()=>{recent=[];ch.request('clear').catch(()=>{})})
  }
  line('examples')
  fly.append(section('edit_menu'))
  for(const key of ['undo','redo','find','go_to','add_cursor','single_cursor','duplicate_line','toggle_comment','toggle_fold','unfold_all','indent','outdent','select_all']) line(key)
  if(current.lang==='markdown') {
    fly.append(section('markdown'))
    for(const key of ['bold','italic','heading','code','link']) line(key)
  }
  fly.append(section('view_menu'))
  line('focus');line('settings');line('extensions',extensionPanel)
  fly.querySelector('.with-label').focus()
}
function cancelFind() {
  findBar.hidden=true
  findBar.replaceChildren()
  view.focus()
}
function goTo() {
  const n=input('go_to','number')
  n.min='1'
  n.max=current.state.doc.lines
  const jump=()=>{if(n.value && n.checkValidity()) {cm.line(+n.value);cancelFind()}}
  n.onkeydown=e=>{if(e.key==='Enter')jump()}
  findBar.replaceChildren(n,button('go',jump,L.go),button('close',cancelFind))
  findBar.hidden=false
  n.focus()
}
let lastSearch=''
function find() {
  const text=input('find'),replacement=input('replace')
  const summary=node('output','matches')
  const row=node('div','search-row'), other=node('div','search-row')
  const toggles={}
  function search(action) {
    lastSearch=text.value
    const count=cm.query({search:text.value,replace:replacement.value,caseSensitive:toggles.match_case,
      regexp:toggles.regex,wholeWord:toggles.whole_word,literal:!toggles.regex},action)
    summary.textContent=!text.value?'':count<0?L.invalid:L.matches+' '+(count>=10000?'9999+':count)
  }
  const sel=view.state.selection.main
  text.value=sel.empty || sel.to-sel.from>512?lastSearch:view.state.sliceDoc(sel.from,sel.to)
  row.append(text)
  for(const key of ['match_case','whole_word','regex']) {
    const b=button(key,()=>{toggles[key]=!toggles[key];b.setAttribute('aria-pressed',toggles[key]);search()},L[key])
    b.setAttribute('aria-pressed',false)
    other.append(b)
  }
  row.append(button('previous',()=>search('prev')),button('next',()=>search('next')),replacement,
    button('replace',()=>search('replace'),L.replace),button('replace_all',()=>search('all'),L.replace_all),button('close',cancelFind))
  other.append(summary)
  findBar.replaceChildren(row,other)
  findBar.hidden=false
  text.oninput=()=>search()
  text.onkeydown=e=>{if(e.key==='Enter')search(e.shiftKey?'prev':'next')}
  replacement.onkeydown=e=>{if(e.key==='Enter')search('replace')}
  search()
  text.focus();text.select()
}
function format(key) {
  const [left,right]={bold:['**','**'],italic:['*','*'],code:['`','`'],link:['[',']()'],heading:['## ','']}[key]
  const r=view.state.selection.main
  const from=key==='heading'?view.state.doc.lineAt(r.from).from:r.from
  const text=view.state.sliceDoc(from,r.to)
  const cursor=from+left.length+text.length+(key==='link'?2:0)
  view.dispatch({changes:{from,to:r.to,insert:left+text+right},selection:{anchor:cursor},userEvent:'input'})
  view.focus()
}
async function command(key) {
  if(!current || confirmAction)return
  if(key!=='settings'&&key!=='file_actions') hidePanel()
  switch(key) {
    case 'settings':return settings()
    case 'file_actions':return actions()
    case 'sidebar':
      if(mobile.matches) root.classList.toggle('drawer')
      else {prefs.sidebar=!prefs.sidebar;configure()}
      return
    case 'focus':case 'exit_focus': root.classList.toggle('focus');view.focus();return
    case 'new_doc':return newDocument()
    case 'open':return open()
    case 'examples':return samples()
    case 'save':case 'save_as':return save(current,key==='save_as')
    case 'save_all':for(const d of [...docs]) if(d.dirty && !await save(d))break;return
    case 'duplicate_doc':{
      const copy=add(current.name.replace(/(\.[^.]*)?$/,m=>' '+L.copy_name+m),printed(current),null,false,true)
      copy.lang=current.lang;activate(copy);recoverSoon();return
    }
    case 'reopen':if(closed) {docs.push(closed);activate(closed);closed=null;recoverSoon()}return
    case 'restore':{
      const d=current
      if(d.base && await choice('confirm_revert',d.name,['cancel','restore'])==='restore') {
        d.bom=d.originalBom;d.eol=d.originalEol
        view.dispatch({changes:{from:0,to:d.state.doc.length,insert:d.base}})
        refreshDirty(d);recoverSoon();status()
      }
      return
    }
    case 'close':return closeDoc(current)
    case 'close_all':return closeAll(false)
    case 'find':return find()
    case 'go_to':return goTo()
    case 'spelling':return mode('spellcheck',!options(current).spellcheck)
    case 'wrap':return mode('wrap',!options(current).wrap)
    case 'bold':case 'italic':case 'link':case 'code':case 'heading':return format(key)
    default:return cm.execute(({add_cursor:'addCursor',single_cursor:'singleCursor',duplicate_line:'duplicate',
      toggle_fold:'toggleFold',unfold_all:'unfoldAll',toggle_comment:'comment',select_all:'selectAll',indent:'indentMore',outdent:'indentLess'})[key]||key)
  }
}
document.addEventListener('pointerdown',e=>{
  if(panel && !fly.contains(e.target)&&!tools.contains(e.target))hidePanel()
},true)
document.addEventListener('keydown',e=>{
  if(e.isComposing)return
  if(e.key==='Escape') {
    if(confirmAction)confirmAction('cancel')
    else if(panel){hidePanel();view.focus()}
    else if(!findBar.hidden)cancelFind()
    else root.classList.remove('drawer','focus')
    return
  }
  if(confirmAction) {
    if(e.key==='Tab') {
      const buttons=Array.from(modal.querySelectorAll('input,button'))
      buttons[(buttons.indexOf(document.activeElement)+(e.shiftKey?-1:1)+buttons.length)%buttons.length].focus()
      e.preventDefault()
    }
    return
  }
  if((e.ctrlKey||e.metaKey)&&!e.altKey) {
    // Leave text manipulation in the find and settings inputs to the browser.
    if(e.target.matches('input,select') && !['s','f'].includes(e.key.toLowerCase()))return
    const key=e.key.toLowerCase()
    let action=(e.shiftKey?{s:'save_as',t:'reopen',b:'sidebar'}:
      {o:'open',n:'new_doc',s:'save',w:'close',f:'find',h:'find',l:'go_to',',':'settings'})[key]
    if(current?.lang==='markdown'&&!e.shiftKey)action=action||({b:'bold',i:'italic',k:'link'})[key]
    if(action){e.preventDefault();e.stopPropagation();command(action)}
  }
},true)
const inbound=new Map()
ch.onbytes=(method,bytes,part)=>{
  if(!part.offset) inbound.set(method,{chunks:[],size:0})
  const message=inbound.get(method)
  if(!message || message.size!==part.offset || message.size+bytes.length>33554432) throw Error('Offset')
  if(bytes.length) {message.chunks.push(bytes);message.size+=bytes.length}
  if(!part.end)return
  const all=new Uint8Array(message.size)
  let pos=0
  for(const chunk of message.chunks) {all.set(chunk,pos);pos+=chunk.length}
  if(method==='catalog') {
    inbound.delete(method)
    registry.register(catalog,all)
    return
  }
  if(method==='installed') {
    inbound.delete(method)
    restorePackages(all)
    return
  }
  if(method==='import') {message.bytes=all;message.chunks=[];return}
  message.text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(all)
  message.chunks=[]
  if(method==='recovery') {
    inbound.delete(method)
    let first
    for(const r of JSON.parse(message.text)) {
      const d=add(r.name,r.text,null,false,true)
      if(registry.languages.has(r.lang))d.lang=r.lang
      first=first||d
    }
    if(first){activate(first,false);notify('recovered')}
  }
}
ch.onrequest=(method,value)=>{
  switch(method) {
    case 'start':
      prefs={...defaults(),...value}
      refreshExtensions()
      appearance()
      samples()
      root.dataset.ready='true'
      return true
    case 'theme':
      dark=value
      if(prefs){appearance();if(current)cm.configure(options(current))}
      return true
    case 'command':command(value);return true
    case 'open':{
      const data=inbound.get('open'+value.id)
      inbound.delete('open'+value.id)
      recent=value.recent
      activate(add(value.name,data.text,value.id))
      return true
    }
    case 'activate':activate(docs.find(d=>d.id===value));return true
    case 'error':notify(value);return true
    case 'quit':return closeAll(true)
    default:throw Error('Unknown')
  }
}
return true
