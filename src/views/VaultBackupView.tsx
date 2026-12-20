import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Archive,
  ArrowUpRight,
  CheckCircle2,
  FolderOpen,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { useWorkbench } from "../context/WorkbenchContext";
import { api } from "../lib/backend";
import { cn, formatBytes } from "../lib/utils";
import type { BackupRecord, BackupVerification, IntegrityReport, VaultInfo } from "../types";

export const VaultBackupView: React.FC = () => {
  const { dataVersion, refreshAll, pushToast, openFileInSystem, revealFileInExplorer } = useWorkbench();

  const [vault, setVault] = useState<VaultInfo | null>(null);
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [integrity, setIntegrity] = useState<IntegrityReport | null>(null);
  const [verifications, setVerifications] = useState<Record<string, BackupVerification>>({});

  const [checkingHash, setCheckingHash] = useState(false);
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [backupNote, setBackupNote] = useState("");
  const [intervalDraft, setIntervalDraft] = useState("15");

  const loadData = async () => {
    try {
      const [info, bks] = await Promise.all([api.getVaultInfo(), api.listBackupRecords()]);
      setVault(info);
      setBackups(bks);
      setIntervalDraft(String(info.reviewIntervalDays));
    } catch (err) {
      pushToast({ type: "error", title: "加载本地仓库信息失败", description: String(err) });
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataVersion]);

  const handleStorageModeChange = async (mode: "vault" | "linked") => {
    try {
      await api.updateSetting("storage_mode", mode);
      refreshAll();
      pushToast({
        type: "success",
        title: mode === "vault" ? "已切换为本地仓库托管模式" : "已切换为原地引用模式",
      });
    } catch (err) {
      pushToast({ type: "error", title: "更新存储模式失败", description: String(err) });
    }
  };

  const handleSaveInterval = async () => {
    const val = Math.max(1, Math.min(365, Number(intervalDraft) || 15));
    try {
      await api.updateSetting("review_interval_days", String(val));
      refreshAll();
      pushToast({ type: "success", title: `默认复习间隔已设为 ${val} 天` });
    } catch (err) {
      pushToast({ type: "error", title: "保存复习间隔失败", description: String(err) });
    }
  };

  const handleIntegrityCheck = async (autoSync: boolean) => {
    setCheckingHash(true);
    try {
      const report = await api.runIntegrityCheck(autoSync);
      setIntegrity(report);
      if (autoSync && report.syncedCount > 0) refreshAll();
      pushToast({
        type: report.missingCount > 0 ? "warning" : "success",
        title: `SHA-256 校验完成（共 ${report.totalFiles} 份）`,
        description: `完好 ${report.intactCount} · 外部修改 ${report.modifiedCount} · 已同步 ${report.syncedCount} · 缺失 ${report.missingCount}`,
      });
    } catch (err) {
      pushToast({ type: "error", title: "哈希校验失败", description: String(err) });
    } finally {
      setCheckingHash(false);
    }
  };

  const handleCreateBackup = async (chooseFolder: boolean) => {
    setCreatingBackup(true);
    try {
      let targetDir: string | undefined;
      if (chooseFolder) {
        const picked = await api.pickLocalFolder("选择备份导出目录");
        if (!picked) {
          setCreatingBackup(false);
          return;
        }
        targetDir = picked;
      }
      const record = await api.createLocalBackup(targetDir, backupNote.trim());
      setBackupNote("");
      await loadData();
      pushToast({
        type: "success",
        title: "本地全量备份完成",
        description: `含 SQLite 热快照 + ${record.fileCount} 份文件（${formatBytes(record.archiveSize)}）`,
      });
    } catch (err) {
      pushToast({ type: "error", title: "创建备份失败", description: String(err) });
    } finally {
      setCreatingBackup(false);
    }
  };

  const handleVerifyBackup = async (backupPath: string) => {
    try {
      const res = await api.verifyLocalBackup(backupPath);
      setVerifications((prev) => ({ ...prev, [backupPath]: res }));
      pushToast({
        type: res.valid ? "success" : "error",
        title: res.valid ? "备份包校验通过" : "备份包校验异常",
        description: res.details[0],
      });
    } catch (err) {
      pushToast({ type: "error", title: "校验备份包失败", description: String(err) });
    }
  };

  return (
    <div className="h-full overflow-y-auto px-6 py-6 lg:px-8 lg:py-7">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Clean Editorial Header */}
        <header className="flex flex-col justify-between gap-4 border-b border-[var(--border-hairline)] pb-5 sm:flex-row sm:items-end">
          <div>
            <div className="font-mono text-[11px] tracking-wider text-[var(--text-muted)] uppercase">
              Local Vault · SQLite · SHA-256
            </div>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              本地仓库、哈希与备份
            </h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              文件以真实可读写格式存储于本地磁盘，点击文件名直接用系统默认程序打开并保存生效。
            </p>
          </div>

          <button
            type="button"
            onClick={() => api.openVaultFolder()}
            className="btn-hairline inline-flex h-8.5 shrink-0 items-center gap-1.5 rounded-md px-3 text-xs font-medium"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            打开本地仓库目录
          </button>
        </header>

        {/* Overview Metrics & Storage Settings */}
        <section className="studio-panel rounded-lg p-5">
          <div className="grid grid-cols-1 divide-y divide-[var(--border-hairline)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="pb-4 sm:pr-5 sm:pb-0">
              <div className="text-[11px] text-[var(--text-muted)]">已归档文件</div>
              <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)]">
                {vault?.totalFiles ?? 0} <span className="text-xs font-normal text-[var(--text-muted)]">份</span>
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                {formatBytes(vault?.totalFilesBytes ?? 0)}
              </div>
            </div>

            <div className="py-4 sm:px-5 sm:py-0">
              <div className="text-[11px] text-[var(--text-muted)]">SQLite 数据库</div>
              <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)]">
                {formatBytes(vault?.dbSizeBytes ?? 0)}
              </div>
              <div className="mt-0.5 truncate font-mono text-[10px] text-[var(--text-muted)]" title={vault?.dbPath}>
                {vault?.dbPath || "workbench.db"}
              </div>
            </div>

            <div className="pt-4 sm:pl-5 sm:pt-0">
              <div className="text-[11px] text-[var(--text-muted)]">默认间隔复习周期</div>
              <div className="mt-1 flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={intervalDraft}
                  onChange={(e) => setIntervalDraft(e.target.value)}
                  className="w-16 rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-1 font-mono text-sm font-semibold tabular-nums outline-none focus:border-[var(--border-strong)]"
                />
                <span className="text-xs text-[var(--text-secondary)]">天</span>
                <button
                  type="button"
                  onClick={handleSaveInterval}
                  className="btn-ink rounded px-2.5 py-1 text-xs font-medium"
                >
                  保存
                </button>
              </div>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 border-t border-[var(--border-hairline)] pt-4 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => handleStorageModeChange("vault")}
              className={cn(
                "rounded-md border p-3.5 text-left transition-colors",
                vault?.storageMode !== "linked"
                  ? "border-[var(--text-primary)] bg-[var(--bg-subtle)]/70"
                  : "border-[var(--border-hairline)] hover:border-[var(--border-strong)]"
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--text-primary)]">复制到本地仓库托管（推荐）</span>
                {vault?.storageMode !== "linked" && (
                  <span className="rounded bg-[var(--accent-ink)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent-ink-fg)]">
                    当前
                  </span>
                )}
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-muted)]">
                按日期存入仓库目录；打开即仓库内真实文件，Word 修改保存直接生效且支持一键完整打包备份。
              </p>
            </button>

            <button
              type="button"
              onClick={() => handleStorageModeChange("linked")}
              className={cn(
                "rounded-md border p-3.5 text-left transition-colors",
                vault?.storageMode === "linked"
                  ? "border-[var(--text-primary)] bg-[var(--bg-subtle)]/70"
                  : "border-[var(--border-hairline)] hover:border-[var(--border-strong)]"
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--text-primary)]">原地引用原始路径</span>
                {vault?.storageMode === "linked" && (
                  <span className="rounded bg-[var(--accent-ink)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent-ink-fg)]">
                    当前
                  </span>
                )}
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-muted)]">
                不复制文件，记录原磁盘路径并计算 SHA-256；点击直接打开原路径编辑保存。
              </p>
            </button>
          </div>
        </section>

        {/* SHA-256 Integrity Check */}
        <section className="studio-panel rounded-lg p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">SHA-256 哈希完整性校验</h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Rust 本地后端流式校验全部文件指纹，识别外部编辑修改或路径缺失。
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={checkingHash}
                onClick={() => handleIntegrityCheck(false)}
                className="btn-hairline inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium disabled:opacity-50"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {checkingHash ? "扫描中..." : "仅扫描校验"}
              </button>
              <button
                type="button"
                disabled={checkingHash}
                onClick={() => handleIntegrityCheck(true)}
                className="btn-ink inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium disabled:opacity-50"
              >
                <RefreshCw className={cn("h-3.5 w-3.5", checkingHash && "animate-spin")} />
                校验并同步新指纹
              </button>
            </div>
          </div>

          {integrity && (
            <div className="mt-4 space-y-3 border-t border-[var(--border-hairline)] pt-4">
              <div className="flex flex-wrap items-center gap-6 font-mono text-xs tabular-nums">
                <span className="text-emerald-700 dark:text-emerald-400">完好 {integrity.intactCount}</span>
                <span className="text-amber-700 dark:text-amber-400">外部修改 {integrity.modifiedCount}</span>
                <span className="text-[var(--text-secondary)]">已同步 {integrity.syncedCount}</span>
                <span className="text-rose-700 dark:text-rose-400">缺失 {integrity.missingCount}</span>
              </div>

              {integrity.items.length > 0 && (
                <div className="max-h-60 divide-y divide-[var(--border-hairline)] overflow-y-auto rounded-md border border-[var(--border-hairline)]">
                  {integrity.items.map((item) => (
                    <div
                      key={item.fileId}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-[var(--bg-subtle)]"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        {item.status === "missing" ? (
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                        ) : (
                          <CheckCircle2
                            className={cn(
                              "h-3.5 w-3.5 shrink-0",
                              item.status === "modified"
                                ? "text-amber-600"
                                : "text-emerald-600 dark:text-emerald-400"
                            )}
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => openFileInSystem(item.fileId, item.fileName)}
                          title={`直接打开实际文件：${item.storedPath}`}
                          className="inline-flex min-w-0 items-center gap-1 font-medium text-[var(--text-primary)] hover:underline underline-offset-4"
                        >
                          <span className="truncate">{item.fileName}</span>
                          <ArrowUpRight className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2.5 font-mono text-[11px] text-[var(--text-muted)]">
                        <span>{(item.currentSha256 || item.oldSha256).slice(0, 10)}</span>
                        <span>
                          {item.status === "intact"
                            ? "完好"
                            : item.status === "synced"
                            ? "已同步"
                            : item.status === "modified"
                            ? "已修改"
                            : "缺失"}
                        </span>
                        <button
                          type="button"
                          onClick={() => revealFileInExplorer(item.fileId)}
                          className="rounded p-1 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                        >
                          <FolderOpen className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Local Full Backup */}
        <section className="studio-panel rounded-lg p-5">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">本地全量热备份 (.zip)</h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            通过 SQLite 在线热备份 API 生成一致性数据库快照，连同所有本地文件与 SHA-256 清单打包导出。
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <input
              value={backupNote}
              onChange={(e) => setBackupNote(e.target.value)}
              placeholder="备份备注（选填）..."
              className="min-w-[200px] flex-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)] focus:bg-[var(--bg-surface)]"
            />
            <button
              type="button"
              disabled={creatingBackup}
              onClick={() => handleCreateBackup(false)}
              className="btn-ink inline-flex h-[34px] items-center gap-1.5 rounded-md px-3.5 text-xs font-medium disabled:opacity-50"
            >
              <Archive className="h-3.5 w-3.5" />
              {creatingBackup ? "打包中..." : "备份至默认目录"}
            </button>
            <button
              type="button"
              disabled={creatingBackup}
              onClick={() => handleCreateBackup(true)}
              className="btn-hairline inline-flex h-[34px] items-center gap-1.5 rounded-md px-3.5 text-xs font-medium disabled:opacity-50"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              导出至指定目录 / U盘
            </button>
          </div>

          <div className="mt-5 space-y-2 border-t border-[var(--border-hairline)] pt-4">
            <h3 className="text-xs font-medium text-[var(--text-muted)]">历史备份 ({backups.length})</h3>
            {backups.length === 0 ? (
              <div className="rounded-md border border-dashed border-[var(--border-hairline)] py-7 text-center text-xs text-[var(--text-muted)]">
                暂无备份记录
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)] rounded-md border border-[var(--border-hairline)]">
                {backups.map((bk) => {
                  const ver = verifications[bk.backupPath];
                  return (
                    <div
                      key={bk.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
                          <span className="font-medium text-[var(--text-primary)]">{bk.createdAt}</span>
                          <span className="text-[11px] text-[var(--text-muted)]">
                            {bk.fileCount} 份 · {formatBytes(bk.archiveSize)}
                          </span>
                          {bk.note && <span className="font-sans text-[var(--text-secondary)]">· {bk.note}</span>}
                        </div>
                        <div className="mt-0.5 truncate font-mono text-[10px] text-[var(--text-muted)]" title={bk.backupPath}>
                          {bk.backupPath}
                        </div>
                        {ver && (
                          <div
                            className={cn(
                              "mt-1 text-[11px]",
                              ver.valid ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"
                            )}
                          >
                            {ver.details[0]}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleVerifyBackup(bk.backupPath)}
                          className="btn-hairline h-7 rounded px-2.5 text-[11px]"
                        >
                          校验完整性
                        </button>
                        <button
                          type="button"
                          onClick={() => api.revealPathInExplorer(bk.backupPath)}
                          className="btn-hairline inline-flex h-7 items-center gap-1 rounded px-2.5 text-[11px]"
                        >
                          <FolderOpen className="h-3 w-3" />
                          定位
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
