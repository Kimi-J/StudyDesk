import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, RefreshCw, RotateCcw } from "lucide-react";
import { useWorkbench } from "../context/WorkbenchContext";
import { api } from "../lib/backend";
import { addDaysISO, cn, diffDaysISO, formatDateISO } from "../lib/utils";
import { FileItemRow } from "../components/FileItemRow";
import type { ReviewDashboard, StudyFile } from "../types";

type ReviewTab = "due" | "overdue" | "upcoming" | "completed";

export const ReviewView: React.FC = () => {
  const { dataVersion, refreshAll, pushToast, openCalendarDate } = useWorkbench();
  const realToday = useMemo(() => formatDateISO(), []);
  const [referenceDate, setReferenceDate] = useState(realToday);
  const [activeTab, setActiveTab] = useState<ReviewTab>("due");
  const [board, setBoard] = useState<ReviewDashboard | null>(null);

  useEffect(() => {
    api
      .getReviewDashboard(referenceDate)
      .then(setBoard)
      .catch((err) => {
        pushToast({ type: "error", title: "加载复习队列失败", description: String(err) });
      });
  }, [referenceDate, dataVersion, pushToast]);

  const handleComplete = async (file: StudyFile, nextRoundDays?: number) => {
    try {
      await api.completeFileReview(file.id, undefined, nextRoundDays);
      refreshAll();
      pushToast({
        type: "success",
        title: nextRoundDays ? `已完成并预约 ${nextRoundDays} 天后二轮复习` : `已完成复习：${file.fileName}`,
        description: nextRoundDays ? `下次复习日：${addDaysISO(realToday, nextRoundDays)}` : undefined,
      });
    } catch (err) {
      pushToast({ type: "error", title: "更新复习状态失败", description: String(err) });
    }
  };

  const handleDelay = async (file: StudyFile, days: number) => {
    try {
      const target = addDaysISO(referenceDate, days);
      await api.rescheduleFileReview(file.id, target);
      refreshAll();
      pushToast({ type: "info", title: `已顺延至 ${target}` });
    } catch (err) {
      pushToast({ type: "error", title: "顺延失败", description: String(err) });
    }
  };

  const handleReopen = async (file: StudyFile) => {
    try {
      await api.reopenFileReview(file.id);
      refreshAll();
      pushToast({ type: "info", title: `已重新加入待复习队列` });
    } catch (err) {
      pushToast({ type: "error", title: "操作失败", description: String(err) });
    }
  };

  const tabs: { id: ReviewTab; label: string; count: number; highlight?: string }[] = [
    { id: "due", label: "今日到期 (第15天)", count: board?.dueToday.length ?? 0, highlight: "text-amber-700 dark:text-amber-400" },
    { id: "overdue", label: "逾期未复习", count: board?.overdue.length ?? 0, highlight: "text-rose-700 dark:text-rose-400" },
    { id: "upcoming", label: "未来 15 天", count: board?.upcoming.length ?? 0 },
    { id: "completed", label: "已完成", count: board?.completed.length ?? 0 },
  ];

  const currentList: StudyFile[] = useMemo(() => {
    if (!board) return [];
    if (activeTab === "due") return board.dueToday;
    if (activeTab === "overdue") return board.overdue;
    if (activeTab === "upcoming") return board.upcoming;
    return board.completed;
  }, [board, activeTab]);

  return (
    <div className="h-full overflow-y-auto px-6 py-6 lg:px-8 lg:py-7">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Clean Editorial Header */}
        <header className="flex flex-col justify-between gap-4 border-b border-[var(--border-hairline)] pb-5 sm:flex-row sm:items-end">
          <div>
            <div className="font-mono text-[11px] tracking-wider text-[var(--text-muted)] uppercase">
              15-Day Spaced Review
            </div>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              15 天复习中心
            </h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              每日归档资料自动在 15 天后呈现于此；点击文件名直接调用系统默认程序打开原文件，批注保存永久有效。
            </p>
          </div>

          <div className="flex shrink-0 flex-col items-start gap-1.5 sm:items-end">
            <span className="whitespace-nowrap text-[11px] text-[var(--text-muted)]">基准日期</span>
            <div className="flex shrink-0 items-center gap-2">
              <input
                type="date"
                value={referenceDate}
                onChange={(e) => e.target.value && setReferenceDate(e.target.value)}
                className="shrink-0 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)]"
              />
              {referenceDate !== realToday ? (
                <button
                  type="button"
                  onClick={() => setReferenceDate(realToday)}
                  className="btn-ink shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium"
                >
                  回今天
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setReferenceDate(addDaysISO(realToday, 15))}
                  className="btn-hairline shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium"
                >
                  预览 15 天后
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Minimal Underline Tabs */}
        <div className="flex flex-wrap items-center gap-6 border-b border-[var(--border-hairline)]">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "relative flex items-center gap-2 pb-2.5 text-xs transition-colors",
                  active
                    ? "font-semibold text-[var(--text-primary)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    "font-mono text-[11px] tabular-nums",
                    tab.count > 0 && tab.highlight ? tab.highlight : "text-[var(--text-muted)]"
                  )}
                >
                  {tab.count}
                </span>
                {active && (
                  <motion.div
                    layoutId="review-tab-line"
                    transition={{ type: "spring", stiffness: 480, damping: 38 }}
                    className="absolute inset-x-0 bottom-[-1px] h-[1.5px] bg-[var(--text-primary)]"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Review Queue */}
        <AnimatePresence mode="wait">
          <motion.div
            key={`${activeTab}-${referenceDate}`}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14 }}
            className="space-y-3"
          >
            {currentList.length === 0 ? (
              <div className="studio-panel rounded-lg py-16 text-center">
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  {activeTab === "due"
                    ? `${referenceDate} 暂无到期的 15 天复习文件`
                    : activeTab === "overdue"
                    ? "暂无逾期未复习资料"
                    : activeTab === "upcoming"
                    ? "未来 15 天内暂无待复习资料"
                    : "尚未有已完成复习记录"}
                </p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  今天归档的资料将于 {addDaysISO(realToday, 15)} 自动出现在「今日到期」队列中
                </p>
              </div>
            ) : (
              currentList.map((file) => {
                const daysDiff = diffDaysISO(referenceDate, file.reviewDueDate);
                return (
                  <div key={file.id} className="studio-panel rounded-lg p-3.5">
                    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
                        <button
                          type="button"
                          onClick={() => openCalendarDate(file.studyDate)}
                          className="text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:underline underline-offset-4"
                        >
                          归档 {file.studyDate}
                        </button>
                        <span className="text-[var(--text-muted)]">→</span>
                        <span
                          className={cn(
                            "font-medium",
                            activeTab === "overdue"
                              ? "text-rose-700 dark:text-rose-400"
                              : activeTab === "due"
                              ? "text-amber-700 dark:text-amber-400"
                              : activeTab === "completed"
                              ? "text-emerald-700 dark:text-emerald-400"
                              : "text-[var(--text-secondary)]"
                          )}
                        >
                          {activeTab === "overdue"
                            ? `应于 ${file.reviewDueDate} 复习（逾期 ${Math.abs(daysDiff)} 天）`
                            : activeTab === "due"
                            ? `第 15 天到期 · ${file.reviewDueDate}`
                            : activeTab === "upcoming"
                            ? `${daysDiff} 天后复习 · ${file.reviewDueDate}`
                            : `已完成 ${file.reviewCount} 次 · ${file.lastReviewedAt || ""}`}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {activeTab !== "completed" ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleComplete(file)}
                              className="btn-ink inline-flex h-7 items-center gap-1 rounded px-2.5 text-[11px] font-medium"
                            >
                              <Check className="h-3 w-3" />
                              完成复习
                            </button>
                            <button
                              type="button"
                              onClick={() => handleComplete(file, 15)}
                              title="完成本轮并自动预约 15 天后进行下一轮复习"
                              className="btn-hairline inline-flex h-7 items-center gap-1 rounded px-2.5 text-[11px] font-medium"
                            >
                              <RefreshCw className="h-3 w-3" />
                              +15 天二轮
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelay(file, 3)}
                              className="btn-hairline h-7 rounded px-2.5 text-[11px] text-[var(--text-secondary)]"
                            >
                              顺延 3 天
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleReopen(file)}
                            className="btn-hairline inline-flex h-7 items-center gap-1 rounded px-2.5 text-[11px]"
                          >
                            <RotateCcw className="h-3 w-3" />
                            重新复习
                          </button>
                        )}
                      </div>
                    </div>

                    <FileItemRow file={file} showStudyDate={false} showReviewDue={false} />
                  </div>
                );
              })
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
};
