import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BookOpenCheck, Check, Leaf, RefreshCw, RotateCcw } from "lucide-react";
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
        title: nextRoundDays ? `已完成并预约 ${nextRoundDays} 天后二轮温故` : `已完成复习：${file.fileName}`,
        description: nextRoundDays ? `下次相见日期：${addDaysISO(realToday, nextRoundDays)}` : "温故而知新，记忆又牢固了一分",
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
      pushToast({ type: "info", title: "已重新加入待复习队列" });
    } catch (err) {
      pushToast({ type: "error", title: "操作失败", description: String(err) });
    }
  };

  const tabs: { id: ReviewTab; label: string; count: number; badgeCls: string }[] = [
    { id: "due", label: "今日到期 (第15天)", count: board?.dueToday.length ?? 0, badgeCls: "bg-[var(--warm-soft)] text-[var(--warm)]" },
    { id: "overdue", label: "逾期未复习", count: board?.overdue.length ?? 0, badgeCls: "bg-[#fbeee9] text-[#a6523e] dark:bg-rose-500/15 dark:text-rose-300" },
    { id: "upcoming", label: "未来 15 天预告", count: board?.upcoming.length ?? 0, badgeCls: "bg-[var(--sky-soft)] text-[var(--sky)]" },
    { id: "completed", label: "已完成复习", count: board?.completed.length ?? 0, badgeCls: "bg-[var(--accent-soft)] text-[var(--accent)]" },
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
        {/* Sunlit Warm Header Card */}
        <header className="studio-panel rounded-xl bg-gradient-to-r from-[#fcf8f0] via-[#fcfdfb] to-[#eef7f2] p-6 dark:from-[#221f18] dark:via-[#1a221f] dark:to-[#17221d]">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--warm-soft)] px-3 py-1 text-xs font-medium text-[var(--warm)]">
                <BookOpenCheck className="h-3.5 w-3.5" />
                15 天间隔温故引擎
              </div>
              <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                15 天复习中心
              </h1>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                每天收纳的学习资料都会在 15 天后准时回到眼前。点击文件名直接用系统默认程序打开原文件，批注保存永久有效。
              </p>
            </div>

            <div className="flex shrink-0 flex-col items-start gap-1.5 sm:items-end">
              <span className="whitespace-nowrap text-[11px] text-[var(--text-muted)]">查看基准日期</span>
              <div className="flex shrink-0 items-center gap-2">
                <input
                  type="date"
                  value={referenceDate}
                  onChange={(e) => e.target.value && setReferenceDate(e.target.value)}
                  className="shrink-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
                {referenceDate !== realToday ? (
                  <button
                    type="button"
                    onClick={() => setReferenceDate(realToday)}
                    className="btn-sage shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium"
                  >
                    回今天
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setReferenceDate(addDaysISO(realToday, 15))}
                    className="btn-sage-soft shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold"
                  >
                    预览 15 天后
                  </button>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Clean Sage Underline Tabs */}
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
                    ? "font-semibold text-[var(--accent)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                )}
              >
                <span>{tab.label}</span>
                <span className={cn("rounded-md px-1.5 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums", tab.badgeCls)}>
                  {tab.count}
                </span>
                {active && (
                  <motion.div
                    layoutId="review-tab-sage-line"
                    transition={{ type: "spring", stiffness: 440, damping: 36 }}
                    className="absolute inset-x-0 bottom-[-1px] h-[2px] rounded-full bg-[var(--accent)]"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Queue List */}
        <AnimatePresence mode="wait">
          <motion.div
            key={`${activeTab}-${referenceDate}`}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
            className="space-y-3"
          >
            {currentList.length === 0 ? (
              <div className="studio-panel rounded-xl py-16 text-center">
                <Leaf className="mx-auto h-8 w-8 text-[var(--accent)]/80" />
                <p className="mt-3 text-sm font-medium text-[var(--text-primary)]">
                  {activeTab === "due"
                    ? `${referenceDate} 没有到期的 15 天复习资料`
                    : activeTab === "overdue"
                    ? "没有逾期未复习资料，保持得很从容"
                    : activeTab === "upcoming"
                    ? "未来 15 天内暂无待复习资料"
                    : "尚未有已完成复习记录"}
                </p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  今日归档的资料将在 {addDaysISO(realToday, 15)} 准时来到这里与你重逢
                </p>
              </div>
            ) : (
              currentList.map((file) => {
                const daysDiff = diffDaysISO(referenceDate, file.reviewDueDate);
                return (
                  <div key={file.id} className="studio-panel rounded-xl p-4">
                    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
                        <button
                          type="button"
                          onClick={() => openCalendarDate(file.studyDate)}
                          className="rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-[var(--text-secondary)] hover:text-[var(--accent)]"
                        >
                          归档 {file.studyDate}
                        </button>
                        <span className="text-[var(--text-muted)]">→</span>
                        <span
                          className={cn(
                            "rounded-md px-2 py-0.5 font-semibold",
                            activeTab === "overdue"
                              ? "bg-[#fbeee9] text-[#a6523e] dark:bg-rose-500/15 dark:text-rose-300"
                              : activeTab === "due"
                              ? "bg-[var(--warm-soft)] text-[var(--warm)]"
                              : activeTab === "completed"
                              ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                              : "bg-[var(--sky-soft)] text-[var(--sky)]"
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
                              className="btn-sage inline-flex h-7.5 items-center gap-1 rounded-md px-3 text-[11px] font-semibold"
                            >
                              <Check className="h-3 w-3" />
                              完成复习
                            </button>
                            <button
                              type="button"
                              onClick={() => handleComplete(file, 15)}
                              title="完成本轮并自动预约 15 天后再次巩固"
                              className="btn-sage-soft inline-flex h-7.5 items-center gap-1 rounded-md px-2.5 text-[11px] font-semibold"
                            >
                              <RefreshCw className="h-3 w-3" />
                              +15 天二轮
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelay(file, 3)}
                              className="btn-hairline h-7.5 rounded-md px-2.5 text-[11px] text-[var(--text-secondary)]"
                            >
                              顺延 3 天
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleReopen(file)}
                            className="btn-hairline inline-flex h-7.5 items-center gap-1 rounded-md px-2.5 text-[11px]"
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
