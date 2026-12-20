// Copyright © The Daybrite Project, SPDX-License-Identifier: MPL-2.0
//! Native file and window services around a single trusted offline editor site.
use day::prelude::*;
use day_piece_webview::{JsHandle, WebChannel};
use serde_json::{Value, json};
use std::{
    cell::{Cell, RefCell},
    rc::Rc,
};

mod files;
mod labels;
day::resources!();
day::day_start!(options: res::window_options(), root);
const SETTINGS: &str = "editor.settings.v1";

fn menus(channel: &WebChannel) -> Vec<MenuEntry> {
    macro_rules! item {
        ($name:ident, $key:expr) => {{
            let c = channel.clone();
            menu_item(res::str::$name()).shortcut($key).action(move || {
                let c = c.clone();
                day::task(async move {
                    let _ = c.send("command", stringify!($name)).await;
                });
            })
        }};
    }
    vec![
        sub_menu(
            res::str::file_menu(),
            vec![
                item!(new_doc, Shortcut::primary("n")),
                item!(open, Shortcut::primary("o")),
                menu_separator(),
                item!(save, Shortcut::primary("s")),
                item!(save_as, Shortcut::primary("s").shift()),
                menu_separator(),
                item!(close, Shortcut::primary("w")),
                item!(reopen, Shortcut::primary("t").shift()),
                menu_role(MenuRole::CloseWindow),
            ],
        ),
        sub_menu(
            res::str::edit_menu(),
            vec![
                item!(undo, Shortcut::primary("z")),
                item!(redo, Shortcut::primary("z").shift()),
                menu_separator(),
                menu_role(MenuRole::Cut),
                menu_role(MenuRole::Copy),
                menu_role(MenuRole::Paste),
                menu_role(MenuRole::SelectAll),
                menu_separator(),
                item!(find, Shortcut::primary("f")),
                item!(go_to, Shortcut::primary("l")),
            ],
        ),
        sub_menu(
            res::str::view_menu(),
            vec![
                item!(sidebar, Shortcut::primary("b").shift()),
                item!(settings, Shortcut::primary(",")),
            ],
        ),
    ]
}

fn bootstrap() -> String {
    // Only ship executable code from this app's signed assets. File bytes and
    // restored preferences travel separately as channel data.
    macro_rules! asset {
        ($key:ident) => {{
            let data = day::resource(res::assets::$key).expect("packaged editor resource");
            String::from_utf8(data.as_slice().to_vec()).expect("text resource")
        }};
    }
    let config = json!({
        "extensionApi":day_piece_document_editor::EXTENSION_API_VERSION,
        "labels":labels::labels(), "css":asset!(workspace_css),
        "icons":serde_json::from_str::<Value>(&asset!(icons_json)).expect("icon paths"),
        "examples":[
            {"name":"Blue Hour.md","text":asset!(field_notes_md)},
            {"name":"tide.rs","text":asset!(tide_rs)},
            {"name":"shots.json","text":asset!(shots_json)}
        ],
        "dark":day::dark_mode(),"web":cfg!(target_arch="wasm32")
    });
    format!("((config) => {{\n{}\n}})({config})", asset!(workspace_js))
}

fn deliver(c: WebChannel, files: Rc<RefCell<files::Files>>, paths: Vec<String>) {
    day::task(async move {
        for path in paths {
            if files::open(&c, &files, FileUrl::new(path)).await.is_err() {
                let _ = c.send("error", "open_error").await;
            }
        }
    });
}

pub fn root() -> impl Piece {
    let js = JsHandle::new();
    let channel = Rc::new(WebChannel::new());
    let files = Rc::new(RefCell::new(files::Files::default()));
    let ready = Rc::new(Cell::new(false));
    let pending = Rc::new(RefCell::new(Vec::<String>::new()));
    app_menu(menus(&channel));
    let c = channel.clone();
    let storage = files.clone();
    let active = ready.clone();
    let inbox = pending.clone();
    day::on_open_files(move |paths| {
        if active.get() {
            deliver((*c).clone(), storage.clone(), paths);
        } else {
            inbox.borrow_mut().extend(paths);
        }
    });
    let c = Rc::downgrade(&channel);
    let storage = files.clone();
    let window = day::current_window();
    channel.on_request(move |method, value| {
        let c = c.upgrade();
        let storage = storage.clone();
        let window = window.clone();
        async move {
            let c = c.ok_or("Disposed")?;
            match method.as_str() {
                "settings" => {
                    let data = value.to_string();
                    if data.len() > 8192 || !day::prefs::set(SETTINGS, &data) {
                        return Err("Settings".into());
                    }
                }
                "title" => {
                    if let Some(w) = window
                        && let Some(title) = value.as_str()
                    {
                        w.set_title(&title.chars().take(255).collect::<String>());
                    }
                }
                _ => return files::handle(&c, &storage, &method, value).await,
            }
            Ok(Value::Null)
        }
    });
    let storage = files.clone();
    channel.on_bytes(move |chunk| {
        let result = storage.borrow_mut().receive(chunk);
        async move { result }
    });
    let storage = files.clone();
    let active = ready.clone();
    channel.on_disconnect(move |_| {
        active.set(false);
        *storage.borrow_mut() = files::Files::default();
    });
    let active = ready.clone();
    channel.on_ready(move |c| {
        let storage = files.clone();
        let inbox = pending.clone();
        let active = active.clone();
        day::task(async move {
            let generation = c.generation();
            let settings =
                day::prefs::get(SETTINGS).and_then(|s| serde_json::from_str::<Value>(&s).ok());
            let catalog = day::resource(res::assets::extensions_zip).expect("extension catalog");
            let installed = day::prefs::get(files::PACKAGES).unwrap_or_default();
            if js.eval(bootstrap()).await.as_deref() != Ok("true")
                || c.generation() != generation
                || c.send_bytes("catalog", catalog.as_slice()).await.is_err()
                || (!installed.is_empty()
                    && c.send_bytes("installed", installed.as_bytes())
                        .await
                        .is_err())
                || c.send("start", settings).await.is_err()
            {
                let _ = alert(res::str::unavailable()).await;
                return;
            }
            if let Some(data) = day::prefs::get(files::RECOVERY)
                && !data.is_empty()
            {
                let _ = c.send_bytes("recovery", data.as_bytes()).await;
            }
            active.set(true);
            deliver(c, storage, inbox.take());
        });
    });
    let c = channel.clone();
    day_reactive::watch(day::dark_mode, move |dark, _| {
        let c = c.clone();
        let dark = *dark;
        day::task(async move {
            let _ = c.send("theme", dark).await;
        });
    });
    if let Some(window) = day::current_window() {
        let c = channel.clone();
        let active = ready.clone();
        let target = window.clone();
        window.on_close_request(move || {
            let c = c.clone();
            let target = target.clone();
            let loaded = active.get();
            day::task(async move {
                if !loaded || c.request_timeout::<_, bool>("quit", (), 600_000).await == Ok(true) {
                    target.close();
                }
            });
        });
    }
    day_piece_document_editor::editor_site()
        .js(js)
        .channel((*channel).clone())
        .id(id!(editor))
        .grow(Dimension::Both)
}
