use std::path::PathBuf;
use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Mutex};
use tokio::sync::{RwLock, Semaphore};

use crate::library::db::LibraryDb;
use crate::library::watcher::LibraryWatcher;

/// Shared application state managed by Tauri.
pub struct AppState {
    pub launch_args: Arc<RwLock<Vec<String>>>,
    pub db: LibraryDb,
    pub cache_dir: PathBuf,
    pub watcher: Arc<Mutex<Option<LibraryWatcher>>>,
    pub pc_scan_cancel: Arc<AtomicBool>,
    pub thumb_semaphore: Arc<Semaphore>,
}

impl AppState {
    pub fn new(initial_args: Vec<String>, db: LibraryDb, cache_dir: PathBuf) -> Self {
        let concurrency = std::thread::available_parallelism()
            .map(|n| n.get())
            .unwrap_or(4)
            .clamp(2, 8);
        Self {
            launch_args: Arc::new(RwLock::new(initial_args)),
            db,
            cache_dir,
            watcher: Arc::new(Mutex::new(None)),
            pc_scan_cancel: Arc::new(AtomicBool::new(false)),
            thumb_semaphore: Arc::new(Semaphore::new(concurrency)),
        }
    }
}
