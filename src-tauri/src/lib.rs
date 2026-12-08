use serde::Serialize;

#[derive(Serialize)]
pub struct RuntimeInfo {
    pub app_name: &'static str,
    pub version: &'static str,
    pub os: &'static str,
    pub arch: &'static str,
    pub offline_capable: bool,
}

#[tauri::command]
fn get_runtime_info() -> RuntimeInfo {
    RuntimeInfo {
        app_name: "FormatFlow",
        version: env!("CARGO_PKG_VERSION"),
        os: std::env::consts::OS,
        arch: std::env::consts::ARCH,
        offline_capable: true,
    }
}

#[tauri::command]
fn write_output_bytes(path: String, bytes: Vec<u8>) -> Result<usize, String> {
    let len = bytes.len();
    std::fs::write(&path, bytes).map_err(|e| format!("Failed to write file '{path}': {e}"))?;
    Ok(len)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![get_runtime_info, write_output_bytes])
        .run(tauri::generate_context!())
        .expect("error while running FormatFlow Tauri application");
}
