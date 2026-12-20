// Copyright © The Daybrite Project, SPDX-License-Identifier: MPL-2.0
//! Only the host holds file locators. A page can address an opened document by ID
//! or request a system picker. No page-supplied string is used as a filesystem path.
use day::prelude::*;
use day_piece_webview::{WebChannel, WebChunk};
use serde_json::{Value, json};
use std::{cell::RefCell, collections::HashMap, rc::Rc};

const LIMIT: usize = 32 * 1024 * 1024;
pub const PACKAGES: &str = "editor.extensions.v1";
pub const RECOVERY: &str = "editor.recovery.v1";
const DESKTOP: bool = cfg!(any(
    target_os = "macos",
    target_os = "windows",
    target_os = "linux"
));
type Reply = Result<Value, String>;

#[derive(Default)]
struct Transfer {
    id: u64,
    bytes: Vec<u8>,
    done: bool,
}

impl Transfer {
    fn push(&mut self, block: WebChunk, limit: usize) -> Result<(), String> {
        if block.offset == 0 {
            *self = Self {
                id: block.stream,
                ..Self::default()
            };
        }
        if self.done
            || self.id != block.stream
            || self.bytes.len() as u64 != block.offset
            || self.bytes.len() + block.bytes.len() > limit
            || block.end != block.bytes.is_empty()
        {
            *self = Self::default();
            return Err("Invalid".into());
        }
        self.bytes.extend(block.bytes);
        self.done = block.end;
        Ok(())
    }
}

#[derive(Clone)]
struct Entry {
    file: FileUrl,
    // Compare to exactly what we opened, even on filesystems with coarse timestamps.
    #[cfg(any(target_os = "macos", target_os = "linux", target_os = "windows"))]
    original: Rc<Vec<u8>>,
}

#[derive(Default)]
pub struct Files {
    serial: u64,
    files: HashMap<u64, Entry>,
    recent: Vec<FileUrl>,
    save: Transfer,
    recovery: Transfer,
    packages: Transfer,
}

impl Files {
    pub fn receive(&mut self, block: WebChunk) -> Result<(), String> {
        match block.method.as_str() {
            "save" => self.save.push(block, LIMIT),
            "packages" => {
                self.packages.push(block, 2 * 1024 * 1024)?;
                if self.packages.done {
                    let bytes = std::mem::take(&mut self.packages.bytes);
                    let value = String::from_utf8(bytes).map_err(|_| "Invalid")?;
                    if !day::prefs::set(PACKAGES, &value) {
                        return Err("Storage".into());
                    }
                }
                Ok(())
            }
            "recovery" => {
                self.recovery.push(block, 256 * 1024)?;
                if self.recovery.done {
                    let data = std::mem::take(&mut self.recovery.bytes);
                    let value = String::from_utf8(data).map_err(|_| "Invalid")?;
                    if value.is_empty() {
                        day::prefs::remove(RECOVERY);
                    } else if !day::prefs::set(RECOVERY, &value) {
                        return Err("Recovery".into());
                    }
                }
                Ok(())
            }
            _ => Err("Invalid".into()),
        }
    }

    pub fn recent(&self) -> Vec<String> {
        self.recent.iter().filter_map(FileUrl::file_name).collect()
    }

    fn remember(&mut self, file: &FileUrl) {
        if DESKTOP && file.file_name().is_some() {
            self.recent.retain(|f| f != file);
            self.recent.insert(0, file.clone());
            self.recent.truncate(10);
        }
    }

    fn attach(&mut self, file: FileUrl, bytes: Rc<Vec<u8>>) -> u64 {
        #[cfg(not(any(target_os = "macos", target_os = "linux", target_os = "windows")))]
        drop(bytes);
        self.remember(&file);
        self.serial += 1;
        self.files.insert(
            self.serial,
            Entry {
                file,
                #[cfg(any(target_os = "macos", target_os = "linux", target_os = "windows"))]
                original: bytes,
            },
        );
        self.serial
    }
}

fn valid_text(bytes: &[u8]) -> bool {
    bytes.len() <= LIMIT && !bytes.contains(&0) && std::str::from_utf8(bytes).is_ok()
}

pub async fn open(channel: &WebChannel, files: &RefCell<Files>, file: FileUrl) -> Reply {
    let existing = files
        .borrow()
        .files
        .iter()
        .find(|(_, e)| e.file == file)
        .map(|(id, _)| *id);
    if let Some(id) = existing {
        channel.send("activate", id).await.map_err(|_| "Open")?;
        return Ok(Value::Null);
    }
    let name = file.file_name().ok_or("Open")?;
    let bytes = Rc::new(file.read_limited(LIMIT).await.map_err(|_| "Open")?);
    if !valid_text(&bytes) {
        return Err("Open".into());
    }
    let id = files.borrow_mut().attach(file, bytes.clone());
    let recent = files.borrow().recent();
    if channel
        .send_bytes(&format!("open{id}"), &bytes)
        .await
        .is_err()
        || channel
            .send("open", json!({"id":id,"name":name,"recent":recent}))
            .await
            .is_err()
    {
        files.borrow_mut().files.remove(&id);
        return Err("Open".into());
    }
    Ok(Value::Null)
}

#[cfg(any(target_os = "macos", target_os = "windows", target_os = "linux"))]
fn replace(path: &std::path::Path, original: &[u8], bytes: &[u8]) -> Result<(), &'static str> {
    use std::{fs, io::Write};
    let metadata = fs::symlink_metadata(path).map_err(|_| "Conflict")?;
    if !metadata.is_file() || metadata.len() != original.len() as u64 {
        return Err("Conflict");
    }
    if metadata.permissions().readonly() {
        return Err("Save");
    }
    let mut temp =
        tempfile::NamedTempFile::new_in(path.parent().ok_or("Save")?).map_err(|_| "Save")?;
    temp.write_all(bytes).map_err(|_| "Save")?;
    temp.as_file()
        .set_permissions(metadata.permissions())
        .map_err(|_| "Save")?;
    temp.as_file().sync_all().map_err(|_| "Save")?;
    if fs::read(path).map_err(|_| "Conflict")? != original {
        return Err("Conflict");
    }
    temp.persist(path).map_err(|_| "Save")?;
    Ok(())
}

async fn save(files: &RefCell<Files>, input: &Value) -> Reply {
    let transfer = std::mem::take(&mut files.borrow_mut().save);
    if !transfer.done || !valid_text(&transfer.bytes) {
        return Err("Save".into());
    }
    let bytes = transfer.bytes;
    let id = input["id"].as_u64();
    #[cfg(any(target_os = "macos", target_os = "windows", target_os = "linux"))]
    if let Some(id) = id
        && input["copy"] != true
    {
        let entry = files.borrow().files.get(&id).cloned().ok_or("Save")?;
        let path = entry.file.local_path().ok_or("Save")?;
        let original = entry.original.as_ref().clone();
        let bytes = day::spawn_blocking(move || replace(&path, &original, &bytes).map(|()| bytes))
            .await
            .map_err(|_| "Save")??;
        let mut state = files.borrow_mut();
        if let Some(saved) = state.files.get_mut(&id) {
            saved.original = Rc::new(bytes);
        }
        state.remember(&entry.file);
        return Ok(json!({"id":id,"recent":state.recent()}));
    }
    let name = input["name"]
        .as_str()
        .filter(|s| !s.is_empty() && !s.contains(['/', '\\', '\0']) && *s != "." && *s != "..")
        .ok_or("Save")?;
    let Some(dest) = save_file(bytes.clone()).suggested_name(name).await else {
        return Ok(Value::Null);
    };
    if DESKTOP && dest.read_limited(LIMIT).await.as_deref().ok() != Some(bytes.as_slice()) {
        return Err("Save".into());
    }
    let display = if DESKTOP { dest.file_name() } else { None };
    let mut state = files.borrow_mut();
    if let Some(id) = id {
        state.files.remove(&id);
    }
    let id = state.attach(dest, Rc::new(bytes));
    Ok(json!({"id":id,"name":display,"recent":state.recent()}))
}

pub async fn handle(
    channel: &WebChannel,
    files: &RefCell<Files>,
    method: &str,
    input: Value,
) -> Reply {
    match method {
        "import" => {
            if let Some(file) = open_files().await.into_iter().next() {
                let name = file.file_name().ok_or("Invalid")?;
                let bytes = file
                    .read_limited(1024 * 1024)
                    .await
                    .map_err(|_| "Invalid")?;
                channel
                    .send_bytes("import", &bytes)
                    .await
                    .map_err(|_| "Invalid")?;
                return Ok(json!(name));
            }
        }
        "open" => {
            for file in open_files().await {
                open(channel, files, file).await?;
            }
        }
        "recent" => {
            let index = input.as_u64().ok_or("Open")? as usize;
            let file = files.borrow().recent.get(index).cloned().ok_or("Open")?;
            return open(channel, files, file).await;
        }
        "clear" => files.borrow_mut().recent.clear(),
        "save" => return save(files, &input).await,
        "forget" => {
            files
                .borrow_mut()
                .files
                .remove(&input.as_u64().ok_or("Invalid")?);
        }
        _ => return Err("UnknownMethod".into()),
    }
    Ok(Value::Null)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn block(offset: u64, bytes: &[u8]) -> WebChunk {
        WebChunk {
            method: "save".into(),
            stream: 1,
            offset,
            bytes: bytes.to_vec(),
            end: bytes.is_empty(),
        }
    }
    #[test]
    fn validates_binary_and_utf8() {
        assert!(!valid_text(&[0xff]));
        assert!(!valid_text(b"one\0two"));
        assert!(valid_text("ñ📝\r\n".as_bytes()));
    }
    #[test]
    fn transfer_requires_order_and_explicit_end() {
        let mut t = Transfer::default();
        t.push(block(0, b"ok"), 2).unwrap();
        assert!(!t.done);
        assert!(t.push(block(1, b""), 2).is_err());
        assert!(t.push(block(0, b"bad"), 2).is_err());
        t.push(block(0, b"ok"), 2).unwrap();
        t.push(block(2, b""), 2).unwrap();
        assert!(t.done);
        t.push(block(0, b""), 2).unwrap();
        assert!(t.done && t.bytes.is_empty());
    }
    #[test]
    #[cfg(any(target_os = "macos", target_os = "windows", target_os = "linux"))]
    fn save_detects_external_changes() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("fixture.txt");
        std::fs::write(&path, b"one").unwrap();
        assert_eq!(replace(&path, b"two", b"bad"), Err("Conflict"));
        assert_eq!(std::fs::read(&path).unwrap(), b"one");
        replace(&path, b"one", b"two").unwrap();
        assert_eq!(std::fs::read(&path).unwrap(), b"two");
    }
}
