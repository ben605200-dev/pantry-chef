// Pantry Chef keeps all of its logic in the web frontend (src/).
// The Rust side only hosts the WebView and the notification plugin, which
// schedules native alarms so timers alert even when the app is closed.

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
