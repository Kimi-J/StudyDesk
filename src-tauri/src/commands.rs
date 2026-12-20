use crate::db::{
    add_days_to_date, get_setting, now_iso, row_to_daily_note, row_to_daily_task,
    row_to_focus_session, row_to_quick_link, row_to_study_file, set_setting, today_str, AppState,
    STUDY_FILE_SELECT,
};
use crate::files::{
    clean_windows_path, compute_sha256, create_vault_backup, date_folder, ensure_writable,
    extract_extension, file_meta, move_file_on_disk, open_actual_file, open_web_url,
    reveal_in_explorer, sanitize_filename, unique_target_path, verify_vault_backup,
};
use crate::models::{
    AddFilesResult, BackupRecord, BackupVerification, CalendarDaySummary, CalendarFilePreview,
    DailyNote, DailyTask, DashboardOverview, DayDetail, FocusSession, IntegrityItem,
    IntegrityReport, QuickLink, QuickLinkInput, ReviewDashboard, SearchResult, StudyFile,
    SyncResult, VaultInfo,
};
use chrono::NaiveDate;
use rusqlite::{params, Connection, OptionalExtension};
use std::collections::{BTreeMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use tauri::State;
use uuid::Uuid;
use walkdir::WalkDir;

fn validate_date(date: &str) -> Result<NaiveDate, String> {
    NaiveDate::parse_from_str(date, "%Y-%m-%d")
        .map_err(|_| format!("日期格式必须为 YYYY-MM-DD，收到: {}", date))
}

fn get_review_interval(conn: &Connection) -> i64 {
    get_setting(conn, "review_interval_days", "15")
        .parse::<i64>()
        .unwrap_or(15)
        .max(1)
}

/// Fast metadata check for a set of file IDs (or all files when None):
/// Only computes SHA-256 when OS file size or modification time actually changed (e.g., saved in Word).
fn sync_files_internal(conn: &Connection, file_ids: Option<&[String]>) -> Result<SyncResult, String> {
    let mut targets: Vec<(String, String, i64, i64)> = Vec::new();

    if let Some(ids) = file_ids {
        if ids.is_empty() {
            return Ok(SyncResult {
                checked: 0,
                updated: 0,
                missing: 0,
            });
        }
        let mut stmt = conn
            .prepare("SELECT id, stored_path, file_size, modified_at_ms FROM study_files WHERE id = ?1")
            .map_err(|e| format!("查询文件失败: {}", e))?;
        for id in ids {
            if let Ok(Some(row)) = stmt
                .query_row(params![id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))
                .optional()
            {
                targets.push(row);
            }
        }
    } else {
        let mut stmt = conn
            .prepare("SELECT id, stored_path, file_size, modified_at_ms FROM study_files")
            .map_err(|e| format!("查询文件列表失败: {}", e))?;
        let rows = stmt
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))
            .map_err(|e| format!("遍历文件列表失败: {}", e))?;
        for r in rows.flatten() {
            targets.push(r);
        }
    }

    let mut checked = 0i64;
    let mut updated = 0i64;
    let mut missing = 0i64;
    let now = now_iso();

    for (id, stored_path, old_size, old_mtime) in targets {
        checked += 1;
        let path = Path::new(&stored_path);
        if !path.exists() {
            missing += 1;
            continue;
        }
        if let Ok((new_size, new_mtime)) = file_meta(path) {
            if new_size != old_size || new_mtime != old_mtime {
                if let Ok(new_sha) = compute_sha256(path) {
                    let _ = conn.execute(
                        "UPDATE study_files
                         SET file_size = ?1, modified_at_ms = ?2, sha256 = ?3, updated_at = ?4
                         WHERE id = ?5",
                        params![new_size, new_mtime, new_sha, now, id],
                    );
                    updated += 1;
                }
            }
        }
    }

    Ok(SyncResult {
        checked,
        updated,
        missing,
    })
}

fn query_study_files(conn: &Connection, sql_suffix: &str, p: &[&dyn rusqlite::ToSql]) -> Result<Vec<StudyFile>, String> {
    let sql = format!("{} {}", STUDY_FILE_SELECT, sql_suffix);
    let mut stmt = conn.prepare(&sql).map_err(|e| format!("准备文件查询失败: {}", e))?;
    let rows = stmt
        .query_map(p, row_to_study_file)
        .map_err(|e| format!("执行文件查询失败: {}", e))?;
    let mut items = Vec::new();
    for r in rows {
        items.push(r.map_err(|e| format!("解析文件行失败: {}", e))?);
    }
    Ok(items)
}

fn compute_streak_days(conn: &Connection, today: &str) -> i64 {
    let mut active_dates: HashSet<String> = HashSet::new();

    let queries = [
        "SELECT DISTINCT study_date FROM study_files",
        "SELECT DISTINCT study_date FROM daily_notes WHERE TRIM(content) != '' OR TRIM(title) != ''",
        "SELECT DISTINCT task_date FROM daily_tasks WHERE completed = 1",
        "SELECT DISTINCT session_date FROM focus_sessions WHERE duration_seconds >= 60",
    ];

    for q in queries {
        if let Ok(mut stmt) = conn.prepare(q) {
            if let Ok(rows) = stmt.query_map([], |r| r.get::<_, String>(0)) {
                for d in rows.flatten() {
                    active_dates.insert(d);
                }
            }
        }
    }

    let Ok(mut cursor) = NaiveDate::parse_from_str(today, "%Y-%m-%d") else {
        return 0;
    };

    let mut streak = 0i64;
    if !active_dates.contains(&cursor.format("%Y-%m-%d").to_string()) {
        // If nothing logged yet today, check streak up to yesterday so motivation persists.
        cursor = cursor.pred_opt().unwrap_or(cursor);
    }

    while active_dates.contains(&cursor.format("%Y-%m-%d").to_string()) {
        streak += 1;
        match cursor.pred_opt() {
            Some(prev) => cursor = prev,
            None => break,
        }
    }

    streak
}

// ============================================================================
// Dashboard & Settings
// ============================================================================

#[tauri::command]
pub fn get_dashboard_overview(
    state: State<'_, AppState>,
    today: Option<String>,
) -> Result<DashboardOverview, String> {
    let today_date = today.unwrap_or_else(today_str);
    validate_date(&today_date)?;

    let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;

    // Sync today's files + pending due files quickly so external Word edits appear right away.
    let mut ids_to_sync: Vec<String> = Vec::new();
    if let Ok(mut stmt) = conn.prepare(
        "SELECT id FROM study_files WHERE study_date = ?1 OR (review_due_date <= ?1 AND review_status = 'pending')",
    ) {
        if let Ok(rows) = stmt.query_map(params![today_date], |r| r.get::<_, String>(0)) {
            ids_to_sync.extend(rows.flatten());
        }
    }
    let _ = sync_files_internal(&conn, Some(&ids_to_sync));

    let today_files = query_study_files(
        &conn,
        "WHERE study_date = ?1 ORDER BY created_at DESC",
        &[&today_date],
    )?;

    let due_review_files = query_study_files(
        &conn,
        "WHERE review_due_date <= ?1 AND review_status = 'pending' ORDER BY review_due_date ASC, created_at ASC",
        &[&today_date],
    )?;

    let overdue_count = due_review_files
        .iter()
        .filter(|f| f.review_due_date < today_date)
        .count() as i64;
    let due_today_count = due_review_files
        .iter()
        .filter(|f| f.review_due_date == today_date)
        .count() as i64;

    let mut task_stmt = conn
        .prepare(
            "SELECT id, task_date, title, completed, priority, category, linked_file_id, sort_order, created_at, completed_at
             FROM daily_tasks WHERE task_date = ?1
             ORDER BY completed ASC, CASE priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END, sort_order ASC, created_at ASC",
        )
        .map_err(|e| format!("查询今日任务失败: {}", e))?;
    let today_tasks: Vec<DailyTask> = task_stmt
        .query_map(params![today_date], row_to_daily_task)
        .map_err(|e| format!("读取今日任务失败: {}", e))?
        .filter_map(|r| r.ok())
        .collect();

    let today_focus_seconds: i64 = conn
        .query_row(
            "SELECT COALESCE(SUM(duration_seconds), 0) FROM focus_sessions WHERE session_date = ?1",
            params![today_date],
            |r| r.get(0),
        )
        .unwrap_or(0);

    let total_files: i64 = conn
        .query_row("SELECT COUNT(*) FROM study_files", [], |r| r.get(0))
        .unwrap_or(0);

    let mut link_stmt = conn
        .prepare(
            "SELECT id, name, url, category, icon, accent_color, description, pinned, sort_order, created_at
             FROM quick_links ORDER BY pinned DESC, sort_order ASC, created_at ASC",
        )
        .map_err(|e| format!("查询快捷入口失败: {}", e))?;
    let quick_links: Vec<QuickLink> = link_stmt
        .query_map([], row_to_quick_link)
        .map_err(|e| format!("读取快捷入口失败: {}", e))?
        .filter_map(|r| r.ok())
        .collect();

    let streak_days = compute_streak_days(&conn, &today_date);
    let daily_motto = get_setting(
        &conn,
        "daily_motto",
        "日拱一卒，功不唐捐；慢即是快，久久为功。",
    );

    Ok(DashboardOverview {
        today: today_date,
        today_tasks,
        today_files,
        due_review_files,
        overdue_count,
        due_today_count,
        today_focus_minutes: today_focus_seconds / 60,
        streak_days,
        total_files,
        quick_links,
        daily_motto,
    })
}

#[tauri::command]
pub fn get_vault_info(state: State<'_, AppState>) -> Result<VaultInfo, String> {
    let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;
    let (total_files, total_files_bytes): (i64, i64) = conn
        .query_row(
            "SELECT COUNT(*), COALESCE(SUM(file_size), 0) FROM study_files",
            [],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .unwrap_or((0, 0));

    let db_size_bytes = fs::metadata(&state.db_path).map(|m| m.len() as i64).unwrap_or(0);

    Ok(VaultInfo {
        vault_dir: clean_windows_path(&state.vault_dir),
        db_path: clean_windows_path(&state.db_path),
        files_dir: clean_windows_path(&state.files_dir()),
        backups_dir: clean_windows_path(&state.backups_dir()),
        storage_mode: get_setting(&conn, "storage_mode", "vault"),
        review_interval_days: get_review_interval(&conn),
        total_files,
        total_files_bytes,
        db_size_bytes,
        daily_motto: get_setting(
            &conn,
            "daily_motto",
            "日拱一卒，功不唐捐；慢即是快，久久为功。",
        ),
    })
}

#[tauri::command]
pub fn update_setting(
    state: State<'_, AppState>,
    key: String,
    value: String,
) -> Result<(), String> {
    let allowed = ["storage_mode", "review_interval_days", "daily_motto"];
    if !allowed.contains(&key.as_str()) {
        return Err(format!("不支持的设置项: {}", key));
    }
    if key == "storage_mode" && value != "vault" && value != "linked" {
        return Err("存储模式只能为 vault 或 linked".to_string());
    }
    if key == "review_interval_days" {
        let parsed = value.parse::<i64>().map_err(|_| "复习间隔必须为正整数".to_string())?;
        if !(1..=365).contains(&parsed) {
            return Err("复习间隔天数应在 1 到 365 天之间".to_string());
        }
    }
    let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;
    set_setting(&conn, &key, &value)
}

#[tauri::command]
pub fn open_vault_folder(state: State<'_, AppState>) -> Result<(), String> {
    reveal_in_explorer(&clean_windows_path(&state.vault_dir))
}

// ============================================================================
// Calendar & Daily Editor
// ============================================================================

#[tauri::command]
pub fn get_calendar_range(
    state: State<'_, AppState>,
    start_date: String,
    end_date: String,
) -> Result<Vec<CalendarDaySummary>, String> {
    validate_date(&start_date)?;
    validate_date(&end_date)?;

    let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;
    let mut map: BTreeMap<String, CalendarDaySummary> = BTreeMap::new();

    fn ensure_day<'a>(
        m: &'a mut BTreeMap<String, CalendarDaySummary>,
        date: &str,
    ) -> &'a mut CalendarDaySummary {
        m.entry(date.to_string()).or_insert_with(|| CalendarDaySummary {
            date: date.to_string(),
            file_count: 0,
            files_preview: Vec::new(),
            task_total: 0,
            task_completed: 0,
            has_note: false,
            note_excerpt: String::new(),
            focus_minutes: 0,
            review_due_count: 0,
        })
    }

    // Files added in range
    {
        let mut stmt = conn
            .prepare(
                "SELECT id, study_date, file_name, extension, stored_path, review_status
                 FROM study_files
                 WHERE study_date >= ?1 AND study_date <= ?2
                 ORDER BY created_at ASC",
            )
            .map_err(|e| format!("查询日历文件失败: {}", e))?;
        let rows = stmt
            .query_map(params![start_date, end_date], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, String>(2)?,
                    r.get::<_, String>(3)?,
                    r.get::<_, String>(4)?,
                    r.get::<_, String>(5)?,
                ))
            })
            .map_err(|e| format!("读取日历文件失败: {}", e))?;

        for row in rows.flatten() {
            let entry = ensure_day(&mut map, &row.1);
            entry.file_count += 1;
            if entry.files_preview.len() < 4 {
                entry.files_preview.push(CalendarFilePreview {
                    id: row.0,
                    file_name: row.2,
                    extension: row.3,
                    stored_path: row.4,
                    review_status: row.5,
                });
            }
        }
    }

    // 15-day review due count per day in range
    {
        let mut stmt = conn
            .prepare(
                "SELECT review_due_date, COUNT(*)
                 FROM study_files
                 WHERE review_due_date >= ?1 AND review_due_date <= ?2 AND review_status = 'pending'
                 GROUP BY review_due_date",
            )
            .map_err(|e| format!("查询日历复习统计失败: {}", e))?;
        let rows = stmt
            .query_map(params![start_date, end_date], |r| {
                Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?))
            })
            .map_err(|e| format!("读取日历复习统计失败: {}", e))?;
        for (date, count) in rows.flatten() {
            let entry = ensure_day(&mut map, &date);
            entry.review_due_count = count;
        }
    }

    // Daily notes
    {
        let mut stmt = conn
            .prepare(
                "SELECT study_date, title, content
                 FROM daily_notes
                 WHERE study_date >= ?1 AND study_date <= ?2",
            )
            .map_err(|e| format!("查询日历笔记失败: {}", e))?;
        let rows = stmt
            .query_map(params![start_date, end_date], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, String>(2)?,
                ))
            })
            .map_err(|e| format!("读取日历笔记失败: {}", e))?;
        for (date, title, content) in rows.flatten() {
            let trimmed_title = title.trim();
            let trimmed_content = content.trim();
            if !trimmed_title.is_empty() || !trimmed_content.is_empty() {
                let entry = ensure_day(&mut map, &date);
                entry.has_note = true;
                let source = if !trimmed_title.is_empty() {
                    trimmed_title
                } else {
                    trimmed_content
                };
                entry.note_excerpt = source.chars().take(36).collect();
            }
        }
    }

    // Tasks per day
    {
        let mut stmt = conn
            .prepare(
                "SELECT task_date, COUNT(*), SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END)
                 FROM daily_tasks
                 WHERE task_date >= ?1 AND task_date <= ?2
                 GROUP BY task_date",
            )
            .map_err(|e| format!("查询日历任务失败: {}", e))?;
        let rows = stmt
            .query_map(params![start_date, end_date], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, i64>(1)?,
                    r.get::<_, i64>(2)?,
                ))
            })
            .map_err(|e| format!("读取日历任务失败: {}", e))?;
        for (date, total, done) in rows.flatten() {
            let entry = ensure_day(&mut map, &date);
            entry.task_total = total;
            entry.task_completed = done;
        }
    }

    // Focus sessions per day
    {
        let mut stmt = conn
            .prepare(
                "SELECT session_date, COALESCE(SUM(duration_seconds), 0)
                 FROM focus_sessions
                 WHERE session_date >= ?1 AND session_date <= ?2
                 GROUP BY session_date",
            )
            .map_err(|e| format!("查询日历专注记录失败: {}", e))?;
        let rows = stmt
            .query_map(params![start_date, end_date], |r| {
                Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?))
            })
            .map_err(|e| format!("读取日历专注记录失败: {}", e))?;
        for (date, secs) in rows.flatten() {
            let entry = ensure_day(&mut map, &date);
            entry.focus_minutes = secs / 60;
        }
    }

    Ok(map.into_values().collect())
}

#[tauri::command]
pub fn get_day_detail(state: State<'_, AppState>, date: String) -> Result<DayDetail, String> {
    validate_date(&date)?;
    let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;

    // Sync files belonging to this day or due on this day so external Word edits reflect immediately
    let mut ids_to_sync: Vec<String> = Vec::new();
    if let Ok(mut stmt) =
        conn.prepare("SELECT id FROM study_files WHERE study_date = ?1 OR review_due_date = ?1")
    {
        if let Ok(rows) = stmt.query_map(params![date], |r| r.get::<_, String>(0)) {
            ids_to_sync.extend(rows.flatten());
        }
    }
    let _ = sync_files_internal(&conn, Some(&ids_to_sync));

    let note = conn
        .query_row(
            "SELECT study_date, title, content, mood, updated_at FROM daily_notes WHERE study_date = ?1",
            params![date],
            row_to_daily_note,
        )
        .optional()
        .map_err(|e| format!("读取当日笔记失败: {}", e))?;

    let files = query_study_files(
        &conn,
        "WHERE study_date = ?1 ORDER BY created_at DESC",
        &[&date],
    )?;

    let review_due_files = query_study_files(
        &conn,
        "WHERE review_due_date = ?1 ORDER BY review_status ASC, created_at ASC",
        &[&date],
    )?;

    let mut task_stmt = conn
        .prepare(
            "SELECT id, task_date, title, completed, priority, category, linked_file_id, sort_order, created_at, completed_at
             FROM daily_tasks WHERE task_date = ?1
             ORDER BY completed ASC, CASE priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END, sort_order ASC, created_at ASC",
        )
        .map_err(|e| format!("查询当日任务失败: {}", e))?;
    let tasks: Vec<DailyTask> = task_stmt
        .query_map(params![date], row_to_daily_task)
        .map_err(|e| format!("读取当日任务失败: {}", e))?
        .filter_map(|r| r.ok())
        .collect();

    let focus_seconds: i64 = conn
        .query_row(
            "SELECT COALESCE(SUM(duration_seconds), 0) FROM focus_sessions WHERE session_date = ?1",
            params![date],
            |r| r.get(0),
        )
        .unwrap_or(0);

    Ok(DayDetail {
        date,
        note,
        files,
        tasks,
        focus_minutes: focus_seconds / 60,
        review_due_files,
    })
}

#[tauri::command]
pub fn upsert_daily_note(
    state: State<'_, AppState>,
    date: String,
    title: String,
    content: String,
    mood: String,
) -> Result<DailyNote, String> {
    validate_date(&date)?;
    let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;
    let updated_at = now_iso();

    conn.execute(
        "INSERT INTO daily_notes (study_date, title, content, mood, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT(study_date) DO UPDATE SET
            title = excluded.title,
            content = excluded.content,
            mood = excluded.mood,
            updated_at = excluded.updated_at",
        params![date, title, content, mood, updated_at],
    )
    .map_err(|e| format!("保存当日笔记失败: {}", e))?;

    Ok(DailyNote {
        study_date: date,
        title,
        content,
        mood,
        updated_at,
    })
}

#[tauri::command]
pub fn search_workspace(state: State<'_, AppState>, query: String) -> Result<SearchResult, String> {
    let q = query.trim();
    if q.is_empty() {
        return Ok(SearchResult {
            files: Vec::new(),
            notes: Vec::new(),
            tasks: Vec::new(),
        });
    }
    let pattern = format!("%{}%", q);
    let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;

    let files = query_study_files(
        &conn,
        "WHERE file_name LIKE ?1 OR note LIKE ?1 OR tags LIKE ?1 OR study_date LIKE ?1
         ORDER BY study_date DESC, created_at DESC LIMIT 60",
        &[&pattern],
    )?;

    let mut note_stmt = conn
        .prepare(
            "SELECT study_date, title, content, mood, updated_at
             FROM daily_notes
             WHERE title LIKE ?1 OR content LIKE ?1 OR study_date LIKE ?1
             ORDER BY study_date DESC LIMIT 30",
        )
        .map_err(|e| format!("搜索笔记失败: {}", e))?;
    let notes: Vec<DailyNote> = note_stmt
        .query_map(params![pattern], row_to_daily_note)
        .map_err(|e| format!("读取搜索笔记失败: {}", e))?
        .filter_map(|r| r.ok())
        .collect();

    let mut task_stmt = conn
        .prepare(
            "SELECT id, task_date, title, completed, priority, category, linked_file_id, sort_order, created_at, completed_at
             FROM daily_tasks
             WHERE title LIKE ?1 OR category LIKE ?1 OR task_date LIKE ?1
             ORDER BY task_date DESC, created_at DESC LIMIT 40",
        )
        .map_err(|e| format!("搜索任务失败: {}", e))?;
    let tasks: Vec<DailyTask> = task_stmt
        .query_map(params![pattern], row_to_daily_task)
        .map_err(|e| format!("读取搜索任务失败: {}", e))?
        .filter_map(|r| r.ok())
        .collect();

    Ok(SearchResult {
        files,
        notes,
        tasks,
    })
}

// ============================================================================
// File Operations, Hashing & Direct Native Opening
// ============================================================================

#[tauri::command]
pub fn add_files_to_date(
    state: State<'_, AppState>,
    date: String,
    paths: Vec<String>,
    storage_mode: Option<String>,
) -> Result<AddFilesResult, String> {
    validate_date(&date)?;

    let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;
    let mode = storage_mode.unwrap_or_else(|| get_setting(&conn, "storage_mode", "vault"));
    let interval_days = get_review_interval(&conn);
    let review_due_date = add_days_to_date(&date, interval_days)?;

    // Expand any dropped folders safely (up to 200 files per batch)
    let mut expanded_paths: Vec<PathBuf> = Vec::new();
    for raw in paths {
        let p = PathBuf::from(&raw);
        if p.is_file() {
            expanded_paths.push(p);
        } else if p.is_dir() {
            for entry in WalkDir::new(&p).into_iter().filter_map(|e| e.ok()) {
                if entry.file_type().is_file() {
                    expanded_paths.push(entry.path().to_path_buf());
                    if expanded_paths.len() >= 200 {
                        break;
                    }
                }
            }
        }
    }

    let target_dir = date_folder(&state.files_dir(), &date);
    if mode == "vault" {
        fs::create_dir_all(&target_dir).map_err(|e| format!("创建日期归档目录失败: {}", e))?;
    }

    let mut added: Vec<StudyFile> = Vec::new();
    let mut duplicates_detected: Vec<String> = Vec::new();
    let mut errors: Vec<String> = Vec::new();
    let now = now_iso();

    for src_path in expanded_paths {
        let orig_name = src_path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("未命名文件")
            .to_string();

        let original_clean = clean_windows_path(&src_path);

        let (stored_path_buf, final_name) = if mode == "linked" {
            (src_path.clone(), orig_name.clone())
        } else {
            let dest = unique_target_path(&target_dir, &orig_name);
            if let Err(e) = fs::copy(&src_path, &dest) {
                errors.push(format!("复制文件失败 ({}): {}", orig_name, e));
                continue;
            }
            ensure_writable(&dest);
            let name = dest
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or(&orig_name)
                .to_string();
            (dest, name)
        };

        let sha256 = match compute_sha256(&stored_path_buf) {
            Ok(h) => h,
            Err(e) => {
                errors.push(format!("计算哈希失败 ({}): {}", final_name, e));
                continue;
            }
        };

        let (file_size, modified_at_ms) = match file_meta(&stored_path_buf) {
            Ok(m) => m,
            Err(e) => {
                errors.push(format!("读取属性失败 ({}): {}", final_name, e));
                continue;
            }
        };

        // Check if identical SHA-256 already exists in vault (informational only; we still keep this day's editable copy)
        let dup_exists: bool = conn
            .query_row(
                "SELECT 1 FROM study_files WHERE sha256 = ?1 LIMIT 1",
                params![sha256],
                |_| Ok(true),
            )
            .optional()
            .unwrap_or(None)
            .unwrap_or(false);
        if dup_exists {
            duplicates_detected.push(final_name.clone());
        }

        let ext = extract_extension(&stored_path_buf);
        let stored_clean = clean_windows_path(&stored_path_buf);
        let id = Uuid::new_v4().to_string();

        let insert_res = conn.execute(
            "INSERT INTO study_files (
                id, study_date, review_due_date, file_name, extension,
                stored_path, original_path, storage_mode, file_size,
                sha256, initial_sha256, modified_at_ms, note, tags,
                review_status, review_count, last_reviewed_at, created_at, updated_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, '', '', 'pending', 0, NULL, ?13, ?13)",
            params![
                id,
                date,
                review_due_date,
                final_name,
                ext,
                stored_clean,
                original_clean,
                mode,
                file_size,
                sha256,
                sha256,
                modified_at_ms,
                now
            ],
        );

        match insert_res {
            Ok(_) => {
                added.push(StudyFile {
                    id,
                    study_date: date.clone(),
                    review_due_date: review_due_date.clone(),
                    file_name: final_name,
                    extension: ext,
                    stored_path: stored_clean,
                    original_path: original_clean,
                    storage_mode: mode.clone(),
                    file_size,
                    sha256: sha256.clone(),
                    initial_sha256: sha256,
                    modified_at_ms,
                    note: String::new(),
                    tags: String::new(),
                    review_status: "pending".to_string(),
                    review_count: 0,
                    last_reviewed_at: None,
                    created_at: now.clone(),
                    updated_at: now.clone(),
                    file_exists: true,
                    externally_modified: false,
                });
            }
            Err(e) => {
                errors.push(format!("写入数据库失败 ({}): {}", final_name, e));
            }
        }
    }

    Ok(AddFilesResult {
        added,
        duplicates_detected,
        errors,
    })
}

/// Create a brand-new real file on disk inside that day's vault folder (e.g. quick .md or .txt study note)
/// so the user can immediately open and edit it in their system editor!
#[tauri::command]
pub fn create_new_study_file(
    state: State<'_, AppState>,
    date: String,
    file_name: String,
    initial_content: Option<String>,
) -> Result<StudyFile, String> {
    validate_date(&date)?;
    let trimmed = file_name.trim();
    if trimmed.is_empty() {
        return Err("文件名不能为空".to_string());
    }

    let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;
    let interval_days = get_review_interval(&conn);
    let review_due_date = add_days_to_date(&date, interval_days)?;

    let target_dir = date_folder(&state.files_dir(), &date);
    fs::create_dir_all(&target_dir).map_err(|e| format!("创建目录失败: {}", e))?;

    let desired = if trimmed.contains('.') {
        trimmed.to_string()
    } else {
        format!("{}.md", trimmed)
    };
    let dest = unique_target_path(&target_dir, &desired);
    let content = initial_content.unwrap_or_else(|| format!("# {}\n\n记录日期：{}\n\n", desired, date));

    fs::write(&dest, content.as_bytes()).map_err(|e| format!("创建文件失败: {}", e))?;
    ensure_writable(&dest);

    let final_name = dest
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or(&desired)
        .to_string();
    let ext = extract_extension(&dest);
    let stored_clean = clean_windows_path(&dest);
    let sha256 = compute_sha256(&dest)?;
    let (file_size, modified_at_ms) = file_meta(&dest)?;
    let id = Uuid::new_v4().to_string();
    let now = now_iso();

    conn.execute(
        "INSERT INTO study_files (
            id, study_date, review_due_date, file_name, extension,
            stored_path, original_path, storage_mode, file_size,
            sha256, initial_sha256, modified_at_ms, note, tags,
            review_status, review_count, last_reviewed_at, created_at, updated_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'vault', ?8, ?9, ?10, ?11, '', '', 'pending', 0, NULL, ?12, ?12)",
        params![
            id,
            date,
            review_due_date,
            final_name,
            ext,
            stored_clean,
            stored_clean,
            file_size,
            sha256,
            sha256,
            modified_at_ms,
            now
        ],
    )
    .map_err(|e| format!("保存新文件记录失败: {}", e))?;

    Ok(StudyFile {
        id,
        study_date: date,
        review_due_date,
        file_name: final_name,
        extension: ext,
        stored_path: stored_clean.clone(),
        original_path: stored_clean,
        storage_mode: "vault".to_string(),
        file_size,
        sha256: sha256.clone(),
        initial_sha256: sha256,
        modified_at_ms,
        note: String::new(),
        tags: String::new(),
        review_status: "pending".to_string(),
        review_count: 0,
        last_reviewed_at: None,
        created_at: now.clone(),
        updated_at: now,
        file_exists: true,
        externally_modified: false,
    })
}

/// Open the actual file on disk directly with Windows default application.
/// Any edits and saves (e.g. in Microsoft Word / WPS / Acrobat / VS Code) persist directly to disk!
#[tauri::command]
pub fn open_study_file(state: State<'_, AppState>, file_id: String) -> Result<String, String> {
    let stored_path: String = {
        let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;
        conn.query_row(
            "SELECT stored_path FROM study_files WHERE id = ?1",
            params![file_id],
            |r| r.get(0),
        )
        .map_err(|_| "未找到该文件记录".to_string())?
    };

    open_actual_file(&stored_path)?;
    Ok(stored_path)
}

#[tauri::command]
pub fn reveal_study_file(state: State<'_, AppState>, file_id: String) -> Result<(), String> {
    let stored_path: String = {
        let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;
        conn.query_row(
            "SELECT stored_path FROM study_files WHERE id = ?1",
            params![file_id],
            |r| r.get(0),
        )
        .map_err(|_| "未找到该文件记录".to_string())?
    };

    reveal_in_explorer(&stored_path)
}

#[tauri::command]
pub fn update_study_file(
    state: State<'_, AppState>,
    file_id: String,
    note: Option<String>,
    tags: Option<String>,
    review_due_date: Option<String>,
) -> Result<StudyFile, String> {
    if let Some(ref due) = review_due_date {
        validate_date(due)?;
    }

    let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;
    let now = now_iso();

    if let Some(n) = note {
        conn.execute(
            "UPDATE study_files SET note = ?1, updated_at = ?2 WHERE id = ?3",
            params![n, now, file_id],
        )
        .map_err(|e| format!("更新文件备注失败: {}", e))?;
    }
    if let Some(t) = tags {
        conn.execute(
            "UPDATE study_files SET tags = ?1, updated_at = ?2 WHERE id = ?3",
            params![t, now, file_id],
        )
        .map_err(|e| format!("更新文件标签失败: {}", e))?;
    }
    if let Some(due) = review_due_date {
        conn.execute(
            "UPDATE study_files SET review_due_date = ?1, updated_at = ?2 WHERE id = ?3",
            params![due, now, file_id],
        )
        .map_err(|e| format!("更新复习日期失败: {}", e))?;
    }

    let mut files = query_study_files(&conn, "WHERE id = ?1", &[&file_id])?;
    files.pop().ok_or_else(|| "未找到该文件".to_string())
}

#[tauri::command]
pub fn rename_study_file(
    state: State<'_, AppState>,
    file_id: String,
    new_name: String,
) -> Result<StudyFile, String> {
    let cleaned = sanitize_filename(&new_name);
    if cleaned.is_empty() {
        return Err("文件名不能为空".to_string());
    }

    let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;
    let (old_path_str, old_name): (String, String) = conn
        .query_row(
            "SELECT stored_path, file_name FROM study_files WHERE id = ?1",
            params![file_id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .map_err(|_| "未找到该文件记录".to_string())?;

    if cleaned == old_name {
        let mut files = query_study_files(&conn, "WHERE id = ?1", &[&file_id])?;
        return files.pop().ok_or_else(|| "未找到该文件".to_string());
    }

    let old_path = Path::new(&old_path_str);
    if !old_path.exists() {
        return Err("磁盘上的实际文件不存在，无法重命名".to_string());
    }

    let parent = old_path.parent().ok_or_else(|| "无法确定文件所在目录".to_string())?;
    // Preserve original extension if user typed a name without extension while original had one.
    let final_target_name = if !cleaned.contains('.') {
        if let Some(ext) = old_path.extension().and_then(|e| e.to_str()) {
            format!("{}.{}", cleaned, ext)
        } else {
            cleaned
        }
    } else {
        cleaned
    };

    let new_path = parent.join(&final_target_name);
    if new_path.exists() && new_path != old_path {
        return Err(format!("同目录下已存在同名文件：{}", final_target_name));
    }

    move_file_on_disk(old_path, &new_path)?;
    let new_clean = clean_windows_path(&new_path);
    let new_ext = extract_extension(&new_path);
    let now = now_iso();

    conn.execute(
        "UPDATE study_files SET file_name = ?1, extension = ?2, stored_path = ?3, updated_at = ?4 WHERE id = ?5",
        params![final_target_name, new_ext, new_clean, now, file_id],
    )
    .map_err(|e| format!("更新数据库文件名失败: {}", e))?;

    let mut files = query_study_files(&conn, "WHERE id = ?1", &[&file_id])?;
    files.pop().ok_or_else(|| "未找到该文件".to_string())
}

#[tauri::command]
pub fn move_study_file_date(
    state: State<'_, AppState>,
    file_id: String,
    new_date: String,
    reset_review_due: bool,
) -> Result<StudyFile, String> {
    validate_date(&new_date)?;

    let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;
    let (old_path_str, file_name, storage_mode, old_review_due): (String, String, String, String) =
        conn.query_row(
            "SELECT stored_path, file_name, storage_mode, review_due_date FROM study_files WHERE id = ?1",
            params![file_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        )
        .map_err(|_| "未找到该文件记录".to_string())?;

    let new_review_due = if reset_review_due {
        add_days_to_date(&new_date, get_review_interval(&conn))?
    } else {
        old_review_due
    };

    let mut final_path_str = old_path_str.clone();
    let mut final_name = file_name.clone();

    if storage_mode == "vault" {
        let old_path = Path::new(&old_path_str);
        if old_path.exists() {
            let target_dir = date_folder(&state.files_dir(), &new_date);
            fs::create_dir_all(&target_dir).map_err(|e| format!("创建目标日期目录失败: {}", e))?;
            let dest = unique_target_path(&target_dir, &file_name);
            if dest != old_path {
                move_file_on_disk(old_path, &dest)?;
                final_path_str = clean_windows_path(&dest);
                final_name = dest
                    .file_name()
                    .and_then(|n| n.to_str())
                    .unwrap_or(&file_name)
                    .to_string();
            }
        }
    }

    let now = now_iso();
    conn.execute(
        "UPDATE study_files
         SET study_date = ?1, review_due_date = ?2, stored_path = ?3, file_name = ?4, updated_at = ?5
         WHERE id = ?6",
        params![new_date, new_review_due, final_path_str, final_name, now, file_id],
    )
    .map_err(|e| format!("移动文件日期失败: {}", e))?;

    let mut files = query_study_files(&conn, "WHERE id = ?1", &[&file_id])?;
    files.pop().ok_or_else(|| "未找到该文件".to_string())
}

#[tauri::command]
pub fn delete_study_file(
    state: State<'_, AppState>,
    file_id: String,
    delete_from_disk: bool,
) -> Result<(), String> {
    let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;
    let (stored_path, storage_mode): (String, String) = conn
        .query_row(
            "SELECT stored_path, storage_mode FROM study_files WHERE id = ?1",
            params![file_id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .map_err(|_| "未找到该文件记录".to_string())?;

    if delete_from_disk && storage_mode == "vault" {
        let p = Path::new(&stored_path);
        if p.exists() {
            fs::remove_file(p).map_err(|e| {
                format!("无法删除磁盘文件（可能正被 Word 等程序占用，请关闭后再试）：{}", e)
            })?;
        }
    }

    conn.execute("DELETE FROM study_files WHERE id = ?1", params![file_id])
        .map_err(|e| format!("删除数据库记录失败: {}", e))?;

    Ok(())
}

#[tauri::command]
pub fn sync_modified_files(
    state: State<'_, AppState>,
    file_ids: Option<Vec<String>>,
) -> Result<SyncResult, String> {
    let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;
    sync_files_internal(&conn, file_ids.as_deref())
}

#[tauri::command]
pub fn run_integrity_check(
    state: State<'_, AppState>,
    auto_sync_modified: bool,
) -> Result<IntegrityReport, String> {
    let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;
    let files = query_study_files(&conn, "ORDER BY study_date DESC, created_at DESC", &[])?;

    let mut items: Vec<IntegrityItem> = Vec::new();
    let mut intact_count = 0i64;
    let mut modified_count = 0i64;
    let mut missing_count = 0i64;
    let mut synced_count = 0i64;
    let now = now_iso();

    for f in &files {
        let p = Path::new(&f.stored_path);
        if !p.exists() {
            missing_count += 1;
            items.push(IntegrityItem {
                file_id: f.id.clone(),
                file_name: f.file_name.clone(),
                study_date: f.study_date.clone(),
                stored_path: f.stored_path.clone(),
                status: "missing".to_string(),
                old_sha256: f.sha256.clone(),
                current_sha256: None,
                old_size: f.file_size,
                current_size: None,
            });
            continue;
        }

        let current_sha = compute_sha256(p)?;
        let (current_size, current_mtime) = file_meta(p)?;

        if current_sha == f.sha256 {
            intact_count += 1;
            items.push(IntegrityItem {
                file_id: f.id.clone(),
                file_name: f.file_name.clone(),
                study_date: f.study_date.clone(),
                stored_path: f.stored_path.clone(),
                status: "intact".to_string(),
                old_sha256: f.sha256.clone(),
                current_sha256: Some(current_sha),
                old_size: f.file_size,
                current_size: Some(current_size),
            });
        } else if auto_sync_modified {
            let _ = conn.execute(
                "UPDATE study_files SET sha256 = ?1, file_size = ?2, modified_at_ms = ?3, updated_at = ?4 WHERE id = ?5",
                params![current_sha, current_size, current_mtime, now, f.id],
            );
            synced_count += 1;
            items.push(IntegrityItem {
                file_id: f.id.clone(),
                file_name: f.file_name.clone(),
                study_date: f.study_date.clone(),
                stored_path: f.stored_path.clone(),
                status: "synced".to_string(),
                old_sha256: f.sha256.clone(),
                current_sha256: Some(current_sha),
                old_size: f.file_size,
                current_size: Some(current_size),
            });
        } else {
            modified_count += 1;
            items.push(IntegrityItem {
                file_id: f.id.clone(),
                file_name: f.file_name.clone(),
                study_date: f.study_date.clone(),
                stored_path: f.stored_path.clone(),
                status: "modified".to_string(),
                old_sha256: f.sha256.clone(),
                current_sha256: Some(current_sha),
                old_size: f.file_size,
                current_size: Some(current_size),
            });
        }
    }

    Ok(IntegrityReport {
        checked_at: now,
        total_files: files.len() as i64,
        intact_count,
        modified_count,
        missing_count,
        synced_count,
        items,
    })
}

// ============================================================================
// 15-Day Spaced Review Center
// ============================================================================

#[tauri::command]
pub fn get_review_dashboard(
    state: State<'_, AppState>,
    today: Option<String>,
) -> Result<ReviewDashboard, String> {
    let today_date = today.unwrap_or_else(today_str);
    validate_date(&today_date)?;
    let upcoming_limit = add_days_to_date(&today_date, 15)?;

    let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;
    let _ = sync_files_internal(&conn, None);

    let due_today = query_study_files(
        &conn,
        "WHERE review_due_date = ?1 AND review_status = 'pending' ORDER BY created_at ASC",
        &[&today_date],
    )?;

    let overdue = query_study_files(
        &conn,
        "WHERE review_due_date < ?1 AND review_status = 'pending' ORDER BY review_due_date ASC, created_at ASC",
        &[&today_date],
    )?;

    let upcoming = query_study_files(
        &conn,
        "WHERE review_due_date > ?1 AND review_due_date <= ?2 AND review_status = 'pending' ORDER BY review_due_date ASC, created_at ASC",
        &[&today_date, &upcoming_limit],
    )?;

    let completed = query_study_files(
        &conn,
        "WHERE review_status = 'completed' ORDER BY last_reviewed_at DESC, updated_at DESC LIMIT 120",
        &[],
    )?;

    Ok(ReviewDashboard {
        today: today_date,
        due_today,
        overdue,
        upcoming,
        completed,
    })
}

#[tauri::command]
pub fn complete_file_review(
    state: State<'_, AppState>,
    file_id: String,
    review_note: Option<String>,
    schedule_next_days: Option<i64>,
) -> Result<StudyFile, String> {
    let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;
    let now = now_iso();
    let today = today_str();

    if let Some(days) = schedule_next_days {
        let next_due = add_days_to_date(&today, days.max(1))?;
        if let Some(note) = review_note {
            conn.execute(
                "UPDATE study_files
                 SET review_status = 'pending', review_count = review_count + 1,
                     last_reviewed_at = ?1, review_due_date = ?2, note = ?3, updated_at = ?1
                 WHERE id = ?4",
                params![now, next_due, note, file_id],
            )
            .map_err(|e| format!("安排下轮复习失败: {}", e))?;
        } else {
            conn.execute(
                "UPDATE study_files
                 SET review_status = 'pending', review_count = review_count + 1,
                     last_reviewed_at = ?1, review_due_date = ?2, updated_at = ?1
                 WHERE id = ?3",
                params![now, next_due, file_id],
            )
            .map_err(|e| format!("安排下轮复习失败: {}", e))?;
        }
    } else if let Some(note) = review_note {
        conn.execute(
            "UPDATE study_files
             SET review_status = 'completed', review_count = review_count + 1,
                 last_reviewed_at = ?1, note = ?2, updated_at = ?1
             WHERE id = ?3",
            params![now, note, file_id],
        )
        .map_err(|e| format!("标记复习完成失败: {}", e))?;
    } else {
        conn.execute(
            "UPDATE study_files
             SET review_status = 'completed', review_count = review_count + 1,
                 last_reviewed_at = ?1, updated_at = ?1
             WHERE id = ?2",
            params![now, file_id],
        )
        .map_err(|e| format!("标记复习完成失败: {}", e))?;
    }

    let mut files = query_study_files(&conn, "WHERE id = ?1", &[&file_id])?;
    files.pop().ok_or_else(|| "未找到该文件".to_string())
}

#[tauri::command]
pub fn reschedule_file_review(
    state: State<'_, AppState>,
    file_id: String,
    new_due_date: String,
) -> Result<StudyFile, String> {
    validate_date(&new_due_date)?;
    let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;
    let now = now_iso();

    conn.execute(
        "UPDATE study_files SET review_due_date = ?1, review_status = 'pending', updated_at = ?2 WHERE id = ?3",
        params![new_due_date, now, file_id],
    )
    .map_err(|e| format!("调整复习日期失败: {}", e))?;

    let mut files = query_study_files(&conn, "WHERE id = ?1", &[&file_id])?;
    files.pop().ok_or_else(|| "未找到该文件".to_string())
}

#[tauri::command]
pub fn reopen_file_review(state: State<'_, AppState>, file_id: String) -> Result<StudyFile, String> {
    let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;
    let now = now_iso();
    conn.execute(
        "UPDATE study_files SET review_status = 'pending', updated_at = ?1 WHERE id = ?2",
        params![now, file_id],
    )
    .map_err(|e| format!("重新打开复习失败: {}", e))?;
    let mut files = query_study_files(&conn, "WHERE id = ?1", &[&file_id])?;
    files.pop().ok_or_else(|| "未找到该文件".to_string())
}

// ============================================================================
// Daily Tasks
// ============================================================================

#[tauri::command]
pub fn add_daily_task(
    state: State<'_, AppState>,
    task_date: String,
    title: String,
    priority: Option<String>,
    category: Option<String>,
    linked_file_id: Option<String>,
) -> Result<DailyTask, String> {
    validate_date(&task_date)?;
    let trimmed = title.trim();
    if trimmed.is_empty() {
        return Err("任务内容不能为空".to_string());
    }

    let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;
    let id = Uuid::new_v4().to_string();
    let prio = priority.unwrap_or_else(|| "medium".to_string());
    let cat = category.unwrap_or_else(|| "学习".to_string());
    let now = now_iso();

    let next_order: i64 = conn
        .query_row(
            "SELECT COALESCE(MAX(sort_order), 0) + 1 FROM daily_tasks WHERE task_date = ?1",
            params![task_date],
            |r| r.get(0),
        )
        .unwrap_or(1);

    conn.execute(
        "INSERT INTO daily_tasks (id, task_date, title, completed, priority, category, linked_file_id, sort_order, created_at, completed_at)
         VALUES (?1, ?2, ?3, 0, ?4, ?5, ?6, ?7, ?8, NULL)",
        params![id, task_date, trimmed, prio, cat, linked_file_id, next_order, now],
    )
    .map_err(|e| format!("添加任务失败: {}", e))?;

    Ok(DailyTask {
        id,
        task_date,
        title: trimmed.to_string(),
        completed: false,
        priority: prio,
        category: cat,
        linked_file_id,
        sort_order: next_order,
        created_at: now,
        completed_at: None,
    })
}

#[tauri::command]
pub fn toggle_daily_task(state: State<'_, AppState>, task_id: String) -> Result<DailyTask, String> {
    let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;
    let current: i64 = conn
        .query_row(
            "SELECT completed FROM daily_tasks WHERE id = ?1",
            params![task_id],
            |r| r.get(0),
        )
        .map_err(|_| "未找到该任务".to_string())?;

    let next = if current == 0 { 1 } else { 0 };
    let completed_at = if next == 1 { Some(now_iso()) } else { None };

    conn.execute(
        "UPDATE daily_tasks SET completed = ?1, completed_at = ?2 WHERE id = ?3",
        params![next, completed_at, task_id],
    )
    .map_err(|e| format!("更新任务状态失败: {}", e))?;

    conn.query_row(
        "SELECT id, task_date, title, completed, priority, category, linked_file_id, sort_order, created_at, completed_at
         FROM daily_tasks WHERE id = ?1",
        params![task_id],
        row_to_daily_task,
    )
    .map_err(|e| format!("读取更新后任务失败: {}", e))
}

#[tauri::command]
pub fn update_daily_task(
    state: State<'_, AppState>,
    task_id: String,
    title: String,
    priority: String,
    category: String,
) -> Result<DailyTask, String> {
    let trimmed = title.trim();
    if trimmed.is_empty() {
        return Err("任务标题不能为空".to_string());
    }
    let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;
    conn.execute(
        "UPDATE daily_tasks SET title = ?1, priority = ?2, category = ?3 WHERE id = ?4",
        params![trimmed, priority, category, task_id],
    )
    .map_err(|e| format!("修改任务失败: {}", e))?;

    conn.query_row(
        "SELECT id, task_date, title, completed, priority, category, linked_file_id, sort_order, created_at, completed_at
         FROM daily_tasks WHERE id = ?1",
        params![task_id],
        row_to_daily_task,
    )
    .map_err(|e| format!("读取任务失败: {}", e))
}

#[tauri::command]
pub fn delete_daily_task(state: State<'_, AppState>, task_id: String) -> Result<(), String> {
    let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;
    conn.execute("DELETE FROM daily_tasks WHERE id = ?1", params![task_id])
        .map_err(|e| format!("删除任务失败: {}", e))?;
    Ok(())
}

#[tauri::command]
pub fn carryover_unfinished_tasks(
    state: State<'_, AppState>,
    to_date: String,
) -> Result<i64, String> {
    validate_date(&to_date)?;
    let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;
    let moved = conn
        .execute(
            "UPDATE daily_tasks SET task_date = ?1 WHERE task_date < ?1 AND completed = 0",
            params![to_date],
        )
        .map_err(|e| format!("结转未完成任务失败: {}", e))?;
    Ok(moved as i64)
}

// ============================================================================
// Quick Links (AI Launchpad & Custom Websites)
// ============================================================================

#[tauri::command]
pub fn list_quick_links(state: State<'_, AppState>) -> Result<Vec<QuickLink>, String> {
    let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;
    let mut stmt = conn
        .prepare(
            "SELECT id, name, url, category, icon, accent_color, description, pinned, sort_order, created_at
             FROM quick_links ORDER BY pinned DESC, sort_order ASC, created_at ASC",
        )
        .map_err(|e| format!("查询快捷入口失败: {}", e))?;
    let rows = stmt
        .query_map([], row_to_quick_link)
        .map_err(|e| format!("读取快捷入口失败: {}", e))?;
    Ok(rows.filter_map(|r| r.ok()).collect())
}

#[tauri::command]
pub fn save_quick_link(
    state: State<'_, AppState>,
    input: QuickLinkInput,
) -> Result<QuickLink, String> {
    let name = input.name.trim().to_string();
    let raw_url = input.url.trim().to_string();
    if name.is_empty() || raw_url.is_empty() {
        return Err("名称和网址均不能为空".to_string());
    }
    let url = if raw_url.starts_with("http://") || raw_url.starts_with("https://") {
        raw_url
    } else {
        format!("https://{}", raw_url)
    };

    let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;
    let now = now_iso();

    if let Some(existing_id) = input.id.filter(|s| !s.trim().is_empty()) {
        conn.execute(
            "UPDATE quick_links
             SET name = ?1, url = ?2, category = ?3, icon = ?4, accent_color = ?5, description = ?6, pinned = ?7
             WHERE id = ?8",
            params![
                name,
                url,
                input.category,
                input.icon,
                input.accent_color,
                input.description,
                if input.pinned { 1 } else { 0 },
                existing_id
            ],
        )
        .map_err(|e| format!("更新网站入口失败: {}", e))?;

        conn.query_row(
            "SELECT id, name, url, category, icon, accent_color, description, pinned, sort_order, created_at
             FROM quick_links WHERE id = ?1",
            params![existing_id],
            row_to_quick_link,
        )
        .map_err(|e| format!("读取网站入口失败: {}", e))
    } else {
        let id = Uuid::new_v4().to_string();
        let sort_order = input.sort_order.unwrap_or_else(|| {
            conn.query_row(
                "SELECT COALESCE(MAX(sort_order), 0) + 1 FROM quick_links",
                [],
                |r| r.get(0),
            )
            .unwrap_or(1)
        });
        conn.execute(
            "INSERT INTO quick_links (id, name, url, category, icon, accent_color, description, pinned, sort_order, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
            params![
                id,
                name,
                url,
                input.category,
                input.icon,
                input.accent_color,
                input.description,
                if input.pinned { 1 } else { 0 },
                sort_order,
                now
            ],
        )
        .map_err(|e| format!("添加自定义网站失败: {}", e))?;

        Ok(QuickLink {
            id,
            name,
            url,
            category: input.category,
            icon: input.icon,
            accent_color: input.accent_color,
            description: input.description,
            pinned: input.pinned,
            sort_order,
            created_at: now,
        })
    }
}

#[tauri::command]
pub fn delete_quick_link(state: State<'_, AppState>, link_id: String) -> Result<(), String> {
    let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;
    conn.execute("DELETE FROM quick_links WHERE id = ?1", params![link_id])
        .map_err(|e| format!("删除网站入口失败: {}", e))?;
    Ok(())
}

#[tauri::command]
pub fn open_external_url(url: String) -> Result<(), String> {
    open_web_url(&url)
}

// ============================================================================
// Focus Sessions (Pomodoro / Countdown / Stopwatch)
// ============================================================================

#[tauri::command]
pub fn record_focus_session(
    state: State<'_, AppState>,
    session_date: String,
    mode: String,
    label: String,
    duration_seconds: i64,
) -> Result<FocusSession, String> {
    validate_date(&session_date)?;
    if duration_seconds <= 0 {
        return Err("专注时长必须大于 0 秒".to_string());
    }
    let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;
    let id = Uuid::new_v4().to_string();
    let completed_at = now_iso();
    let clean_label = if label.trim().is_empty() {
        "专注学习".to_string()
    } else {
        label.trim().to_string()
    };

    conn.execute(
        "INSERT INTO focus_sessions (id, session_date, mode, label, duration_seconds, completed_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![id, session_date, mode, clean_label, duration_seconds, completed_at],
    )
    .map_err(|e| format!("保存专注记录失败: {}", e))?;

    Ok(FocusSession {
        id,
        session_date,
        mode,
        label: clean_label,
        duration_seconds,
        completed_at,
    })
}

#[tauri::command]
pub fn list_focus_sessions(
    state: State<'_, AppState>,
    date: Option<String>,
    limit: Option<i64>,
) -> Result<Vec<FocusSession>, String> {
    let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;
    let max_rows = limit.unwrap_or(30).clamp(1, 200);

    if let Some(d) = date {
        validate_date(&d)?;
        let mut stmt = conn
            .prepare(
                "SELECT id, session_date, mode, label, duration_seconds, completed_at
                 FROM focus_sessions WHERE session_date = ?1
                 ORDER BY completed_at DESC LIMIT ?2",
            )
            .map_err(|e| format!("查询专注记录失败: {}", e))?;
        let rows = stmt
            .query_map(params![d, max_rows], row_to_focus_session)
            .map_err(|e| format!("读取专注记录失败: {}", e))?;
        Ok(rows.filter_map(|r| r.ok()).collect())
    } else {
        let mut stmt = conn
            .prepare(
                "SELECT id, session_date, mode, label, duration_seconds, completed_at
                 FROM focus_sessions
                 ORDER BY completed_at DESC LIMIT ?1",
            )
            .map_err(|e| format!("查询专注记录失败: {}", e))?;
        let rows = stmt
            .query_map(params![max_rows], row_to_focus_session)
            .map_err(|e| format!("读取专注记录失败: {}", e))?;
        Ok(rows.filter_map(|r| r.ok()).collect())
    }
}

// ============================================================================
// Local Backup & Verification
// ============================================================================

#[tauri::command]
pub fn create_local_backup(
    state: State<'_, AppState>,
    target_dir: Option<String>,
    note: Option<String>,
) -> Result<BackupRecord, String> {
    let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;
    create_vault_backup(&state, &conn, target_dir, note.unwrap_or_default())
}

#[tauri::command]
pub fn list_backup_records(state: State<'_, AppState>) -> Result<Vec<BackupRecord>, String> {
    let conn = state.db.lock().map_err(|_| "数据库锁异常".to_string())?;
    let mut stmt = conn
        .prepare(
            "SELECT id, backup_path, file_count, total_bytes, archive_size, manifest_sha256, created_at, note
             FROM backup_records ORDER BY created_at DESC LIMIT 50",
        )
        .map_err(|e| format!("查询备份历史失败: {}", e))?;

    let rows = stmt
        .query_map([], |r| {
            Ok(BackupRecord {
                id: r.get(0)?,
                backup_path: r.get(1)?,
                file_count: r.get(2)?,
                total_bytes: r.get(3)?,
                archive_size: r.get(4)?,
                manifest_sha256: r.get(5)?,
                created_at: r.get(6)?,
                note: r.get(7)?,
            })
        })
        .map_err(|e| format!("读取备份历史失败: {}", e))?;

    Ok(rows.filter_map(|r| r.ok()).collect())
}

#[tauri::command]
pub fn verify_local_backup(backup_path: String) -> Result<BackupVerification, String> {
    verify_vault_backup(&backup_path)
}

#[tauri::command]
pub fn reveal_path_in_explorer(path: String) -> Result<(), String> {
    reveal_in_explorer(&path)
}
