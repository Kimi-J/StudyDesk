import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpenCheck,
  CalendarDays,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  FilePlus2,
  FolderPlus,
  Globe,
  History,
  Pencil,
  Plus,
  ShieldCheck,
  Timer,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useWorkbench } from "../context/WorkbenchContext";
import { api } from "../lib/backend";
import {
  addDaysISO,
  cn,
  diffDaysISO,
  formatChineseDate,
  formatDateISO,
  getGreeting,
} from "../lib/utils";
import { FileItemRow } from "../components/FileItemRow";
import type { DashboardOverview, QuickLink, QuickLinkInput } from "../types";

// Restrained architectural muted accent palette (rendered only as tiny 6px dots, never loud blocks)
const MUTED_ACCENTS = [
  "#18181B",
  "#475569",
  "#2563EB",
  "#0D9488",
  "#059669",
  "#B45309",
  "#BE123C",
  "#6D28D9",
];

export const TodayDashboard: React.FC = () => {
  const {
    setActiveTab,
    openClockWithMode,
    openCalendarDate,
    openFileInSystem,
    pickAndAddFilesToDate,
    dataVersion,
    refreshAll,
    pushToast,
  } = useWorkbench();

  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [liveTime, setLiveTime] = useState(() => new Date());

  // Task creation & inline editing state
  const [taskInput, setTaskInput] = useState("");
  const [taskPriority, setTaskPriority] = useState<"high" | "medium" | "low">("medium");
  const [taskCategory, setTaskCategory] = useState("学习");
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editingTaskTitle, setEditingTaskTitle] = useState("");
  const [editingTaskPriority, setEditingTaskPriority] = useState<"high" | "medium" | "low">("medium");
  const [editingTaskCategory, setEditingTaskCategory] = useState("学习");

  // Quick new file inline
  const [newFileOpen, setNewFileOpen] = useState(false);
  const [newFileName, setNewFileName] = useState("");

  // Daily motto edit
  const [editingMotto, setEditingMotto] = useState(false);
  const [mottoDraft, setMottoDraft] = useState("");

  // AI & Custom Sites filter & modal
  const [linkFilter, setLinkFilter] = useState<"all" | "ai" | "study" | "custom">("all");
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkForm, setLinkForm] = useState<QuickLinkInput>({
    id: null,
    name: "",
    url: "",
    category: "custom",
    icon: "WB",
    accentColor: "#18181B",
    description: "",
    pinned: true,
  });

  const today = useMemo(() => formatDateISO(), []);
  const greeting = useMemo(() => getGreeting(liveTime.getHours()), [liveTime]);

  useEffect(() => {
    const id = window.setInterval(() => setLiveTime(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    api
      .getDashboardOverview(today)
      .then((data) => {
        setOverview(data);
        setMottoDraft(data.dailyMotto);
      })
      .catch((err) => {
        pushToast({ type: "error", title: "加载今日概览失败", description: String(err) });
      });
  }, [today, dataVersion, pushToast]);

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskInput.trim()) return;
    try {
      await api.addDailyTask(today, taskInput.trim(), taskPriority, taskCategory);
      setTaskInput("");
      refreshAll();
    } catch (err) {
      pushToast({ type: "error", title: "添加任务失败", description: String(err) });
    }
  };

  const handleToggleTask = async (taskId: string) => {
    try {
      await api.toggleDailyTask(taskId);
      refreshAll();
    } catch (err) {
      pushToast({ type: "error", title: "更新任务失败", description: String(err) });
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    try {
      await api.deleteDailyTask(taskId);
      refreshAll();
    } catch (err) {
      pushToast({ type: "error", title: "删除任务失败", description: String(err) });
    }
  };

  const handleSaveTaskEdit = async (taskId: string) => {
    if (!editingTaskTitle.trim()) return;
    try {
      await api.updateDailyTask(
        taskId,
        editingTaskTitle.trim(),
        editingTaskPriority,
        editingTaskCategory.trim() || "学习"
      );
      setEditingTaskId(null);
      refreshAll();
    } catch (err) {
      pushToast({ type: "error", title: "修改任务失败", description: String(err) });
    }
  };

  const handleCarryover = async () => {
    try {
      const moved = await api.carryoverUnfinishedTasks(today);
      if (moved > 0) {
        refreshAll();
        pushToast({ type: "success", title: `已结转 ${moved} 项历史未完成任务` });
      } else {
        pushToast({ type: "info", title: "没有需要结转的历史未完成任务" });
      }
    } catch (err) {
      pushToast({ type: "error", title: "结转任务失败", description: String(err) });
    }
  };

  const handleCreateQuickFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFileName.trim()) return;
    try {
      const created = await api.createNewStudyFile(today, newFileName.trim());
      setNewFileName("");
      setNewFileOpen(false);
      refreshAll();
      pushToast({
        type: "success",
        title: `已创建 ${created.fileName}`,
        description: "正在用系统默认程序打开实际文件",
      });
      openFileInSystem(created.id, created.fileName);
    } catch (err) {
      pushToast({ type: "error", title: "创建文件失败", description: String(err) });
    }
  };

  const handleCompleteReviewInline = async (fileId: string, fileName: string) => {
    try {
      await api.completeFileReview(fileId);
      refreshAll();
      pushToast({ type: "success", title: `已完成复习：${fileName}` });
    } catch (err) {
      pushToast({ type: "error", title: "标记复习失败", description: String(err) });
    }
  };

  const handleSaveMotto = async () => {
    try {
      await api.updateSetting("daily_motto", mottoDraft.trim() || "日拱一卒，功不唐捐。");
      setEditingMotto(false);
      refreshAll();
    } catch (err) {
      pushToast({ type: "error", title: "保存座右铭失败", description: String(err) });
    }
  };

  const openAddLinkModal = () => {
    setLinkForm({
      id: null,
      name: "",
      url: "",
      category: linkFilter === "all" ? "custom" : linkFilter,
      icon: "WB",
      accentColor: "#18181B",
      description: "",
      pinned: true,
    });
    setLinkModalOpen(true);
  };

  const openEditLinkModal = (link: QuickLink, e: React.MouseEvent) => {
    e.stopPropagation();
    setLinkForm({
      id: link.id,
      name: link.name,
      url: link.url,
      category: link.category,
      icon: link.icon,
      accentColor: link.accentColor,
      description: link.description,
      pinned: link.pinned,
    });
    setLinkModalOpen(true);
  };

  const handleSaveLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkForm.name.trim() || !linkForm.url.trim()) return;
    try {
      await api.saveQuickLink(linkForm);
      setLinkModalOpen(false);
      refreshAll();
      pushToast({
        type: "success",
        title: linkForm.id ? `已更新「${linkForm.name}」` : `已添加「${linkForm.name}」`,
      });
    } catch (err) {
      pushToast({ type: "error", title: "保存入口失败", description: String(err) });
    }
  };

  const handleDeleteLink = async (link: QuickLink, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await api.deleteQuickLink(link.id);
      refreshAll();
      pushToast({ type: "info", title: `已移除「${link.name}」` });
    } catch (err) {
      pushToast({ type: "error", title: "删除入口失败", description: String(err) });
    }
  };

  const handleLaunchLink = async (link: QuickLink) => {
    try {
      await api.openExternalUrl(link.url);
    } catch (err) {
      pushToast({ type: "error", title: "打开链接失败", description: String(err) });
    }
  };

  const tasks = overview?.todayTasks || [];
  const completedTaskCount = tasks.filter((t) => t.completed).length;
  const taskPercent = tasks.length > 0 ? Math.round((completedTaskCount / tasks.length) * 100) : 0;

  const filteredLinks = useMemo(() => {
    const all = overview?.quickLinks || [];
    if (linkFilter === "all") return all;
    return all.filter((l) => l.category === linkFilter);
  }, [overview?.quickLinks, linkFilter]);

  const featureCards = [
    {
      title: "翻页时钟",
      desc: "3D 机械翻页 · 全屏书桌",
      icon: Clock,
      onClick: () => openClockWithMode("clock"),
    },
    {
      title: "专注计时",
      desc: "番茄钟 · 倒计时 · 秒表",
      icon: Timer,
      onClick: () => openClockWithMode("pomodoro"),
    },
    {
      title: "日历档案",
      desc: "按日浏览与随时编辑",
      icon: CalendarDays,
      onClick: () => openCalendarDate(today),
    },
    {
      title: "15 天复习",
      desc:
        (overview?.dueReviewFiles.length || 0) > 0
          ? `${overview?.dueReviewFiles.length} 份到期待复习`
          : "当前复习队列已清空",
      icon: BookOpenCheck,
      badge: overview?.dueReviewFiles.length || 0,
      onClick: () => setActiveTab("review"),
    },
    {
      title: "本地备份",
      desc: "SHA-256 校验 · 热备份",
      icon: ShieldCheck,
      onClick: () => setActiveTab("vault"),
    },
  ];

  return (
    <div className="h-full overflow-y-auto px-6 py-6 lg:px-8 lg:py-7">
      <div className="mx-auto max-w-[1360px] space-y-6">
        {/* 1. Calm Typographic Header Strip (Zero bloated gradients) */}
        <header className="flex flex-col justify-between gap-4 border-b border-[var(--border-hairline)] pb-5 xl:flex-row xl:items-end">
          <div className="space-y-1">
            <div className="text-xs font-medium text-[var(--text-muted)] tabular-nums">
              {formatChineseDate(today)}
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              {greeting.title}
            </h1>
            {editingMotto ? (
              <div className="flex max-w-md items-center gap-1.5 pt-1">
                <input
                  value={mottoDraft}
                  onChange={(e) => setMottoDraft(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSaveMotto()}
                  autoFocus
                  className="flex-1 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--text-primary)] outline-none"
                />
                <button
                  type="button"
                  onClick={handleSaveMotto}
                  className="btn-ink rounded px-2.5 py-1 text-xs font-medium"
                >
                  保存
                </button>
                <button
                  type="button"
                  onClick={() => setEditingMotto(false)}
                  className="rounded px-2 py-1 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
                >
                  取消
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setEditingMotto(true)}
                title="点击编辑座右铭"
                className="group inline-flex items-center gap-1.5 text-left text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <span>{overview?.dailyMotto || greeting.subtitle}</span>
                <Pencil className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-60" />
              </button>
            )}
          </div>

          {/* Right: Inline Tabular Metrics + Crisp Live Clock */}
          <div className="flex flex-wrap items-center gap-5">
            <div className="flex items-center divide-x divide-[var(--border-hairline)] text-xs">
              <div className="pr-4">
                <div className="text-[11px] text-[var(--text-muted)]">今日任务</div>
                <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                  {completedTaskCount}/{tasks.length}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("review")}
                className="px-4 text-left transition-opacity hover:opacity-75"
              >
                <div className="text-[11px] text-[var(--text-muted)]">待复习</div>
                <div
                  className={cn(
                    "mt-0.5 font-mono text-sm font-semibold tabular-nums",
                    (overview?.dueReviewFiles.length ?? 0) > 0
                      ? "text-amber-700 dark:text-amber-400"
                      : "text-[var(--text-primary)]"
                  )}
                >
                  {overview?.dueReviewFiles.length ?? 0} 份
                </div>
              </button>
              <div className="px-4">
                <div className="text-[11px] text-[var(--text-muted)]">今日专注</div>
                <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                  {overview?.todayFocusMinutes ?? 0}m
                </div>
              </div>
              <div className="pl-4">
                <div className="text-[11px] text-[var(--text-muted)]">连续记录</div>
                <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                  {overview?.streakDays ?? 0} 天
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => openClockWithMode("clock")}
              title="打开全屏 3D 翻页时钟"
              className="btn-hairline group flex items-center gap-2.5 rounded-md px-3.5 py-2"
            >
              <span className="font-mono text-lg font-semibold tracking-tight tabular-nums text-[var(--text-primary)]">
                {String(liveTime.getHours()).padStart(2, "0")}
                <span className="mx-0.5 opacity-40">:</span>
                {String(liveTime.getMinutes()).padStart(2, "0")}
                <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">
                  {String(liveTime.getSeconds()).padStart(2, "0")}
                </span>
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--text-primary)]" />
            </button>
          </div>
        </header>

        {/* 2. Restrained Architectural Feature Launchpad */}
        <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
          {featureCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.title}
                type="button"
                onClick={card.onClick}
                className="studio-panel group flex items-center gap-3 rounded-lg px-3.5 py-3 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] transition-colors group-hover:text-[var(--text-primary)]">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[13px] font-medium text-[var(--text-primary)]">{card.title}</span>
                    {card.badge ? (
                      <span className="rounded bg-amber-500/12 px-1.5 py-0.2 font-mono text-[10px] font-semibold text-amber-700 tabular-nums dark:text-amber-400">
                        {card.badge}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">{card.desc}</p>
                </div>
              </button>
            );
          })}
        </section>

        {/* 3. Main 2-Column Editorial Workspace */}
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* LEFT 7 COLS: Today Tasks + Today Files */}
          <div className="space-y-6 xl:col-span-7">
            {/* Today's Tasks */}
            <section className="studio-panel rounded-lg p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">今日任务</h2>
                  <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                    {completedTaskCount}/{tasks.length} · {taskPercent}%
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCarryover}
                    title="将往日未完成的任务顺延到今天"
                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                  >
                    <History className="h-3.5 w-3.5" />
                    结转昨日未完
                  </button>
                  <button
                    type="button"
                    onClick={() => openCalendarDate(today)}
                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                  >
                    今日笔记
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              </div>

              {/* Thin Monochrome Progress Bar */}
              <div className="mb-4 h-[2px] w-full overflow-hidden rounded-full bg-[var(--border-hairline)]">
                <div
                  className="h-full bg-[var(--text-primary)] transition-all duration-300 ease-out"
                  style={{ width: `${taskPercent}%` }}
                />
              </div>

              {/* Quick Add Task */}
              <form onSubmit={handleAddTask} className="mb-3.5 flex flex-wrap items-center gap-2">
                <input
                  value={taskInput}
                  onChange={(e) => setTaskInput(e.target.value)}
                  placeholder="添加今日学习任务，回车确认..."
                  className="min-w-[180px] flex-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none transition-colors placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:bg-[var(--bg-surface)]"
                />
                <select
                  value={taskPriority}
                  onChange={(e) => setTaskPriority(e.target.value as "high" | "medium" | "low")}
                  className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs text-[var(--text-secondary)] outline-none focus:border-[var(--border-strong)]"
                >
                  <option value="high">高优</option>
                  <option value="medium">常规</option>
                  <option value="low">低优</option>
                </select>
                <input
                  value={taskCategory}
                  onChange={(e) => setTaskCategory(e.target.value)}
                  placeholder="分类"
                  className="w-18 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs text-[var(--text-secondary)] outline-none focus:border-[var(--border-strong)]"
                />
                <button
                  type="submit"
                  className="btn-ink inline-flex h-[34px] items-center gap-1 rounded-md px-3.5 text-xs font-medium"
                >
                  <Plus className="h-3.5 w-3.5" />
                  添加
                </button>
              </form>

              {/* Checklist */}
              <div className="divide-y divide-[var(--border-hairline)]">
                <AnimatePresence initial={false}>
                  {tasks.length === 0 ? (
                    <div className="py-8 text-center text-xs text-[var(--text-muted)]">
                      今日暂无待办，写下最关键的 1~3 项学习目标。
                    </div>
                  ) : (
                    tasks.map((task) => {
                      const prioDot =
                        task.priority === "high"
                          ? "bg-rose-600/80 dark:bg-rose-400/80"
                          : task.priority === "medium"
                          ? "bg-amber-600/75 dark:bg-amber-400/75"
                          : "bg-zinc-400/70";
                      return (
                        <motion.div
                          key={task.id}
                          layout
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.14 }}
                          className="group flex items-center gap-2.5 py-2.5"
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleTask(task.id)}
                            className="shrink-0 text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
                          >
                            {task.completed ? (
                              <CheckCircle2 className="h-4 w-4 text-[var(--text-primary)]" />
                            ) : (
                              <Circle className="h-4 w-4" />
                            )}
                          </button>

                          <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", prioDot)} />

                          {editingTaskId === task.id ? (
                            <div className="flex flex-1 flex-wrap items-center gap-1.5">
                              <input
                                value={editingTaskTitle}
                                onChange={(e) => setEditingTaskTitle(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") handleSaveTaskEdit(task.id);
                                  if (e.key === "Escape") setEditingTaskId(null);
                                }}
                                autoFocus
                                className="min-w-[140px] flex-1 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-xs outline-none"
                              />
                              <select
                                value={editingTaskPriority}
                                onChange={(e) =>
                                  setEditingTaskPriority(e.target.value as "high" | "medium" | "low")
                                }
                                className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-1 text-[11px]"
                              >
                                <option value="high">高</option>
                                <option value="medium">中</option>
                                <option value="low">低</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => handleSaveTaskEdit(task.id)}
                                className="btn-ink rounded px-2 py-1 text-[11px]"
                              >
                                保存
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingTaskId(null)}
                                className="rounded px-1.5 py-1 text-[11px] text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
                              >
                                取消
                              </button>
                            </div>
                          ) : (
                            <>
                              <span
                                onDoubleClick={() => {
                                  setEditingTaskId(task.id);
                                  setEditingTaskTitle(task.title);
                                  setEditingTaskPriority((task.priority as "high" | "medium" | "low") || "medium");
                                  setEditingTaskCategory(task.category || "学习");
                                }}
                                title="双击编辑任务"
                                className={cn(
                                  "flex-1 cursor-text text-[13.5px] transition-colors",
                                  task.completed
                                    ? "text-[var(--text-muted)] line-through"
                                    : "text-[var(--text-primary)]"
                                )}
                              >
                                {task.title}
                              </span>

                              {task.category && (
                                <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                                  {task.category}
                                </span>
                              )}

                              <button
                                type="button"
                                title="编辑任务"
                                onClick={() => {
                                  setEditingTaskId(task.id);
                                  setEditingTaskTitle(task.title);
                                  setEditingTaskPriority((task.priority as "high" | "medium" | "low") || "medium");
                                  setEditingTaskCategory(task.category || "学习");
                                }}
                                className="rounded p-1 text-[var(--text-muted)] opacity-0 transition-opacity hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] group-hover:opacity-100"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                title="删除任务"
                                onClick={() => handleDeleteTask(task.id)}
                                className="rounded p-1 text-[var(--text-muted)] opacity-0 transition-opacity hover:bg-rose-500/10 hover:text-rose-600 group-hover:opacity-100"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </motion.div>
                      );
                    })
                  )}
                </AnimatePresence>
              </div>
            </section>

            {/* Today's Local File Archive */}
            <section className="studio-panel rounded-lg p-5">
              <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    今日资料归档
                    <span className="ml-2 font-mono text-xs font-normal text-[var(--text-muted)]">
                      ({overview?.todayFiles.length ?? 0} · 复习日 {addDaysISO(today, 15)})
                    </span>
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    点击任意文件名直接调用系统默认程序打开实际文件，修改保存即时生效。
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setNewFileOpen((v) => !v)}
                    className="btn-hairline inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium"
                  >
                    <FilePlus2 className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                    新建文档
                  </button>
                  <button
                    type="button"
                    onClick={() => pickAndAddFilesToDate(today)}
                    className="btn-ink inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium"
                  >
                    <FolderPlus className="h-3.5 w-3.5" />
                    选择文件
                  </button>
                </div>
              </div>

              <AnimatePresence initial={false}>
                {newFileOpen && (
                  <motion.form
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    onSubmit={handleCreateQuickFile}
                    className="mb-3 overflow-hidden"
                  >
                    <div className="flex items-center gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-2">
                      <input
                        value={newFileName}
                        onChange={(e) => setNewFileName(e.target.value)}
                        placeholder="输入新文件名（如：今日高数复盘.md）..."
                        autoFocus
                        className="flex-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs outline-none focus:border-[var(--border-strong)]"
                      />
                      <button type="submit" className="btn-ink rounded px-3 py-1.5 text-xs font-medium">
                        创建并打开
                      </button>
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>

              {/* Quiet 1px Dashed Drop Strip */}
              <button
                type="button"
                onClick={() => pickAndAddFilesToDate(today)}
                className="mb-3.5 flex w-full items-center justify-center gap-2.5 rounded-md border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)]/60 px-4 py-3.5 text-xs text-[var(--text-secondary)] transition-colors hover:border-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
              >
                <Upload className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                <span>拖拽文件到窗口任意位置，或点击选择归档至今日（自动本地存储并计算 SHA-256）</span>
              </button>

              <div className="space-y-2">
                <AnimatePresence initial={false}>
                  {(overview?.todayFiles || []).length === 0 ? (
                    <div className="py-4 text-center text-xs text-[var(--text-muted)]">
                      今日暂未归档资料
                    </div>
                  ) : (
                    (overview?.todayFiles || []).map((file) => (
                      <FileItemRow key={file.id} file={file} showReviewDue />
                    ))
                  )}
                </AnimatePresence>
              </div>
            </section>
          </div>

          {/* RIGHT 5 COLS: 15-Day Review Queue + Restrained Monochrome AI & Custom Sites Dock */}
          <div className="space-y-6 xl:col-span-5">
            {/* 15-Day Due Review */}
            <section className="studio-panel rounded-lg p-5">
              <div className="mb-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">15 天到期复习</h2>
                  {(overview?.dueReviewFiles.length ?? 0) > 0 && (
                    <span className="rounded bg-amber-500/12 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-700 tabular-nums dark:text-amber-400">
                      {overview?.dueReviewFiles.length}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab("review")}
                  className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
                >
                  全部队列
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>

              {(overview?.dueReviewFiles || []).length === 0 ? (
                <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 py-6 text-center text-xs text-[var(--text-muted)]">
                  今日到期复习队列已全部清空
                </div>
              ) : (
                <div className="divide-y divide-[var(--border-hairline)]">
                  {(overview?.dueReviewFiles || []).slice(0, 4).map((file) => {
                    const overdueDays = diffDaysISO(file.reviewDueDate, today);
                    return (
                      <div key={file.id} className="py-2.5 first:pt-0 last:pb-0">
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => openFileInSystem(file.id, file.fileName)}
                            title={`直接用系统默认程序打开实际文件：${file.storedPath}`}
                            className="group flex min-w-0 flex-1 items-center gap-1 text-left"
                          >
                            <span className="truncate text-[13.5px] font-medium text-[var(--text-primary)] group-hover:underline underline-offset-4">
                              {file.fileName}
                            </span>
                            <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] opacity-60 group-hover:opacity-100" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleCompleteReviewInline(file.id, file.fileName)}
                            className="btn-hairline inline-flex h-6.5 shrink-0 items-center gap-1 rounded px-2 text-[11px] font-medium"
                          >
                            <Check className="h-3 w-3" />
                            完成
                          </button>
                        </div>

                        <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
                          <span>归档于 {file.studyDate}</span>
                          <span
                            className={cn(
                              "font-medium",
                              overdueDays > 0
                                ? "text-rose-700 dark:text-rose-400"
                                : "text-amber-700 dark:text-amber-400"
                            )}
                          >
                            {overdueDays > 0 ? `逾期 ${overdueDays} 天` : "第 15 天到期"}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* AI One-Click Launchpad & Custom Websites */}
            <section className="studio-panel rounded-lg p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">AI 快捷唤起 & 常用网站</h2>
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">一键在默认浏览器打开，支持自定义增删</p>
                </div>

                <button
                  type="button"
                  onClick={openAddLinkModal}
                  className="btn-hairline inline-flex h-7.5 shrink-0 items-center gap-1 rounded-md px-2.5 text-xs font-medium"
                >
                  <Plus className="h-3.5 w-3.5" />
                  自定义
                </button>
              </div>

              {/* Clean Hairline Filter Tabs */}
              <div className="mb-3.5 flex items-center gap-4 border-b border-[var(--border-hairline)]">
                {(
                  [
                    { id: "all", label: "全部" },
                    { id: "ai", label: "AI 助手" },
                    { id: "study", label: "学习" },
                    { id: "custom", label: "自定义" },
                  ] as const
                ).map((tab) => {
                  const active = linkFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setLinkFilter(tab.id)}
                      className={cn(
                        "relative pb-2 text-xs transition-colors",
                        active
                          ? "font-medium text-[var(--text-primary)]"
                          : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                      )}
                    >
                      {tab.label}
                      {active && (
                        <motion.div
                          layoutId="ai-filter-underline"
                          transition={{ type: "spring", stiffness: 480, damping: 38 }}
                          className="absolute inset-x-0 bottom-[-1px] h-[1.5px] bg-[var(--text-primary)]"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Monochrome Architectural Site Grid */}
              <div className="grid grid-cols-2 gap-2">
                <AnimatePresence mode="popLayout">
                  {filteredLinks.map((link) => (
                    <motion.div
                      key={link.id}
                      layout
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.14 }}
                      onClick={() => handleLaunchLink(link)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => e.key === "Enter" && handleLaunchLink(link)}
                      className="group relative flex cursor-pointer items-center gap-2.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-2 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]"
                    >
                      {/* Quiet Monochrome Monogram Tile with Subtle 5px Identity Dot */}
                      <div className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] font-mono text-[10px] font-semibold text-[var(--text-primary)]">
                        <span>{link.icon || link.name.slice(0, 2)}</span>
                        <span
                          style={{ backgroundColor: link.accentColor || "#52525b" }}
                          className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full opacity-80"
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1">
                          <span className="truncate text-xs font-medium text-[var(--text-primary)]">
                            {link.name}
                          </span>
                          <ArrowUpRight className="h-3 w-3 shrink-0 text-[var(--text-muted)] opacity-0 transition-opacity group-hover:opacity-100" />
                        </div>
                        <p className="truncate text-[10px] text-[var(--text-muted)]">
                          {link.description || link.url.replace(/^https?:\/\//, "")}
                        </p>
                      </div>

                      {/* Quiet Hover Edit/Delete */}
                      <div className="absolute top-1 right-1 flex items-center gap-0.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                        <button
                          type="button"
                          title="编辑"
                          onClick={(e) => openEditLinkModal(link, e)}
                          className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                        >
                          <Pencil className="h-2.5 w-2.5" />
                        </button>
                        <button
                          type="button"
                          title="删除"
                          onClick={(e) => handleDeleteLink(link, e)}
                          className="rounded p-1 text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-600"
                        >
                          <Trash2 className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>

                {filteredLinks.length === 0 && (
                  <button
                    type="button"
                    onClick={openAddLinkModal}
                    className="col-span-2 flex items-center justify-center gap-2 rounded-md border border-dashed border-[var(--border-strong)] py-6 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    <Globe className="h-4 w-4" />
                    <span>该分类暂无入口，点击添加自定义网站</span>
                  </button>
                )}
              </div>
            </section>
          </div>
        </div>
      </div>

      {/* Add / Edit Custom Website Modal */}
      <AnimatePresence>
        {linkModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={() => setLinkModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.98, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: 4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleSaveLink}
              className="w-full max-w-md space-y-4 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {linkForm.id ? "编辑快捷入口" : "添加自定义网站"}
                </h3>
                <button
                  type="button"
                  onClick={() => setLinkModalOpen(false)}
                  className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">网站名称 *</label>
                  <input
                    required
                    value={linkForm.name}
                    onChange={(e) => setLinkForm({ ...linkForm, name: e.target.value })}
                    placeholder="如：知网 / Notion / 通义千问"
                    className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)] focus:bg-[var(--bg-surface)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">简写 / 符号</label>
                  <input
                    maxLength={4}
                    value={linkForm.icon}
                    onChange={(e) => setLinkForm({ ...linkForm, icon: e.target.value })}
                    placeholder="AI"
                    className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-center font-mono text-xs text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)] focus:bg-[var(--bg-surface)]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">网址 URL *</label>
                <input
                  required
                  value={linkForm.url}
                  onChange={(e) => setLinkForm({ ...linkForm, url: e.target.value })}
                  placeholder="https://example.com"
                  className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 font-mono text-xs text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)] focus:bg-[var(--bg-surface)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">分类</label>
                  <select
                    value={linkForm.category}
                    onChange={(e) => setLinkForm({ ...linkForm, category: e.target.value })}
                    className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)]"
                  >
                    <option value="ai">AI 助手</option>
                    <option value="study">学习资源</option>
                    <option value="custom">自定义网站</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">简短备注</label>
                  <input
                    value={linkForm.description}
                    onChange={(e) => setLinkForm({ ...linkForm, description: e.target.value })}
                    placeholder="选填"
                    className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)] focus:bg-[var(--bg-surface)]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs text-[var(--text-secondary)]">标识圆点色</label>
                <div className="flex flex-wrap items-center gap-2">
                  {MUTED_ACCENTS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setLinkForm({ ...linkForm, accentColor: hex })}
                      style={{ backgroundColor: hex }}
                      className={cn(
                        "h-5 w-5 rounded-full transition-transform hover:scale-110",
                        linkForm.accentColor === hex &&
                          "ring-2 ring-[var(--text-primary)] ring-offset-2 ring-offset-[var(--bg-surface)]"
                      )}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-3">
                <button
                  type="button"
                  onClick={() => setLinkModalOpen(false)}
                  className="btn-hairline rounded-md px-3.5 py-1.5 text-xs font-medium"
                >
                  取消
                </button>
                <button type="submit" className="btn-ink rounded-md px-4 py-1.5 text-xs font-medium">
                  保存
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
