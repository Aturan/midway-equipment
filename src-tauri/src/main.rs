#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::{Deserialize, Serialize};
use std::{path::PathBuf, sync::Mutex};
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

const TABS: [&str; 3] = ["antique", "base", "component"];
const TAB_NAMES: [&str; 3] = ["古董", "基础件", "配件"];

#[derive(Clone, Deserialize, Serialize)]
#[serde(default)]
struct Preferences {
    tabs: [String; 3],
    topmost: bool,
}

impl Default for Preferences {
    fn default() -> Self {
        Self {
            tabs: ["Ctrl+Alt+F8", "Ctrl+Alt+F9", "Ctrl+Alt+F10"].map(str::to_owned),
            topmost: false,
        }
    }
}

impl Preferences {
    fn path() -> Result<PathBuf, String> {
        dirs::data_local_dir()
            .map(|dir| dir.join("MidwayEquipment").join("hotkeys.json"))
            .ok_or_else(|| "无法找到本地应用数据目录。".into())
    }

    fn load() -> Self {
        Self::path()
            .ok()
            .and_then(|path| std::fs::read(path).ok())
            .and_then(|bytes| serde_json::from_slice(&bytes).ok())
            .unwrap_or_default()
    }

    fn save(&self) -> Result<(), String> {
        let path = Self::path()?;
        let parent = path.parent().expect("preferences directory");
        std::fs::create_dir_all(parent).map_err(|error| error.to_string())?;
        let temp = parent.join(format!("hotkeys.{}.tmp", std::process::id()));
        let bytes = serde_json::to_vec_pretty(self).map_err(|error| error.to_string())?;
        std::fs::write(&temp, bytes).map_err(|error| error.to_string())?;
        std::fs::rename(&temp, &path)
            .inspect_err(|_| {
                let _ = std::fs::remove_file(&temp);
            })
            .map_err(|error| error.to_string())
    }

    fn keys(&self) -> Result<[Option<Shortcut>; 3], String> {
        let mut keys = [None; 3];
        for (index, text) in self.tabs.iter().enumerate() {
            if text.trim().is_empty() {
                continue;
            }
            let key = text
                .trim()
                .replace("Win+", "Super+")
                .parse::<Shortcut>()
                .map_err(|_| format!("{}的快捷键「{text}」无效。", TAB_NAMES[index]))?;
            if key.mods.is_empty() {
                return Err(format!(
                    "{}的快捷键需要包含 Ctrl、Alt、Shift 或 Super / Command。",
                    TAB_NAMES[index]
                ));
            }
            if let Some(other) = keys.iter().position(|value| *value == Some(key)) {
                return Err(format!(
                    "「{}」和「{}」用了同一个快捷键。",
                    TAB_NAMES[other], TAB_NAMES[index]
                ));
            }
            keys[index] = Some(key);
        }
        Ok(keys)
    }
}

struct Runtime {
    preferences: Preferences,
    keys: [Option<Shortcut>; 3],
    selected: Option<&'static str>,
    started: bool,
    warning: Option<String>,
}

impl Runtime {
    fn load() -> Self {
        Self {
            preferences: Preferences::load(),
            keys: [None; 3],
            selected: None,
            started: false,
            warning: None,
        }
    }

    fn replace(&mut self, app: &AppHandle, preferences: &Preferences) -> Result<(), String> {
        let keys = preferences.keys()?;
        let manager = app.global_shortcut();
        let mut added = Vec::new();
        for (index, &key) in keys.iter().enumerate() {
            let Some(key) = key else { continue };
            if self.keys.contains(&Some(key)) {
                continue;
            }
            if let Err(error) = manager.register(key) {
                for key in added {
                    let _ = manager.unregister(key);
                }
                eprintln!("{error}");
                return Err(format!(
                    "{}的快捷键「{}」无法注册，请检查是否已被占用。",
                    TAB_NAMES[index], preferences.tabs[index]
                ));
            }
            added.push(key);
        }
        for key in self.keys.into_iter().flatten() {
            if !keys.contains(&Some(key)) {
                let _ = manager.unregister(key);
            }
        }
        self.keys = keys;
        Ok(())
    }
}

#[derive(Serialize)]
struct Bootstrap {
    settings: Preferences,
    selected: Option<&'static str>,
    warning: Option<String>,
    fullscreen: bool,
}

#[tauri::command]
async fn bootstrap(
    app: AppHandle,
    window: WebviewWindow,
    runtime: State<'_, Mutex<Runtime>>,
) -> Result<Bootstrap, String> {
    let (status, initial) = {
        let mut state = runtime.lock().map_err(|_| "无法读取应用设置。")?;
        let initial = !state.started;
        if initial || state.warning.is_some() {
            let preferences = state.preferences.clone();
            state.warning = state.replace(&app, &preferences).err();
            state.started = true;
        }
        (
            Bootstrap {
                settings: state.preferences.clone(),
                selected: state.selected,
                warning: state.warning.clone(),
                fullscreen: window.is_fullscreen().unwrap_or(false),
            },
            initial,
        )
    };
    if initial {
        let _ = window.set_always_on_top(status.settings.topmost);
        window.show().map_err(|error| error.to_string())?;
        if std::env::var_os("MIDWAY_START_BACKGROUND").is_none() {
            let _ = window.set_focus();
        }
    }
    Ok(status)
}

#[tauri::command]
async fn save_hotkeys(
    app: AppHandle,
    runtime: State<'_, Mutex<Runtime>>,
    tabs: [String; 3],
) -> Result<Preferences, String> {
    let mut state = runtime.lock().map_err(|_| "无法读取应用设置。")?;
    let prior = state.preferences.clone();
    let updated = Preferences {
        tabs: tabs.map(|key| key.trim().to_owned()),
        ..prior.clone()
    };
    state.replace(&app, &updated)?;
    if let Err(error) = updated.save() {
        if let Err(rollback) = state.replace(&app, &prior) {
            state.preferences = updated;
            state.warning = Some(rollback.clone());
            return Err(format!("保存失败，无法恢复旧绑定：{error} · {rollback}"));
        }
        return Err(format!("无法保存快捷键：{error}"));
    }
    state.preferences = updated.clone();
    state.warning = None;
    Ok(updated)
}

#[tauri::command]
async fn set_topmost(
    window: WebviewWindow,
    runtime: State<'_, Mutex<Runtime>>,
    enabled: bool,
) -> Result<(), String> {
    let mut state = runtime.lock().map_err(|_| "无法读取应用设置。")?;
    let updated = Preferences {
        topmost: enabled,
        ..state.preferences.clone()
    };
    window
        .set_always_on_top(enabled)
        .map_err(|error| error.to_string())?;
    if let Err(error) = updated.save() {
        let _ = window.set_always_on_top(state.preferences.topmost);
        return Err(format!("无法保存置顶设置：{error}"));
    }
    state.preferences = updated;
    Ok(())
}

#[tauri::command]
async fn toggle_fullscreen(window: WebviewWindow) -> Result<bool, String> {
    let next = !window.is_fullscreen().map_err(|error| error.to_string())?;
    window
        .set_fullscreen(next)
        .map_err(|error| error.to_string())?;
    Ok(next)
}

#[tauri::command]
fn restart_after_update(app: AppHandle) {
    app.restart();
}

fn main() {
    let shortcuts = tauri_plugin_global_shortcut::Builder::new()
        .with_handler(|app, key, event| {
            if event.state() != ShortcutState::Pressed {
                return;
            }
            let selected = {
                let runtime = app.state::<Mutex<Runtime>>();
                let Ok(mut state) = runtime.try_lock() else {
                    return;
                };
                let Some(index) = state
                    .keys
                    .iter()
                    .position(|candidate| *candidate == Some(*key))
                else {
                    return;
                };
                state.selected = Some(TABS[index]);
                TABS[index]
            };
            if let Some(window) = app.get_webview_window("main") {
                if window.is_minimized().unwrap_or(false) {
                    let _ = window.unminimize();
                }
                let _ = window.set_focus();
                let _ = window.emit("tab-shortcut", selected);
            }
        })
        .build();
    tauri::Builder::default()
        .manage(Mutex::new(Runtime::load()))
        .plugin(shortcuts)
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            bootstrap,
            save_hotkeys,
            set_topmost,
            restart_after_update,
            toggle_fullscreen
        ])
        .run(tauri::generate_context!())
        .expect("could not start the Midway Equipment window");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn preserves_existing_preferences_and_rejects_conflicting_keys() {
        let saved: Preferences =
            serde_json::from_str(r#"{"tabs":["Ctrl+Alt+F8","","Ctrl+Alt+F10"]}"#).unwrap();
        assert!(!saved.topmost);
        assert!(saved.keys().unwrap()[1].is_none());
        let mut duplicated = saved.clone();
        duplicated.tabs[1] = "Alt+Control+F8".to_owned();
        assert!(duplicated.keys().is_err());
        duplicated.tabs[1] = "F9".to_owned();
        assert!(duplicated.keys().is_err());
    }
}
