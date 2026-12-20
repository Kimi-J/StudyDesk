mod commands;
mod db;
mod files;
mod models;

use db::AppState;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let base_dir = app
                .path()
                .app_local_data_dir()
                .unwrap_or_else(|_| std::env::current_dir().unwrap_or_else(|_| std::path::PathBuf::from(".")));

            let app_state = AppState::initialize(base_dir)
                .expect("初始化学习工作台本地数据库与文件仓库失败");
            app.manage(app_state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_dashboard_overview,
            commands::get_vault_info,
            commands::update_setting,
            commands::open_vault_folder,
            commands::get_calendar_range,
            commands::get_day_detail,
            commands::upsert_daily_note,
            commands::search_workspace,
            commands::add_files_to_date,
            commands::create_new_study_file,
            commands::open_study_file,
            commands::reveal_study_file,
            commands::update_study_file,
            commands::rename_study_file,
            commands::move_study_file_date,
            commands::delete_study_file,
            commands::sync_modified_files,
            commands::run_integrity_check,
            commands::get_review_dashboard,
            commands::complete_file_review,
            commands::reschedule_file_review,
            commands::reopen_file_review,
            commands::add_daily_task,
            commands::toggle_daily_task,
            commands::update_daily_task,
            commands::delete_daily_task,
            commands::carryover_unfinished_tasks,
            commands::list_quick_links,
            commands::save_quick_link,
            commands::delete_quick_link,
            commands::open_external_url,
            commands::record_focus_session,
            commands::list_focus_sessions,
            commands::create_local_backup,
            commands::list_backup_records,
            commands::verify_local_backup,
            commands::reveal_path_in_explorer,
        ])
        .run(tauri::generate_context!())
        .expect("运行知行学习工作台失败");
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::{add_days_to_date, now_iso};
    use crate::files::{
        clean_windows_path, compute_sha256, create_vault_backup, date_folder, file_meta,
        unique_target_path, verify_vault_backup,
    };
    use rusqlite::params;
    use std::fs;
    use uuid::Uuid;

    #[test]
    fn test_vault_sqlite_15day_review_external_edit_and_backup() {
        let tmp_root = std::env::temp_dir().join(format!("study_workbench_test_{}", Uuid::new_v4()));
        fs::create_dir_all(&tmp_root).unwrap();

        let state = AppState::initialize(tmp_root.clone()).expect("init vault");
        let conn = state.db.lock().unwrap();

        // 1. Default AI quick links should be seeded
        let link_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM quick_links", [], |r| r.get(0))
            .unwrap();
        assert!(link_count >= 8, "Expected seeded AI & study quick links");

        // 2. Verify 15-day due date calculation
        let study_date = "2026-12-05";
        let due_date = add_days_to_date(study_date, 15).unwrap();
        assert_eq!(due_date, "2026-12-20");

        // 3. Store a real writable file into vault/files/2026/12/2026-12-05/
        let day_dir = date_folder(&state.files_dir(), study_date);
        fs::create_dir_all(&day_dir).unwrap();
        let target_path = unique_target_path(&day_dir, "高数复习笔记.txt");
        fs::write(&target_path, "初始版本内容：拉格朗日中值定理").unwrap();

        let initial_sha = compute_sha256(&target_path).unwrap();
        let (size1, mtime1) = file_meta(&target_path).unwrap();
        let clean_path = clean_windows_path(&target_path);
        let file_id = Uuid::new_v4().to_string();
        let now = now_iso();

        conn.execute(
            "INSERT INTO study_files (
                id, study_date, review_due_date, file_name, extension,
                stored_path, original_path, storage_mode, file_size,
                sha256, initial_sha256, modified_at_ms, note, tags,
                review_status, review_count, last_reviewed_at, created_at, updated_at
            ) VALUES (?1, ?2, ?3, '高数复习笔记.txt', 'txt', ?4, ?4, 'vault', ?5, ?6, ?6, ?7, '', '', 'pending', 0, NULL, ?8, ?8)",
            params![file_id, study_date, due_date, clean_path, size1, initial_sha, mtime1, now],
        )
        .unwrap();

        // 4. Simulate external editor (e.g. Word/Notepad) editing & saving the actual file on disk!
        fs::write(&target_path, "编辑保存后的新版内容：拉格朗日中值定理 + 泰勒公式展开！").unwrap();
        let updated_sha = compute_sha256(&target_path).unwrap();
        assert_ne!(initial_sha, updated_sha, "Hash must change after external edit");

        // 5. Create full ZIP backup (SQLite hot snapshot + files + SHA-256 manifest) & verify!
        let backup_record =
            create_vault_backup(&state, &conn, None, "单元测试备份".to_string()).expect("backup");
        assert_eq!(backup_record.file_count, 1);
        assert!(backup_record.archive_size > 0);

        let verify = verify_vault_backup(&backup_record.backup_path).expect("verify backup");
        assert!(verify.valid, "Backup integrity verification must pass");
        assert!(verify.db_valid);
        assert_eq!(verify.verified_files, 1);
        assert_eq!(verify.failed_files, 0);

        // Clean up temporary test folder
        drop(conn);
        let _ = fs::remove_dir_all(&tmp_root);
    }
}
