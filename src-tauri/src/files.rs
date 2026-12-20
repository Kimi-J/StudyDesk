use crate::db::{now_iso, AppState};
use crate::models::{BackupRecord, BackupVerification};
use chrono::Local;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fs::{self, File};
use std::io::{self, BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;
use uuid::Uuid;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

/// Normalize Windows paths by removing `\\?\` extended-length prefixes so Explorer and
/// external Windows applications (Word, WPS, Acrobat, etc.) always open cleanly.
pub fn clean_windows_path(path: &Path) -> String {
    let raw = path.to_string_lossy().to_string();
    if let Some(stripped) = raw.strip_prefix(r"\\?\UNC\") {
        format!(r"\\{}", stripped)
    } else if let Some(stripped) = raw.strip_prefix(r"\\?\") {
        stripped.to_string()
    } else {
        raw
    }
}

pub fn compute_sha256(path: &Path) -> Result<String, String> {
    let file = File::open(path).map_err(|e| format!("读取文件计算哈希失败 ({}): {}", path.display(), e))?;
    let mut reader = BufReader::with_capacity(64 * 1024, file);
    let mut hasher = Sha256::new();
    let mut buffer = [0u8; 64 * 1024];

    loop {
        let n = reader
            .read(&mut buffer)
            .map_err(|e| format!("读取文件内容失败: {}", e))?;
        if n == 0 {
            break;
        }
        hasher.update(&buffer[..n]);
    }

    let digest = hasher.finalize();
    Ok(hex_encode(&digest))
}

pub fn compute_sha256_bytes(bytes: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(bytes);
    hex_encode(&hasher.finalize())
}

fn hex_encode(bytes: &[u8]) -> String {
    let mut s = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        use std::fmt::Write as _;
        let _ = write!(&mut s, "{:02x}", b);
    }
    s
}

pub fn file_meta(path: &Path) -> Result<(i64, i64), String> {
    let meta = fs::metadata(path).map_err(|e| format!("无法读取文件属性 ({}): {}", path.display(), e))?;
    let size = meta.len() as i64;
    let mtime_ms = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0);
    Ok((size, mtime_ms))
}

pub fn extract_extension(path: &Path) -> String {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|s| s.trim().to_lowercase())
        .unwrap_or_default()
}

pub fn sanitize_filename(name: &str) -> String {
    let invalid = ['<', '>', ':', '"', '/', '\\', '|', '?', '*'];
    let cleaned: String = name
        .trim()
        .chars()
        .map(|c| if invalid.contains(&c) || c.is_control() { '_' } else { c })
        .collect();
    if cleaned.is_empty() {
        "未命名文件".to_string()
    } else {
        cleaned
    }
}

/// Build destination directory `vault/files/YYYY/MM/YYYY-MM-DD/`
pub fn date_folder(files_dir: &Path, study_date: &str) -> PathBuf {
    let parts: Vec<&str> = study_date.split('-').collect();
    if parts.len() == 3 {
        files_dir.join(parts[0]).join(parts[1]).join(study_date)
    } else {
        files_dir.join(study_date)
    }
}

/// Return a collision-free path keeping the original human-readable filename and extension.
pub fn unique_target_path(dir: &Path, desired_name: &str) -> PathBuf {
    let safe_name = sanitize_filename(desired_name);
    let candidate = dir.join(&safe_name);
    if !candidate.exists() {
        return candidate;
    }

    let p = Path::new(&safe_name);
    let stem = p
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("file");
    let ext = p.extension().and_then(|e| e.to_str());

    for idx in 2..10_000 {
        let next_name = match ext {
            Some(e) if !e.is_empty() => format!("{} ({}).{}", stem, idx, e),
            _ => format!("{} ({})", stem, idx),
        };
        let next_path = dir.join(&next_name);
        if !next_path.exists() {
            return next_path;
        }
    }

    let fallback = match ext {
        Some(e) if !e.is_empty() => format!("{}_{}.{}", stem, &Uuid::new_v4().to_string()[..8], e),
        _ => format!("{}_{}", stem, &Uuid::new_v4().to_string()[..8]),
    };
    dir.join(fallback)
}

/// Ensure file is writable so external editors (Word, WPS, Excel, etc.) can modify & save directly.
pub fn ensure_writable(path: &Path) {
    if let Ok(meta) = fs::metadata(path) {
        let mut perms = meta.permissions();
        if perms.readonly() {
            perms.set_readonly(false);
            let _ = fs::set_permissions(path, perms);
        }
    }
}

/// Open the actual file path directly with the OS default application.
pub fn open_actual_file(path_str: &str) -> Result<(), String> {
    let path = Path::new(path_str);
    if !path.exists() {
        return Err(format!("文件不存在或已被移动：{}", path_str));
    }
    ensure_writable(path);
    let clean = clean_windows_path(path);
    opener::open(&clean).map_err(|e| format!("无法调用系统默认程序打开文件 ({}): {}", clean, e))
}

/// Reveal file or folder in Windows File Explorer.
pub fn reveal_in_explorer(path_str: &str) -> Result<(), String> {
    let path = Path::new(path_str);
    let clean = clean_windows_path(path);

    #[cfg(target_os = "windows")]
    {
        if path.is_dir() {
            std::process::Command::new("explorer")
                .arg(&clean)
                .spawn()
                .map_err(|e| format!("无法打开资源管理器: {}", e))?;
        } else if path.exists() {
            std::process::Command::new("explorer")
                .arg(format!("/select,{}", clean))
                .spawn()
                .map_err(|e| format!("无法在资源管理器中定位文件: {}", e))?;
        } else if let Some(parent) = path.parent() {
            if parent.exists() {
                std::process::Command::new("explorer")
                    .arg(clean_windows_path(parent))
                    .spawn()
                    .map_err(|e| format!("无法打开所在文件夹: {}", e))?;
            } else {
                return Err(format!("路径不存在：{}", clean));
            }
        } else {
            return Err(format!("路径不存在：{}", clean));
        }
        Ok(())
    }

    #[cfg(not(target_os = "windows"))]
    {
        let target = if path.is_dir() {
            path.to_path_buf()
        } else {
            path.parent().unwrap_or(path).to_path_buf()
        };
        opener::open(target).map_err(|e| format!("无法打开文件管理器: {}", e))
    }
}

pub fn open_web_url(url: &str) -> Result<(), String> {
    let trimmed = url.trim();
    if trimmed.is_empty() {
        return Err("网址不能为空".to_string());
    }
    let normalized = if trimmed.starts_with("http://") || trimmed.starts_with("https://") {
        trimmed.to_string()
    } else {
        format!("https://{}", trimmed)
    };
    opener::open(&normalized).map_err(|e| format!("无法打开浏览器链接 ({}): {}", normalized, e))
}

/// Move a file cleanly across same or different drives.
pub fn move_file_on_disk(src: &Path, dst: &Path) -> Result<(), String> {
    if let Some(parent) = dst.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("创建目标目录失败: {}", e))?;
    }
    match fs::rename(src, dst) {
        Ok(_) => Ok(()),
        Err(rename_err) => {
            // Try copy + remove (handles cross-volume moves), and give helpful lock message if locked.
            if fs::copy(src, dst).is_ok() {
                ensure_writable(dst);
                if let Err(rm_err) = fs::remove_file(src) {
                    let _ = fs::remove_file(dst);
                    return Err(format!(
                        "文件可能正被其他程序（如 Word / WPS）打开占用，请先保存关闭后再试：{}",
                        rm_err
                    ));
                }
                Ok(())
            } else {
                Err(format!(
                    "移动或重命名文件失败（请确认文件未被 Word 等程序占用）：{}",
                    rename_err
                ))
            }
        }
    }
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct BackupManifestFile {
    id: String,
    study_date: String,
    file_name: String,
    archive_entry: String,
    stored_path: String,
    file_size: i64,
    sha256: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct BackupManifest {
    app: String,
    version: String,
    created_at: String,
    db_entry: String,
    db_sha256: String,
    file_count: usize,
    total_bytes: i64,
    note: String,
    files: Vec<BackupManifestFile>,
}

/// Create a consistent SQLite snapshot + full local vault files ZIP backup with SHA-256 manifest.
pub fn create_vault_backup(
    state: &AppState,
    conn: &Connection,
    target_dir: Option<String>,
    note: String,
) -> Result<BackupRecord, String> {
    let out_dir = match target_dir {
        Some(d) if !d.trim().is_empty() => PathBuf::from(d.trim()),
        _ => state.backups_dir(),
    };
    fs::create_dir_all(&out_dir).map_err(|e| format!("无法创建备份目录: {}", e))?;

    let stamp = Local::now().format("%Y%m%d_%H%M%S").to_string();
    let zip_name = format!("StudyWorkbench_Backup_{}.zip", stamp);
    let zip_path = out_dir.join(&zip_name);

    // 1. Create a consistent hot snapshot of the SQLite database using rusqlite Backup API.
    let tmp_db_path = state.backups_dir().join(format!(".tmp_snapshot_{}.db", stamp));
    {
        let mut dst_conn = Connection::open(&tmp_db_path)
            .map_err(|e| format!("无法创建数据库临时快照: {}", e))?;
        let backup = rusqlite::backup::Backup::new(conn, &mut dst_conn)
            .map_err(|e| format!("初始化 SQLite 热备份失败: {}", e))?;
        backup
            .run_to_completion(100, std::time::Duration::from_millis(10), None)
            .map_err(|e| format!("执行 SQLite 热备份失败: {}", e))?;
    }

    let db_sha256 = compute_sha256(&tmp_db_path)?;

    // 2. Gather all tracked files on disk.
    let mut stmt = conn
        .prepare(
            "SELECT id, study_date, file_name, stored_path, file_size, sha256
             FROM study_files ORDER BY study_date ASC, created_at ASC",
        )
        .map_err(|e| format!("查询文件列表失败: {}", e))?;

    let rows: Vec<(String, String, String, String, i64, String)> = stmt
        .query_map([], |r| {
            Ok((
                r.get(0)?,
                r.get(1)?,
                r.get(2)?,
                r.get(3)?,
                r.get(4)?,
                r.get(5)?,
            ))
        })
        .map_err(|e| format!("读取文件记录失败: {}", e))?
        .filter_map(|r| r.ok())
        .collect();

    // 3. Stream everything into the ZIP archive.
    let zip_file = File::create(&zip_path).map_err(|e| format!("无法创建备份压缩包: {}", e))?;
    let mut zip = ZipWriter::new(zip_file);
    let options = SimpleFileOptions::default()
        .compression_method(CompressionMethod::Deflated)
        .unix_permissions(0o644);

    // Add SQLite database snapshot
    zip.start_file("workbench.db", options)
        .map_err(|e| format!("写入数据库到备份包失败: {}", e))?;
    {
        let mut f = File::open(&tmp_db_path).map_err(|e| format!("读取数据库快照失败: {}", e))?;
        io::copy(&mut f, &mut zip).map_err(|e| format!("压缩数据库快照失败: {}", e))?;
    }

    let mut manifest_files: Vec<BackupManifestFile> = Vec::new();
    let mut total_bytes: i64 = 0;

    for (id, study_date, file_name, stored_path, _recorded_size, _recorded_sha) in rows {
        let p = Path::new(&stored_path);
        if !p.exists() || !p.is_file() {
            continue;
        }
        // Compute fresh SHA-256 and size right at backup time so Word edits are accurately hashed!
        let fresh_sha = compute_sha256(p)?;
        let (fresh_size, fresh_mtime) = file_meta(p)?;
        total_bytes += fresh_size;

        // Sync fresh metadata back into DB if changed externally.
        let _ = conn.execute(
            "UPDATE study_files SET sha256 = ?1, file_size = ?2, modified_at_ms = ?3 WHERE id = ?4",
            params![fresh_sha, fresh_size, fresh_mtime, id],
        );

        let safe_entry = format!(
            "files/{}/{}_{}",
            study_date,
            &id[..8.min(id.len())],
            sanitize_filename(&file_name)
        );

        zip.start_file(&safe_entry, options)
            .map_err(|e| format!("写入文件到备份包失败 ({}): {}", file_name, e))?;
        let mut f = File::open(p).map_err(|e| format!("读取文件失败 ({}): {}", file_name, e))?;
        io::copy(&mut f, &mut zip).map_err(|e| format!("压缩文件失败 ({}): {}", file_name, e))?;

        manifest_files.push(BackupManifestFile {
            id,
            study_date,
            file_name,
            archive_entry: safe_entry,
            stored_path,
            file_size: fresh_size,
            sha256: fresh_sha,
        });
    }

    let created_at = now_iso();
    let manifest = BackupManifest {
        app: "StudyWorkbench".to_string(),
        version: "1.0.0".to_string(),
        created_at: created_at.clone(),
        db_entry: "workbench.db".to_string(),
        db_sha256,
        file_count: manifest_files.len(),
        total_bytes,
        note: note.clone(),
        files: manifest_files,
    };

    let manifest_bytes = serde_json::to_vec_pretty(&manifest)
        .map_err(|e| format!("序列化备份清单失败: {}", e))?;
    let manifest_sha256 = compute_sha256_bytes(&manifest_bytes);

    zip.start_file("manifest.json", options)
        .map_err(|e| format!("写入备份清单失败: {}", e))?;
    zip.write_all(&manifest_bytes)
        .map_err(|e| format!("保存备份清单失败: {}", e))?;

    zip.finish().map_err(|e| format!("完成备份包写入失败: {}", e))?;

    // Clean up temporary snapshot db
    let _ = fs::remove_file(&tmp_db_path);

    let archive_size = fs::metadata(&zip_path).map(|m| m.len() as i64).unwrap_or(0);
    let clean_zip_path = clean_windows_path(&zip_path);
    let record_id = Uuid::new_v4().to_string();

    conn.execute(
        "INSERT INTO backup_records (id, backup_path, file_count, total_bytes, archive_size, manifest_sha256, created_at, note)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        params![
            record_id,
            clean_zip_path,
            manifest.file_count as i64,
            total_bytes,
            archive_size,
            manifest_sha256,
            created_at,
            note
        ],
    )
    .map_err(|e| format!("记录备份历史失败: {}", e))?;

    Ok(BackupRecord {
        id: record_id,
        backup_path: clean_zip_path,
        file_count: manifest.file_count as i64,
        total_bytes,
        archive_size,
        manifest_sha256,
        created_at,
        note,
    })
}

/// Verify every file inside a backup archive against its recorded SHA-256 manifest.
pub fn verify_vault_backup(backup_path: &str) -> Result<BackupVerification, String> {
    let file = File::open(backup_path).map_err(|e| format!("无法打开备份文件: {}", e))?;
    let mut archive = ZipArchive::new(file).map_err(|e| format!("无效的 ZIP 备份包: {}", e))?;

    let manifest: BackupManifest = {
        let mut mf = archive
            .by_name("manifest.json")
            .map_err(|_| "备份包中缺少 manifest.json 清单".to_string())?;
        let mut s = String::new();
        mf.read_to_string(&mut s)
            .map_err(|e| format!("读取备份清单失败: {}", e))?;
        serde_json::from_str(&s).map_err(|e| format!("解析备份清单失败: {}", e))?
    };

    let mut details: Vec<String> = Vec::new();
    let db_valid = match archive.by_name(&manifest.db_entry) {
        Ok(mut entry) => {
            let mut hasher = Sha256::new();
            let mut buf = [0u8; 64 * 1024];
            loop {
                let n = entry.read(&mut buf).map_err(|e| format!("读取数据库条目失败: {}", e))?;
                if n == 0 {
                    break;
                }
                hasher.update(&buf[..n]);
            }
            let actual = hex_encode(&hasher.finalize());
            if actual == manifest.db_sha256 {
                true
            } else {
                details.push("数据库快照 SHA-256 校验不一致".to_string());
                false
            }
        }
        Err(_) => {
            details.push("备份包缺少数据库文件 workbench.db".to_string());
            false
        }
    };

    let mut verified_files = 0i64;
    let mut failed_files = 0i64;

    for item in &manifest.files {
        match archive.by_name(&item.archive_entry) {
            Ok(mut entry) => {
                let mut hasher = Sha256::new();
                let mut buf = [0u8; 64 * 1024];
                loop {
                    let n = entry
                        .read(&mut buf)
                        .map_err(|e| format!("读取备份条目失败 ({}): {}", item.file_name, e))?;
                    if n == 0 {
                        break;
                    }
                    hasher.update(&buf[..n]);
                }
                let actual = hex_encode(&hasher.finalize());
                if actual == item.sha256 {
                    verified_files += 1;
                } else {
                    failed_files += 1;
                    details.push(format!("文件哈希不匹配：{}", item.file_name));
                }
            }
            Err(_) => {
                failed_files += 1;
                details.push(format!("备份包中缺失文件：{}", item.file_name));
            }
        }
    }

    let valid = db_valid && failed_files == 0;
    if valid {
        details.push(format!(
            "全部 {} 个文件及 SQLite 数据库快照 SHA-256 校验通过",
            verified_files
        ));
    }

    Ok(BackupVerification {
        backup_path: backup_path.to_string(),
        valid,
        verified_files,
        failed_files,
        db_valid,
        details,
    })
}
