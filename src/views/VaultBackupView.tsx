import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Archive,
  ArrowUpRight,
  CheckCircle2,
  Database,
  FolderOpen,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  Sparkles,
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
        title: "本地全量备份打包成功",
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
        title: res.valid ? "备份包 SHA-256 校验通过" : "备份包校验存在异常",
        description: res.details[0],
      });
    } catch (err) {
      pushToast({ type: "error", title: "校验备份包失败", description: String(err) });
    }
  };

  return (
    <div className="h-full overflow-y-auto px-6 py-6 lg:px-8 lg:py-7">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Fresh Botanical Header */}
        <header className="studio-panel rounded-xl bg-gradient-to-r from-[#eef7f2] via-[#fbfdfb] to-[#f2f6fa] p-6 dark:from-[#17221d] dark:via-[#1a221f] dark:to-[#182026]">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-3 py-1 text-xs font-medium text-[var(--accent)]">
                <ShieldCheck className="h-3.5 w-3.5" />
                Rust 本地后端 · SQLite + SHA-256 + 全量热备份
              </div>
              <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                本地安心仓库与备份
              </h1>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                所有资料以真实可读写文件保存在本地磁盘，点击文件名直开原文件编辑保存生效，数据永远掌握在你手中。
              </p>
            </div>

            <button
              type="button"
              onClick={() => api.openVaultFolder()}
              className="btn-sage inline-flex h-8.5 shrink-0 items-center gap-1.5 rounded-lg px-3.5 text-xs font-medium"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              打开本地仓库目录
            </button>
          </div>
        </header>

        {/* Overview Metrics & Storage Settings */}
        <section className="studio-panel rounded-xl p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg bg-[var(--accent-soft)]/55 p-4">
              <div className="flex items-center gap-1.5 text-xs text-[var(--accent)]">
                <HardDrive className="h-3.5 w-3.5" />
                已归档文件
              </div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                {vault?.totalFiles ?? 0} <span className="font-sans text-xs font-normal text-[var(--text-muted)]">份</span>
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                占用 {formatBytes(vault?.totalFilesBytes ?? 0)}
              </div>
            </div>

            <div className="rounded-lg bg-[var(--sky-soft)]/60 p-4">
              <div className="flex items-center gap-1.5 text-xs text-[var(--sky)]">
                <Database className="h-3.5 w-3.5" />
                SQLite 数据库
              </div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                {formatBytes(vault?.dbSizeBytes ?? 0)}
              </div>
              <div className="mt-0.5 truncate font-mono text-[10px] text-[var(--text-muted)]" title={vault?.dbPath}>
                {vault?.dbPath || "workbench.db"}
              </div>
            </div>

            <div className="rounded-lg bg-[var(--warm-soft)]/60 p-4">
              <div className="flex items-center gap-1.5 text-xs text-[var(--warm)]">
                <Sparkles className="h-3.5 w-3.5" />
                默认间隔复习周期
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={intervalDraft}
                  onChange={(e) => setIntervalDraft(e.target.value)}
                  className="w-16 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-sm font-semibold tabular-nums outline-none focus:border-[var(--accent)]"
                />
                <span className="text-xs text-[var(--text-secondary)]">天</span>
                <button type="button" onClick={handleSaveInterval} className="btn-sage rounded-md px-2.5 py-1 text-xs font-medium">
                  应用
                </button>
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => handleStorageModeChange("vault")}
              className={cn(
                "rounded-lg border p-3.5 text-left transition-all",
                vault?.storageMode !== "linked"
                  ? "border-[var(--accent)] bg-[var(--accent-soft)]/45"
                  : "border-[var(--border-hairline)] hover:border-[var(--border-strong)]"
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--text-primary)]">复制到本地仓库托管（推荐）</span>
                {vault?.storageMode !== "linked" && (
                  <span className="rounded-md bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-fg)]">
                    当前
                  </span>
                )}
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                按日期存入本地仓库目录；点击打开的仍是仓库内真实文件，Word 修改保存直接生效且支持一键打包备份。
              </p>
            </button>

            <button
              type="button"
              onClick={() => handleStorageModeChange("linked")}
              className={cn(
                "rounded-lg border p-3.5 text-left transition-all",
                vault?.storageMode === "linked"
                  ? "border-[var(--accent)] bg-[var(--accent-soft)]/45"
                  : "border-[var(--border-hairline)] hover:border-[var(--border-strong)]"
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--text-primary)]">原地引用原始路径</span>
                {vault?.storageMode === "linked" && (
                  <span className="rounded-md bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-fg)]">
                    当前
                  </span>
                )}
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                不复制文件，直接记录原磁盘路径并计算 SHA-256；点击直接打开原路径编辑保存。
              </p>
            </button>
          </div>
        </section>

        {/* SHA-256 Integrity Check */}
        <section className="studio-panel rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">SHA-256 哈希完整性校验</h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Rust 本地后端流式校验全部文件指纹，精准识别外部编辑修改或路径缺失。
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={checkingHash}
                onClick={() => handleIntegrityCheck(false)}
                className="btn-hairline inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium disabled:opacity-50"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent)]" />
                {checkingHash ? "扫描中..." : "仅扫描校验"}
              </button>
              <button
                type="button"
                disabled={checkingHash}
                onClick={() => handleIntegrityCheck(true)}
                className="btn-sage inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium disabled:opacity-50"
              >
                <RefreshCw className={cn("h-3.5 w-3.5", checkingHash && "animate-spin")} />
                校验并同步新指纹
              </button>
            </div>
          </div>

          {integrity && (
            <div className="mt-4 space-y-3 border-t border-[var(--border-hairline)] pt-4">
              <div className="flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums">
                <span className="rounded-md bg-[var(--accent-soft)] px-2.5 py-1 font-medium text-[var(--accent)]">
                  完好 {integrity.intactCount}
                </span>
                <span className="rounded-md bg-[var(--warm-soft)] px-2.5 py-1 font-medium text-[var(--warm)]">
                  外部修改 {integrity.modifiedCount}
                </span>
                <span className="rounded-md bg-[var(--sky-soft)] px-2.5 py-1 font-medium text-[var(--sky)]">
                  已同步 {integrity.syncedCount}
                </span>
                <span className="rounded-md bg-[#fbeee9] px-2.5 py-1 font-medium text-[#a6523e] dark:bg-rose-500/15 dark:text-rose-300">
                  缺失 {integrity.missingCount}
                </span>
              </div>

              {integrity.items.length > 0 && (
                <div className="max-h-60 divide-y divide-[var(--border-hairline)] overflow-y-auto rounded-lg border border-[var(--border-hairline)]">
                  {integrity.items.map((item) => (
                    <div
                      key={item.fileId}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-[var(--bg-subtle)]"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        {item.status === "missing" ? (
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#b04b38]" />
                        ) : (
                          <CheckCircle2
                            className={cn(
                              "h-3.5 w-3.5 shrink-0",
                              item.status === "modified" ? "text-[var(--warm)]" : "text-[var(--accent)]"
                            )}
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => openFileInSystem(item.fileId, item.fileName)}
                          title={`直接打开实际文件：${item.storedPath}`}
                          className="inline-flex min-w-0 items-center gap-1 font-medium text-[var(--text-primary)] hover:text-[var(--accent)] hover:underline underline-offset-4"
                        >
                          <span className="truncate">{item.fileName}</span>
                          <ArrowUpRight className="h-3 w-3 shrink-0 text-[var(--accent)]" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2.5 font-mono text-[11px] text-[var(--text-muted)]">
                        <span>#{(item.currentSha256 || item.oldSha256).slice(0, 10)}</span>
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
        <section className="studio-panel rounded-xl p-5">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">本地全量热备份 (.zip)</h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            基于 SQLite 热备份 API 生成一致性数据库快照，连同所有本地资料与 SHA-256 校验清单打包保存。
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <input
              value={backupNote}
              onChange={(e) => setBackupNote(e.target.value)}
              placeholder="备份备注（选填，如：阶段复习完结归档）..."
              className="min-w-[200px] flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-surface)]"
            />
            <button
              type="button"
              disabled={creatingBackup}
              onClick={() => handleCreateBackup(false)}
              className="btn-sage inline-flex h-[34px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-medium disabled:opacity-50"
            >
              <Archive className="h-3.5 w-3.5" />
              {creatingBackup ? "正在打包..." : "一键备份至默认目录"}
            </button>
            <button
              type="button"
              disabled={creatingBackup}
              onClick={() => handleCreateBackup(true)}
              className="btn-hairline inline-flex h-[34px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-medium disabled:opacity-50"
            >
              <FolderOpen className="h-3.5 w-3.5 text-[var(--accent)]" />
              导出至指定目录 / U盘
            </button>
          </div>

          <div className="mt-5 space-y-2 border-t border-[var(--border-hairline)] pt-4">
            <h3 className="text-xs font-medium text-[var(--text-muted)]">备份历史 ({backups.length})</h3>
            {backups.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 py-7 text-center text-xs text-[var(--text-muted)]">
                暂无备份记录，建议定期一键打包留存安心副本
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)] rounded-lg border border-[var(--border-hairline)]">
                {backups.map((bk) => {
                  const ver = verifications[bk.backupPath];
                  return (
                    <div
                      key={bk.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
                          <span className="font-semibold text-[var(--text-primary)]">{bk.createdAt}</span>
                          <span className="rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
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
                              "mt-1 text-[11px] font-medium",
                              ver.valid ? "text-[var(--accent)]" : "text-[#b04b38]"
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
                          className="btn-sage-soft h-7 rounded-md px-2.5 text-[11px] font-semibold"
                        >
                          校验完整性
                        </button>
                        <button
                          type="button"
                          onClick={() => api.revealPathInExplorer(bk.backupPath)}
                          className="btn-hairline inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[11px]"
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
