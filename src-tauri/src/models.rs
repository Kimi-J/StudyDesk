use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StudyFile {
    pub id: String,
    pub study_date: String,
    pub review_due_date: String,
    pub file_name: String,
    pub extension: String,
    pub stored_path: String,
    pub original_path: String,
    pub storage_mode: String,
    pub file_size: i64,
    pub sha256: String,
    pub initial_sha256: String,
    pub modified_at_ms: i64,
    pub note: String,
    pub tags: String,
    pub review_status: String,
    pub review_count: i64,
    pub last_reviewed_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub file_exists: bool,
    pub externally_modified: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CalendarFilePreview {
    pub id: String,
    pub file_name: String,
    pub extension: String,
    pub stored_path: String,
    pub review_status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DailyNote {
    pub study_date: String,
    pub title: String,
    pub content: String,
    pub mood: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DailyTask {
    pub id: String,
    pub task_date: String,
    pub title: String,
    pub completed: bool,
    pub priority: String,
    pub category: String,
    pub linked_file_id: Option<String>,
    pub sort_order: i64,
    pub created_at: String,
    pub completed_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CalendarDaySummary {
    pub date: String,
    pub file_count: i64,
    pub files_preview: Vec<CalendarFilePreview>,
    pub task_total: i64,
    pub task_completed: i64,
    pub has_note: bool,
    pub note_excerpt: String,
    pub focus_minutes: i64,
    pub review_due_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DayDetail {
    pub date: String,
    pub note: Option<DailyNote>,
    pub files: Vec<StudyFile>,
    pub tasks: Vec<DailyTask>,
    pub focus_minutes: i64,
    pub review_due_files: Vec<StudyFile>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReviewDashboard {
    pub today: String,
    pub due_today: Vec<StudyFile>,
    pub overdue: Vec<StudyFile>,
    pub upcoming: Vec<StudyFile>,
    pub completed: Vec<StudyFile>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QuickLink {
    pub id: String,
    pub name: String,
    pub url: String,
    pub category: String,
    pub icon: String,
    pub accent_color: String,
    pub description: String,
    pub pinned: bool,
    pub sort_order: i64,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QuickLinkInput {
    pub id: Option<String>,
    pub name: String,
    pub url: String,
    pub category: String,
    pub icon: String,
    pub accent_color: String,
    pub description: String,
    pub pinned: bool,
    pub sort_order: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FocusSession {
    pub id: String,
    pub session_date: String,
    pub mode: String,
    pub label: String,
    pub duration_seconds: i64,
    pub completed_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupRecord {
    pub id: String,
    pub backup_path: String,
    pub file_count: i64,
    pub total_bytes: i64,
    pub archive_size: i64,
    pub manifest_sha256: String,
    pub created_at: String,
    pub note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupVerification {
    pub backup_path: String,
    pub valid: bool,
    pub verified_files: i64,
    pub failed_files: i64,
    pub db_valid: bool,
    pub details: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IntegrityItem {
    pub file_id: String,
    pub file_name: String,
    pub study_date: String,
    pub stored_path: String,
    pub status: String, // "intact" | "modified" | "missing" | "synced"
    pub old_sha256: String,
    pub current_sha256: Option<String>,
    pub old_size: i64,
    pub current_size: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IntegrityReport {
    pub checked_at: String,
    pub total_files: i64,
    pub intact_count: i64,
    pub modified_count: i64,
    pub missing_count: i64,
    pub synced_count: i64,
    pub items: Vec<IntegrityItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultInfo {
    pub vault_dir: String,
    pub db_path: String,
    pub files_dir: String,
    pub backups_dir: String,
    pub storage_mode: String,
    pub review_interval_days: i64,
    pub total_files: i64,
    pub total_files_bytes: i64,
    pub db_size_bytes: i64,
    pub daily_motto: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DashboardOverview {
    pub today: String,
    pub today_tasks: Vec<DailyTask>,
    pub today_files: Vec<StudyFile>,
    pub due_review_files: Vec<StudyFile>,
    pub overdue_count: i64,
    pub due_today_count: i64,
    pub today_focus_minutes: i64,
    pub streak_days: i64,
    pub total_files: i64,
    pub quick_links: Vec<QuickLink>,
    pub daily_motto: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncResult {
    pub checked: i64,
    pub updated: i64,
    pub missing: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchResult {
    pub files: Vec<StudyFile>,
    pub notes: Vec<DailyNote>,
    pub tasks: Vec<DailyTask>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AddFilesResult {
    pub added: Vec<StudyFile>,
    pub duplicates_detected: Vec<String>,
    pub errors: Vec<String>,
}
