use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{Manager, RunEvent};
use tauri_plugin_shell::process::{CommandChild, CommandEvent};
use tauri_plugin_shell::ShellExt;

struct SidecarState(Mutex<Option<CommandChild>>);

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
        command = command.env("WAPP_DATA_DIR", data_dir.to_string_lossy().to_string());
    }

    let (mut rx, child) = command
        .spawn()
        .map_err(|err| format!("Impossible de démarrer wapp-backend: {err}"))?;

    if let Ok(mut guard) = app.state::<SidecarState>().0.lock() {
        *guard = Some(child);
    }

    // Drain sidecar output streams cleanly without logging sensitive payloads.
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
        if let Some(mut child) = guard.take() {
            let _ = child.write(b"shutdown\n");
            std::thread::sleep(std::time::Duration::from_millis(250));
            let _ = child.kill();
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();

    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }));
    }

    let app = builder
        .plugin(tauri_plugin_shell::init())
        .manage(SidecarState(Mutex::new(None)))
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
