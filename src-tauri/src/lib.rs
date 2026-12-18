
use std::path::PathBuf;
use std::fs;
use serde::Serialize;
use std::sync::Mutex;

use tauri::{Manager, RunEvent};
use tauri_plugin_shell::process::{CommandChild, CommandEvent};
use tauri_plugin_shell::ShellExt;

struct SidecarState(Mutex<Option<CommandChild>>);

const DEFAULT_STORAGE_LIMIT: u64 = 1024 * 1024 * 1024;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct StorageStats {
    root: String,
    limit_bytes: u64,
    used_bytes: u64,
    media_bytes: u64,
    database_bytes: u64,
    cache_bytes: u64,
    files: u64,
}

fn storage_root(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    #[cfg(target_os = "windows")]
    {
        if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
            if !local_app_data.trim().is_empty() {
                return Ok(PathBuf::from(local_app_data).join("WAppClient").join("Storage"));
            }
        }
    }
    let base = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    Ok(base.join("Storage"))
}

fn ensure_storage_tree(root: &PathBuf) -> Result<(), String> {
    for relative in [
        "Media/Images", "Media/Videos", "Media/Audio", "Media/Documents", "Media/Other",
        "Database", "Encrypted/Messages", "Encrypted/Contacts", "Encrypted/Metadata",
        "Encrypted/Attachments", "System/Cache", "System/Index",
    ] {
        fs::create_dir_all(root.join(relative)).map_err(|e| format!("Création de {relative}: {e}"))?;
    }
    Ok(())
}

fn directory_size(path: &std::path::Path) -> (u64, u64) {
    let mut bytes = 0u64;
    let mut files = 0u64;
    let Ok(entries) = fs::read_dir(path) else { return (0, 0) };
    for entry in entries.flatten() {
        let path = entry.path();
        if let Ok(meta) = entry.metadata() {
            if meta.is_dir() { let (b, f) = directory_size(&path); bytes = bytes.saturating_add(b); files += f; }
            else if meta.is_file() { bytes = bytes.saturating_add(meta.len()); files += 1; }
        }
    }
    (bytes, files)
}

#[tauri::command]
fn storage_get_stats(app: tauri::AppHandle) -> Result<StorageStats, String> {
    let root = storage_root(&app)?;
    ensure_storage_tree(&root)?;
    let (used_bytes, files) = directory_size(&root);
    let (media_bytes, _) = directory_size(&root.join("Media"));
    let (database_bytes, _) = directory_size(&root.join("Database"));
    let (cache_bytes, _) = directory_size(&root.join("System/Cache"));
    Ok(StorageStats { root: root.to_string_lossy().to_string(), limit_bytes: DEFAULT_STORAGE_LIMIT, used_bytes, media_bytes, database_bytes, cache_bytes, files })
}

#[tauri::command]
fn storage_save_media(app: tauri::AppHandle, file_name: String, mime_type: String, data: Vec<u8>) -> Result<String, String> {
    if data.is_empty() { return Err("Le fichier est vide.".into()); }
    if data.len() > 15 * 1024 * 1024 { return Err("La taille maximale d'un média est de 15 Mo.".into()); }
    let root = storage_root(&app)?;
    ensure_storage_tree(&root)?;
    let (used, _) = directory_size(&root);
    if used.saturating_add(data.len() as u64) > DEFAULT_STORAGE_LIMIT { return Err("Le stockage WApp de 1 Go est plein.".into()); }
    let category = if mime_type.starts_with("image/") { "Images" }
        else if mime_type.starts_with("video/") { "Videos" }
        else if mime_type.starts_with("audio/") { "Audio" }
        else if mime_type.starts_with("application/") || mime_type.starts_with("text/") { "Documents" }
        else { "Other" };
    let safe_name: String = file_name.chars().map(|c| if c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_' | ' ') { c } else { '_' }).take(120).collect();
    let name = if safe_name.trim().is_empty() { "media.bin".to_string() } else { safe_name };
    let target_dir = root.join("Media").join(category);
    fs::create_dir_all(&target_dir).map_err(|e| e.to_string())?;
    let mut target = target_dir.join(&name);
    if target.exists() {
        let stem = target.file_stem().and_then(|v| v.to_str()).unwrap_or("media");
        let ext = target.extension().and_then(|v| v.to_str()).unwrap_or("");
        let unique = format!("{}_{}.{}", stem, uuid_suffix(), ext);
        target = target_dir.join(unique);
    }
    fs::write(&target, data).map_err(|e| format!("Écriture du média impossible: {e}"))?;
    Ok(target.to_string_lossy().to_string())
}

fn uuid_suffix() -> String {
    use std::time::{SystemTime, UNIX_EPOCH};
    SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_nanos().to_string()
}

#[tauri::command]
fn storage_clear_cache(app: tauri::AppHandle) -> Result<(), String> {
    let root = storage_root(&app)?;
    let cache = root.join("System/Cache");
    if cache.exists() { fs::remove_dir_all(&cache).map_err(|e| e.to_string())?; }
    fs::create_dir_all(&cache).map_err(|e| e.to_string())
}


fn resolve_user_data_dir() -> Option<PathBuf> {
    if let Ok(explicit) = std::env::var("WAPP_DATA_DIR") {
        let trimmed = explicit.trim();
        if !trimmed.is_empty() {
            return Some(PathBuf::from(trimmed));
        }
    }

    #[cfg(target_os = "windows")]
    {
        if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
            let trimmed = local_app_data.trim();
            if !trimmed.is_empty() {
                return Some(PathBuf::from(trimmed).join("WAppClient"));
            }
        }
    }

    None
}

fn spawn_backend_sidecar(app: &tauri::AppHandle) -> Result<(), String> {
    if std::env::var("WAPP_SKIP_SIDECAR").as_deref() == Ok("1") {
        return Ok(());
    }

    let mut command = app
        .shell()
        .sidecar("wapp-backend")
        .map_err(|err| format!("Sidecar wapp-backend introuvable: {err}"))?;

    command = command
        .env("WAPP_PORT", "3210")
        .env("WAPP_SUPERVISED", "1")
        .env("WAPP_PARENT_PID", std::process::id().to_string());

    if let Some(data_dir) = resolve_user_data_dir() {
        command = command.env(
            "WAPP_DATA_DIR",
            data_dir.to_string_lossy().to_string(),
        );
    }

    let (mut rx, child) = command
        .spawn()
        .map_err(|err| format!("Impossible de démarrer wapp-backend: {err}"))?;

    if let Ok(mut guard) = app.state::<SidecarState>().0.lock() {
        *guard = Some(child);
    }

    tauri::async_runtime::spawn(async move {
        while let Some(event) = rx.recv().await {
            if let CommandEvent::Terminated(payload) = event {
                eprintln!(
                    "[wapp-desktop] wapp-backend terminated (code={:?}, signal={:?})",
                    payload.code, payload.signal
                );
                break;
            }
        }
    });

    Ok(())
}

fn stop_backend_sidecar(app: &tauri::AppHandle) {
    if let Ok(mut guard) = app.state::<SidecarState>().0.lock() {
        if let Some(child) = guard.take() {
            let _ = child.kill();
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();

    #[cfg(desktop)]
    {
        builder = builder.plugin(
            tauri_plugin_single_instance::init(|app, _args, _cwd| {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.unminimize();
                    let _ = window.show();
                    let _ = window.set_focus();
                }
            }),
        );
    }

    let app = builder
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .manage(SidecarState(Mutex::new(None)))
        .invoke_handler(tauri::generate_handler![storage_get_stats, storage_save_media, storage_clear_cache])
        .setup(|app| {
            if let Err(err) = spawn_backend_sidecar(app.handle()) {
                eprintln!("[wapp-desktop] {err}");
            }

            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building WApp Client desktop application");

    app.run(|app_handle, event| {
        if matches!(event, RunEvent::Exit) {
            stop_backend_sidecar(app_handle);
        }
    });
}
