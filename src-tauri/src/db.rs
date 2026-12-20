use crate::models::{DailyNote, DailyTask, FocusSession, QuickLink, StudyFile};
use chrono::{Duration, Local, NaiveDate};
use rusqlite::{params, Connection, OptionalExtension, Row};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use uuid::Uuid;

pub struct AppState {
    pub db: Mutex<Connection>,
    pub vault_dir: PathBuf,
    pub db_path: PathBuf,
}

impl AppState {
    pub fn initialize(base_dir: PathBuf) -> Result<Self, String> {
        let vault_dir = base_dir.join("vault");
        let files_dir = vault_dir.join("files");
        let backups_dir = vault_dir.join("backups");

        fs::create_dir_all(&files_dir)
            .map_err(|e| format!("无法创建文件存储目录: {}", e))?;
        fs::create_dir_all(&backups_dir)
            .map_err(|e| format!("无法创建备份目录: {}", e))?;

        let db_path = vault_dir.join("workbench.db");
        let conn = Connection::open(&db_path)
            .map_err(|e| format!("无法打开 SQLite 数据库: {}", e))?;

        conn.execute_batch(
            "
            PRAGMA journal_mode = WAL;
            PRAGMA synchronous = NORMAL;
            PRAGMA foreign_keys = ON;
            PRAGMA busy_timeout = 5000;

            CREATE TABLE IF NOT EXISTS study_files (
                id TEXT PRIMARY KEY,
                study_date TEXT NOT NULL,
                review_due_date TEXT NOT NULL,
                file_name TEXT NOT NULL,
                extension TEXT NOT NULL DEFAULT '',
                stored_path TEXT NOT NULL,
                original_path TEXT NOT NULL DEFAULT '',
                storage_mode TEXT NOT NULL DEFAULT 'vault',
                file_size INTEGER NOT NULL DEFAULT 0,
                sha256 TEXT NOT NULL DEFAULT '',
                initial_sha256 TEXT NOT NULL DEFAULT '',
                modified_at_ms INTEGER NOT NULL DEFAULT 0,
                note TEXT NOT NULL DEFAULT '',
                tags TEXT NOT NULL DEFAULT '',
                review_status TEXT NOT NULL DEFAULT 'pending',
                review_count INTEGER NOT NULL DEFAULT 0,
                last_reviewed_at TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_study_files_study_date ON study_files(study_date);
            CREATE INDEX IF NOT EXISTS idx_study_files_review_due ON study_files(review_due_date, review_status);
            CREATE INDEX IF NOT EXISTS idx_study_files_sha256 ON study_files(sha256);

            CREATE TABLE IF NOT EXISTS daily_notes (
                study_date TEXT PRIMARY KEY,
                title TEXT NOT NULL DEFAULT '',
                content TEXT NOT NULL DEFAULT '',
                mood TEXT NOT NULL DEFAULT '',
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS daily_tasks (
                id TEXT PRIMARY KEY,
                task_date TEXT NOT NULL,
                title TEXT NOT NULL,
                completed INTEGER NOT NULL DEFAULT 0,
                priority TEXT NOT NULL DEFAULT 'medium',
                category TEXT NOT NULL DEFAULT '学习',
                linked_file_id TEXT,
                sort_order INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                completed_at TEXT
            );

            CREATE INDEX IF NOT EXISTS idx_daily_tasks_date ON daily_tasks(task_date);

            CREATE TABLE IF NOT EXISTS quick_links (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                url TEXT NOT NULL,
                category TEXT NOT NULL DEFAULT 'ai',
                icon TEXT NOT NULL DEFAULT '✨',
                accent_color TEXT NOT NULL DEFAULT '#4F46E5',
                description TEXT NOT NULL DEFAULT '',
                pinned INTEGER NOT NULL DEFAULT 1,
                sort_order INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS focus_sessions (
                id TEXT PRIMARY KEY,
                session_date TEXT NOT NULL,
                mode TEXT NOT NULL,
                label TEXT NOT NULL DEFAULT '专注学习',
                duration_seconds INTEGER NOT NULL,
                completed_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_focus_sessions_date ON focus_sessions(session_date);

            CREATE TABLE IF NOT EXISTS backup_records (
                id TEXT PRIMARY KEY,
                backup_path TEXT NOT NULL,
                file_count INTEGER NOT NULL DEFAULT 0,
                total_bytes INTEGER NOT NULL DEFAULT 0,
                archive_size INTEGER NOT NULL DEFAULT 0,
                manifest_sha256 TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL,
                note TEXT NOT NULL DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS app_settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
            ",
        )
        .map_err(|e| format!("初始化数据库表结构失败: {}", e))?;

        seed_defaults(&conn)?;

        Ok(Self {
            db: Mutex::new(conn),
            vault_dir,
            db_path,
        })
    }

    pub fn files_dir(&self) -> PathBuf {
        self.vault_dir.join("files")
    }

    pub fn backups_dir(&self) -> PathBuf {
        self.vault_dir.join("backups")
    }
}

pub fn now_iso() -> String {
    Local::now().format("%Y-%m-%d %H:%M:%S").to_string()
}

pub fn today_str() -> String {
    Local::now().format("%Y-%m-%d").to_string()
}

pub fn add_days_to_date(date_str: &str, days: i64) -> Result<String, String> {
    let date = NaiveDate::parse_from_str(date_str, "%Y-%m-%d")
        .map_err(|e| format!("日期格式无效 ({}): {}", date_str, e))?;
    let next = date + Duration::days(days);
    Ok(next.format("%Y-%m-%d").to_string())
}

pub fn get_setting(conn: &Connection, key: &str, default_val: &str) -> String {
    conn.query_row(
        "SELECT value FROM app_settings WHERE key = ?1",
        params![key],
        |row| row.get::<_, String>(0),
    )
    .optional()
    .unwrap_or(None)
    .unwrap_or_else(|| default_val.to_string())
}

pub fn set_setting(conn: &Connection, key: &str, value: &str) -> Result<(), String> {
    conn.execute(
        "INSERT INTO app_settings (key, value) VALUES (?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        params![key, value],
    )
    .map_err(|e| format!("保存设置失败: {}", e))?;
    Ok(())
}

fn seed_defaults(conn: &Connection) -> Result<(), String> {
    let seeded = get_setting(conn, "initialized_v1", "0");
    if seeded == "1" {
        return Ok(());
    }

    set_setting(conn, "storage_mode", "vault")?;
    set_setting(conn, "review_interval_days", "15")?;
    set_setting(conn, "daily_motto", "日拱一卒，功不唐捐；慢即是快，久久为功。")?;

    let link_count: i64 = conn
        .query_row("SELECT COUNT(*) FROM quick_links", [], |r| r.get(0))
        .unwrap_or(0);

    if link_count == 0 {
        let now = now_iso();
        let default_links = [
            ("DeepSeek", "https://chat.deepseek.com", "ai", "DS", "#2563EB", "深度推理与代码问答", 1, 1),
            ("Kimi 智能助手", "https://kimi.moonshot.cn", "ai", "KM", "#0F172A", "长文档总结与文献阅读", 1, 2),
            ("ChatGPT", "https://chatgpt.com", "ai", "GP", "#10A37F", "全能通用对话与写作助手", 1, 3),
            ("Claude", "https://claude.ai", "ai", "CL", "#D97757", "精细写作与逻辑分析", 1, 4),
            ("Gemini", "https://gemini.google.com", "ai", "GM", "#4F46E5", "多模态理解与资料研究", 1, 5),
            ("豆包", "https://www.doubao.com", "ai", "DB", "#0EA5E9", "高效中文学习与日常问答", 1, 6),
            ("秘塔 AI 搜索", "https://metaso.cn", "ai", "MT", "#7C3AED", "无广告学术与中文深度检索", 1, 7),
            ("Perplexity", "https://www.perplexity.ai", "ai", "PX", "#0D9488", "带引用来源的即时研究搜索", 1, 8),
            ("哔哩哔哩", "https://www.bilibili.com", "study", "BL", "#FB7299", "公开课、网课与技术教程", 0, 9),
            ("GitHub", "https://github.com", "study", "GH", "#24292F", "开源代码与项目资料库", 0, 10),
        ];

        for (name, url, cat, icon, color, desc, pinned, order) in default_links {
            conn.execute(
                "INSERT INTO quick_links (id, name, url, category, icon, accent_color, description, pinned, sort_order, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
                params![Uuid::new_v4().to_string(), name, url, cat, icon, color, desc, pinned, order, now],
            )
            .map_err(|e| format!("初始化默认入口失败: {}", e))?;
        }
    }

    set_setting(conn, "initialized_v1", "1")?;
    Ok(())
}

pub fn row_to_study_file(row: &Row<'_>) -> rusqlite::Result<StudyFile> {
    let stored_path: String = row.get(5)?;
    let sha256: String = row.get(9)?;
    let initial_sha256: String = row.get(10)?;
    let file_exists = Path::new(&stored_path).exists();
    let externally_modified = !sha256.is_empty() && !initial_sha256.is_empty() && sha256 != initial_sha256;

    Ok(StudyFile {
        id: row.get(0)?,
        study_date: row.get(1)?,
        review_due_date: row.get(2)?,
        file_name: row.get(3)?,
        extension: row.get(4)?,
        stored_path,
        original_path: row.get(6)?,
        storage_mode: row.get(7)?,
        file_size: row.get(8)?,
        sha256,
        initial_sha256,
        modified_at_ms: row.get(11)?,
        note: row.get(12)?,
        tags: row.get(13)?,
        review_status: row.get(14)?,
        review_count: row.get(15)?,
        last_reviewed_at: row.get(16)?,
        created_at: row.get(17)?,
        updated_at: row.get(18)?,
        file_exists,
        externally_modified,
    })
}

pub const STUDY_FILE_SELECT: &str = "
    SELECT id, study_date, review_due_date, file_name, extension,
           stored_path, original_path, storage_mode, file_size,
           sha256, initial_sha256, modified_at_ms, note, tags,
           review_status, review_count, last_reviewed_at, created_at, updated_at
    FROM study_files
";

pub fn row_to_daily_note(row: &Row<'_>) -> rusqlite::Result<DailyNote> {
    Ok(DailyNote {
        study_date: row.get(0)?,
        title: row.get(1)?,
        content: row.get(2)?,
        mood: row.get(3)?,
        updated_at: row.get(4)?,
    })
}

pub fn row_to_daily_task(row: &Row<'_>) -> rusqlite::Result<DailyTask> {
    Ok(DailyTask {
        id: row.get(0)?,
        task_date: row.get(1)?,
        title: row.get(2)?,
        completed: row.get::<_, i64>(3)? != 0,
        priority: row.get(4)?,
        category: row.get(5)?,
        linked_file_id: row.get(6)?,
        sort_order: row.get(7)?,
        created_at: row.get(8)?,
        completed_at: row.get(9)?,
    })
}

pub fn row_to_quick_link(row: &Row<'_>) -> rusqlite::Result<QuickLink> {
    Ok(QuickLink {
        id: row.get(0)?,
        name: row.get(1)?,
        url: row.get(2)?,
        category: row.get(3)?,
        icon: row.get(4)?,
        accent_color: row.get(5)?,
        description: row.get(6)?,
        pinned: row.get::<_, i64>(7)? != 0,
        sort_order: row.get(8)?,
        created_at: row.get(9)?,
    })
}

pub fn row_to_focus_session(row: &Row<'_>) -> rusqlite::Result<FocusSession> {
    Ok(FocusSession {
        id: row.get(0)?,
        session_date: row.get(1)?,
        mode: row.get(2)?,
        label: row.get(3)?,
        duration_seconds: row.get(4)?,
        completed_at: row.get(5)?,
    })
}
