import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  Copy,
  FolderOpen,
  Pencil,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { CalendarFilePreview, StudyFile } from "../types";
import { cn, formatBytes, getFileTypeStyle } from "../lib/utils";
import { useWorkbench } from "../context/WorkbenchContext";
import { api } from "../lib/backend";

/**
 * Fresh, soft-tinted clickable filename pill for calendar cells & compact lists.
 * Clicking ALWAYS opens the actual file on disk via Windows default app.
 */
export const InlineFilePill: React.FC<{
  file: Pick<CalendarFilePreview, "id" | "fileName" | "extension" | "storedPath">;
  compact?: boolean;
  className?: string;
}> = ({ file, compact = false, className }) => {
  const { openFileInSystem } = useWorkbench();
  const style = getFileTypeStyle(file.extension);

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        openFileInSystem(file.id, file.fileName);
      }}
      title={`点击用系统默认程序直接打开实际文件：${file.fileName}\n路径：${file.storedPath}\n（在 Word / WPS 中编辑保存直接生效）`}
      className={cn(
        "group inline-flex max-w-full items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 text-left transition-all duration-140",
        "hover:border-[var(--accent)]/45 hover:bg-[var(--accent-soft)]/50 hover:text-[var(--accent)] text-[var(--text-primary)]",
        compact ? "gap-1 px-1.5 py-0.5 text-[10.5px] leading-4" : "gap-1.5 px-2 py-1 text-xs",
        className
      )}
    >
      <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", style.dot)} />
      <span className="min-w-0 flex-1 truncate font-medium group-hover:underline underline-offset-2">
        {file.fileName}
      </span>
      <ArrowUpRight
        className={cn(
          "h-2.5 w-2.5 shrink-0 text-[var(--accent)] transition-opacity",
          compact ? "hidden group-hover:inline-block" : "opacity-0 group-hover:opacity-100"
        )}
      />
    </button>
  );
};

interface FileItemRowProps {
  file: StudyFile;
  showStudyDate?: boolean;
  showReviewDue?: boolean;
  allowEdit?: boolean;
  extraRight?: React.ReactNode;
  onUpdated?: () => void;
}

/**
 * Tactile, serene file item row.
 * Clicking the filename opens the real file on disk with Windows default application.
 */
export const FileItemRow: React.FC<FileItemRowProps> = ({
  file,
  showStudyDate = false,
  showReviewDue = true,
  allowEdit = true,
  extraRight,
  onUpdated,
}) => {
  const { openFileInSystem, revealFileInExplorer, pushToast, refreshAll } = useWorkbench();
  const style = getFileTypeStyle(file.extension);

  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  const [draftName, setDraftName] = useState(file.fileName);
  const [draftNote, setDraftNote] = useState(file.note);
  const [draftTags, setDraftTags] = useState(file.tags);
  const [draftStudyDate, setDraftStudyDate] = useState(file.studyDate);
  const [draftReviewDue, setDraftReviewDue] = useState(file.reviewDueDate);

  const startEdit = () => {
    setDraftName(file.fileName);
    setDraftNote(file.note);
    setDraftTags(file.tags);
    setDraftStudyDate(file.studyDate);
    setDraftReviewDue(file.reviewDueDate);
    setEditing(true);
    setConfirmDelete(false);
  };

  const handleSaveEdit = async () => {
    setBusy(true);
    try {
      let current = file;
      if (draftName.trim() && draftName.trim() !== current.fileName) {
        current = await api.renameStudyFile(current.id, draftName.trim());
      }
      const dateChanged = draftStudyDate !== current.studyDate;
      const customReviewChanged = draftReviewDue !== current.reviewDueDate;
      if (dateChanged) {
        current = await api.moveStudyFileDate(current.id, draftStudyDate, !customReviewChanged);
      }
      if (
        draftNote !== current.note ||
        draftTags !== current.tags ||
        (customReviewChanged && draftReviewDue !== current.reviewDueDate)
      ) {
        await api.updateStudyFile(current.id, {
          note: draftNote,
          tags: draftTags,
          reviewDueDate: draftReviewDue,
        });
      }
      setEditing(false);
      refreshAll();
      onUpdated?.();
      pushToast({
        type: "success",
        title: "已更新文件信息",
        description: dateChanged ? `已移至 ${draftStudyDate} 日历档案` : "文件名与备注均已同步",
      });
    } catch (err) {
      pushToast({ type: "error", title: "更新失败", description: String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (deleteDisk: boolean) => {
    setBusy(true);
    try {
      await api.deleteStudyFile(file.id, deleteDisk);
      setConfirmDelete(false);
      refreshAll();
      onUpdated?.();
      pushToast({
        type: "info",
        title: `已移除 ${file.fileName}`,
        description: deleteDisk && file.storageMode === "vault" ? "本地仓库副本已同步删除" : "仅移除索引记录",
      });
    } catch (err) {
      pushToast({ type: "error", title: "删除失败", description: String(err) });
    } finally {
      setBusy(false);
    }
  };

  const copyHash = () => {
    if (!file.sha256) return;
    navigator.clipboard.writeText(file.sha256).then(() => {
      pushToast({
        type: "info",
        title: "已复制 SHA-256 指纹",
        description: `${file.sha256.slice(0, 24)}...`,
      });
    });
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      className="group rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5 transition-all duration-150 hover:border-[var(--accent)]/35 hover:shadow-xs"
    >
      <div className="flex items-start gap-3">
        {/* Soft Watercolor File Type Pill */}
        <button
          type="button"
          onClick={() => openFileInSystem(file.id, file.fileName)}
          title="使用系统默认程序打开实际文件"
          className={cn(
            "mt-0.5 flex h-7 w-10 shrink-0 items-center justify-center rounded-md font-mono text-[10px] font-semibold tracking-wider transition-transform active:scale-95",
            style.bg,
            style.text
          )}
        >
          {style.label}
        </button>

        {/* Filename & Calm Metadata */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => openFileInSystem(file.id, file.fileName)}
              title={`点击直接用系统默认程序打开实际文件（修改并保存直接生效）\n实际路径：${file.storedPath}`}
              className="group/name inline-flex max-w-full items-center gap-1 text-left text-[13.5px] font-semibold text-[var(--text-primary)] transition-colors hover:text-[var(--accent)]"
            >
              <span className="truncate group-hover/name:underline underline-offset-4">{file.fileName}</span>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[var(--accent)] opacity-55 transition-all group-hover/name:translate-x-0.5 group-hover/name:-translate-y-0.5 group-hover/name:opacity-100" />
            </button>

            {file.externallyModified && (
              <span
                title="已在 Word / WPS 等外部软件中编辑保存，最新内容与哈希已同步"
                className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent)]"
              >
                <Sparkles className="h-2.5 w-2.5" />
                已编辑保存
              </span>
            )}

            {!file.fileExists && (
              <span
                title={`磁盘未找到文件：${file.storedPath}`}
                className="inline-flex items-center gap-1 rounded-md bg-[#fbeee9] px-1.5 py-0.5 text-[10px] font-medium text-[#b04b38] dark:bg-rose-500/15 dark:text-rose-300"
              >
                <AlertTriangle className="h-2.5 w-2.5" />
                缺失
              </span>
            )}
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[var(--text-muted)] tabular-nums">
            <span>{formatBytes(file.fileSize)}</span>
            {showStudyDate && <span>归档于 {file.studyDate}</span>}
            {showReviewDue && (
              <span
                className={cn(
                  file.reviewStatus === "completed"
                    ? "text-[var(--accent)]"
                    : "text-[var(--warm)]"
                )}
              >
                {file.reviewStatus === "completed"
                  ? `已复习 ${file.reviewCount} 次`
                  : `15天复习 ${file.reviewDueDate}`}
              </span>
            )}
            {file.sha256 && (
              <button
                type="button"
                onClick={copyHash}
                title={`复制完整 SHA-256: ${file.sha256}`}
                className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <span>#{file.sha256.slice(0, 8)}</span>
                <Copy className="h-2.5 w-2.5 opacity-60" />
              </button>
            )}
          </div>

          {(file.note || file.tags) && !editing && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {file.tags
                .split(/[,，]/)
                .map((t) => t.trim())
                .filter(Boolean)
                .map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]"
                  >
                    {tag}
                  </span>
                ))}
              {file.note && (
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{file.note}</p>
              )}
            </div>
          )}
        </div>

        {/* Serene Tactile Actions */}
        <div className="flex shrink-0 items-center gap-1">
          {extraRight}

          <button
            type="button"
            onClick={() => openFileInSystem(file.id, file.fileName)}
            title="用系统默认程序打开实际文件（编辑保存直接生效）"
            className="btn-sage-soft inline-flex h-7.5 items-center gap-1 rounded-md px-2.5 text-[11px] font-semibold"
          >
            <span>打开</span>
            <ArrowUpRight className="h-3 w-3" />
          </button>

          <button
            type="button"
            onClick={() => revealFileInExplorer(file.id)}
            title="在资源管理器中定位实际文件"
            className="flex h-7.5 w-7.5 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <FolderOpen className="h-3.5 w-3.5" />
          </button>

          {allowEdit && (
            <>
              <button
                type="button"
                onClick={startEdit}
                title="重命名、编辑备注或调整归档日期"
                className="flex h-7.5 w-7.5 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDelete((v) => !v);
                  setEditing(false);
                }}
                title="移除文件"
                className="flex h-7.5 w-7.5 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[#fbeee9] hover:text-[#b04b38] dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Inline Editor */}
      <AnimatePresence initial={false}>
        {editing && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18 }}
            className="overflow-hidden"
          >
            <div className="mt-3 space-y-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">文件名（同步重命名磁盘文件）</label>
                  <input
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">标签（逗号分隔）</label>
                  <input
                    value={draftTags}
                    onChange={(e) => setDraftTags(e.target.value)}
                    placeholder="如：高数, 错题"
                    className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">归档日期</label>
                  <input
                    type="date"
                    value={draftStudyDate}
                    onChange={(e) => setDraftStudyDate(e.target.value)}
                    className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">计划复习日期（默认 +15 天）</label>
                  <input
                    type="date"
                    value={draftReviewDue}
                    onChange={(e) => setDraftReviewDue(e.target.value)}
                    className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">学习 / 复习备注</label>
                <textarea
                  rows={2}
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  placeholder="写下本资料的重点、疑问或复习心得..."
                  className="w-full resize-none rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="max-w-[58%] truncate font-mono text-[10px] text-[var(--text-muted)]" title={file.storedPath}>
                  {file.storedPath}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                  >
                    <X className="h-3 w-3" />
                    取消
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSaveEdit}
                    className="btn-sage inline-flex items-center gap-1 rounded-md px-3 py-1 text-xs font-medium disabled:opacity-50"
                  >
                    <Check className="h-3 w-3" />
                    保存修改
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Inline Delete Confirm */}
      <AnimatePresence initial={false}>
        {confirmDelete && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.14 }}
            className="overflow-hidden"
          >
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#e7c4b8] bg-[#fdf5f2] px-3 py-2 text-xs dark:border-rose-500/25 dark:bg-rose-950/25">
              <span className="text-[#8f3f2d] dark:text-rose-200">确定移除「{file.fileName}」？</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="rounded-md px-2 py-1 text-[var(--text-secondary)] hover:bg-white/70 dark:hover:bg-white/10"
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDelete(false)}
                  className="btn-hairline rounded-md px-2.5 py-1 font-medium"
                >
                  仅删记录
                </button>
                {file.storageMode === "vault" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDelete(true)}
                    className="rounded-md bg-[#b8523e] px-2.5 py-1 font-medium text-white hover:bg-[#a34532]"
                  >
                    同时删除本地文件
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
