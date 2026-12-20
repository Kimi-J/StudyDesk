import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, Upload, X } from "lucide-react";
import { useWorkbench } from "../context/WorkbenchContext";
import { addDaysISO } from "../lib/utils";

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useWorkbench();

  return (
    <div className="pointer-events-none fixed right-5 bottom-5 z-50 flex w-88 max-w-[calc(100vw-2.5rem)] flex-col gap-2">
      <AnimatePresence mode="popLayout">
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, x: 16 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-auto flex items-start gap-2.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 shadow-lg"
          >
            {t.type === "success" && <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />}
            {t.type === "info" && <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />}
            {t.type === "warning" && <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />}
            {t.type === "error" && <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" />}
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-[var(--text-primary)]">{t.title}</div>
              {t.description && (
                <div className="mt-0.5 break-all text-[11px] leading-relaxed text-[var(--text-muted)]">
                  {t.description}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
};

export const GlobalDragDropOverlay: React.FC = () => {
  const { isDraggingFiles, dropTargetDate } = useWorkbench();
  const dueDate = addDaysISO(dropTargetDate, 15);

  return (
    <AnimatePresence>
      {isDraggingFiles && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-8 backdrop-blur-[2px]"
        >
          <motion.div
            initial={{ scale: 0.96, y: 6 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.97, y: 4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-12 py-9 text-center shadow-2xl"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-primary)]">
              <Upload className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-[var(--text-primary)]">
              松开归档至 {dropTargetDate}
            </h3>
            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[var(--text-muted)]">
              保存为真实可编辑本地文件并计算 SHA-256，将于{" "}
              <span className="font-mono font-medium text-[var(--text-primary)]">{dueDate}</span>（15 天后）呈现在复习中心。
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
