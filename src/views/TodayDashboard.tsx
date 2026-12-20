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
  Leaf,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
  Timer,
  Trash2,
  UploadCloud,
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
  HEALING_QUOTES,
} from "../lib/utils";
import { FileItemRow } from "../components/FileItemRow";
import type { DashboardOverview, QuickLink, QuickLinkInput } from "../types";

// Soft healing watercolor palette for custom website badges
const HEALING_ACCENTS = [
  "#2F7D63", // 青苔绿
  "#447CA4", // 晴空蓝
  "#C57835", // 晨光杏
  "#B66452", // 陶土粉
  "#6C7A89", // 雾岩灰
  "#6D66A8", // 薰衣草雾
  "#3C8C88", // 青瓷青
  "#8A7948", // 麦穗金
];

function hexToSoftBg(hex: string): string {
  const clean = (hex || "#2F7D63").replace("#", "");
  if (clean.length !== 6) return "rgba(47, 125, 99, 0.12)";
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return "rgba(47, 125, 99, 0.12)";
  return `rgba(${r}, ${g}, ${b}, 0.13)`;
}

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
    accentColor: "#2F7D63",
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
        pushToast({ type: "success", title: `已结转 ${moved} 项历史未完成任务至今日` });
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
        description: "正在调用系统默认程序打开实际文件",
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
      pushToast({ type: "success", title: `已完成复习：${fileName}`, description: "每一次温故都在让知识生根" });
    } catch (err) {
      pushToast({ type: "error", title: "标记复习失败", description: String(err) });
    }
  };

  const handleSaveMotto = async () => {
    try {
      await api.updateSetting("daily_motto", mottoDraft.trim() || HEALING_QUOTES[0]);
      setEditingMotto(false);
      refreshAll();
    } catch (err) {
      pushToast({ type: "error", title: "保存寄语失败", description: String(err) });
    }
  };

  const handleCycleMotto = async () => {
    const current = overview?.dailyMotto || "";
    const idx = HEALING_QUOTES.indexOf(current);
    const next = HEALING_QUOTES[(idx + 1) % HEALING_QUOTES.length];
    try {
      await api.updateSetting("daily_motto", next);
      refreshAll();
    } catch {
      // Ignore
    }
  };

  const openAddLinkModal = () => {
    setLinkForm({
      id: null,
      name: "",
      url: "",
      category: linkFilter === "all" ? "custom" : linkFilter,
      icon: "WB",
      accentColor: "#2F7D63",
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
      pushToast({ type: "error", title: "保存网站入口失败", description: String(err) });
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

  // Soft watercolor pastel launchpad cards (harmonious & fresh, zero loud saturation)
  const featureCards = [
    {
      title: "翻页时钟",
      desc: "晨露表盘 · 沉浸书桌",
      icon: Clock,
      wellBg: "bg-[#e7f3ed] dark:bg-[#5cb796]/14",
      wellText: "text-[#2c755c] dark:text-[#74c9a8]",
      onClick: () => openClockWithMode("clock"),
    },
    {
      title: "专注计时",
      desc: "番茄钟 · 细雨白噪音",
      icon: Timer,
      wellBg: "bg-[#eaf3fa] dark:bg-[#72a9d1]/14",
      wellText: "text-[#3a7099] dark:text-[#86bce3]",
      onClick: () => openClockWithMode("pomodoro"),
    },
    {
      title: "日历档案",
      desc: "青苔足迹 · 随时编辑",
      icon: CalendarDays,
      wellBg: "bg-[#edf4ea] dark:bg-[#76b078]/14",
      wellText: "text-[#447848] dark:text-[#92c994]",
      onClick: () => openCalendarDate(today),
    },
    {
      title: "15 天复习",
      desc:
        (overview?.dueReviewFiles.length || 0) > 0
          ? `${overview?.dueReviewFiles.length} 份旧知今日重逢`
          : "今日温故已全部完成",
      icon: BookOpenCheck,
      wellBg: "bg-[#fdf2e6] dark:bg-[#e0a45a]/14",
      wellText: "text-[#b66b29] dark:text-[#e3b172]",
      badge: overview?.dueReviewFiles.length || 0,
      onClick: () => setActiveTab("review"),
    },
    {
      title: "本地备份",
      desc: "哈希校验 · 一键安心存",
      icon: ShieldCheck,
      wellBg: "bg-[#f0eef7] dark:bg-[#9c92c9]/14",
      wellText: "text-[#635891] dark:text-[#b4acd9]",
      onClick: () => setActiveTab("vault"),
    },
  ];

  return (
    <div className="h-full overflow-y-auto px-6 py-6 lg:px-8 lg:py-7">
      <div className="mx-auto max-w-[1380px] space-y-6">
        {/* 1. Sunlit Morning Breeze Hero Banner */}
        <section className="studio-panel relative overflow-hidden rounded-xl bg-gradient-to-r from-[#eef7f2] via-[#fbfdfb] to-[#fcf8f0] p-6 dark:from-[#17221d] dark:via-[#1a221f] dark:to-[#221f19]">
          {/* Delicate botanical leaf watermark in corner (whisper-quiet line art) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 180 140"
            className="pointer-events-none absolute -right-4 -bottom-4 h-36 w-44 text-[var(--accent)] opacity-[0.07] dark:opacity-[0.09]"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <path d="M20 130 C 55 85, 105 55, 165 20" strokeLinecap="round" />
            <path d="M58 92 C 42 62, 62 36, 95 45 C 88 74, 74 88, 58 92 Z" />
            <path d="M100 62 C 118 38, 146 42, 152 68 C 128 76, 110 72, 100 62 Z" />
            <path d="M84 106 C 106 86, 134 94, 138 118 C 114 124, 96 118, 84 106 Z" />
          </svg>

          <div className="relative z-10 flex flex-col justify-between gap-5 xl:flex-row xl:items-center">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-surface)]/85 px-3 py-1 text-xs font-medium text-[var(--accent)] ring-1 ring-[var(--border-hairline)]">
                  {greeting.phase === "evening" ? (
                    <Leaf className="animate-breathe h-3.5 w-3.5" />
                  ) : (
                    <Sun className="animate-breathe h-3.5 w-3.5 text-[var(--warm)]" />
                  )}
                  <span>{formatChineseDate(today)}</span>
                </span>
                <span className="text-xs text-[var(--text-muted)]">
                  已连续耕耘 <strong className="font-mono text-[var(--text-primary)]">{overview?.streakDays ?? 0}</strong> 天
                </span>
              </div>

              <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                {greeting.title}
              </h1>

              {editingMotto ? (
                <div className="flex max-w-lg items-center gap-1.5 pt-1">
                  <input
                    value={mottoDraft}
                    onChange={(e) => setMottoDraft(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleSaveMotto()}
                    autoFocus
                    className="flex-1 rounded-md border border-[var(--accent)]/50 bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--text-primary)] outline-none"
                  />
                  <button type="button" onClick={handleSaveMotto} className="btn-sage rounded-md px-3 py-1 text-xs font-medium">
                    保存
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingMotto(false)}
                    className="rounded-md px-2 py-1 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                  >
                    取消
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setEditingMotto(true)}
                    title="点击自定义每日治愈寄语"
                    className="group inline-flex items-center gap-1.5 text-left text-xs text-[var(--text-secondary)] transition-colors hover:text-[var(--accent)]"
                  >
                    <span>{overview?.dailyMotto || greeting.subtitle}</span>
                    <Pencil className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-70" />
                  </button>
                  <button
                    type="button"
                    onClick={handleCycleMotto}
                    title="换一句治愈寄语"
                    className="rounded-md p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface)]/80 hover:text-[var(--accent)]"
                  >
                    <RefreshCw className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>

            {/* Right: Soft Tactile Metrics + Mini Porcelain Clock */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]/85 px-3.5 py-2">
                  <div className="text-[10.5px] text-[var(--text-muted)]">今日任务</div>
                  <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[var(--text-primary)]">
                    {completedTaskCount}
                    <span className="text-xs font-normal text-[var(--text-muted)]">/{tasks.length}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab("review")}
                  className="rounded-lg border border-[var(--warm)]/25 bg-[var(--warm-soft)]/75 px-3.5 py-2 text-left transition-all hover:border-[var(--warm)]/45"
                >
                  <div className="text-[10.5px] text-[var(--warm)]">15 天待复习</div>
                  <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[var(--warm)]">
                    {overview?.dueReviewFiles.length ?? 0}
                    <span className="ml-0.5 font-sans text-[11px] font-normal">份</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => openClockWithMode("pomodoro")}
                  className="rounded-lg border border-[var(--sky)]/25 bg-[var(--sky-soft)]/70 px-3.5 py-2 text-left transition-all hover:border-[var(--sky)]/45"
                >
                  <div className="text-[10.5px] text-[var(--sky)]">今日专注</div>
                  <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[var(--sky)]">
                    {overview?.todayFocusMinutes ?? 0}
                    <span className="ml-0.5 font-sans text-[11px] font-normal">分</span>
                  </div>
                </button>
              </div>

              {/* Mini Desk Clock Trigger */}
              <button
                type="button"
                onClick={() => openClockWithMode("clock")}
                title="进入 3D 翻页时钟与专注白噪音"
                className="group flex items-center gap-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2.5 shadow-2xs transition-all hover:-translate-y-0.5 hover:border-[var(--accent)]/40"
              >
                <span className="font-mono text-xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)]">
                  {String(liveTime.getHours()).padStart(2, "0")}
                  <span className="mx-0.5 text-[var(--accent)] opacity-60">:</span>
                  {String(liveTime.getMinutes()).padStart(2, "0")}
                  <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">
                    {String(liveTime.getSeconds()).padStart(2, "0")}
                  </span>
                </span>
                <ArrowUpRight className="h-3.5 w-3.5 text-[var(--accent)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </button>
            </div>
          </div>
        </section>

        {/* 2. Harmonious Pastel Stationery Feature Launchpad */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {featureCards.map((card) => {
            const Icon = card.icon;
            return (
              <motion.button
                key={card.title}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.985 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                type="button"
                onClick={card.onClick}
                className="studio-panel group flex items-center gap-3 rounded-xl px-3.5 py-3 text-left transition-colors hover:border-[var(--accent)]/35"
              >
                <div
                  className={cn(
                    "flex h-9.5 w-9.5 shrink-0 items-center justify-center rounded-lg transition-transform duration-200 group-hover:scale-105",
                    card.wellBg,
                    card.wellText
                  )}
                >
                  <Icon className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[13px] font-semibold text-[var(--text-primary)]">{card.title}</span>
                    {card.badge ? (
                      <span className="rounded-md bg-[var(--warm-soft)] px-1.5 py-0.2 font-mono text-[10px] font-semibold text-[var(--warm)] tabular-nums">
                        {card.badge}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">{card.desc}</p>
                </div>
              </motion.button>
            );
          })}
        </section>

        {/* 3. Cozy 2-Column Main Workspace */}
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* LEFT 7 COLS: Today Tasks + Today Files */}
          <div className="space-y-6 xl:col-span-7">
            {/* Today's Tasks */}
            <section className="studio-panel rounded-xl p-5">
              <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  {/* Soft Sage Completion Ring */}
                  <div className="relative flex h-9 w-9 items-center justify-center">
                    <svg className="h-9 w-9 -rotate-90" viewBox="0 0 36 36">
                      <circle
                        cx="18"
                        cy="18"
                        r="14.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.8"
                        className="text-[var(--border-hairline)]"
                      />
                      <circle
                        cx="18"
                        cy="18"
                        r="14.5"
                        fill="none"
                        stroke="var(--accent)"
                        strokeWidth="2.8"
                        strokeLinecap="round"
                        strokeDasharray={91.1}
                        strokeDashoffset={91.1 * (1 - taskPercent / 100)}
                        style={{ transition: "stroke-dashoffset 0.5s cubic-bezier(0.16, 1, 0.3, 1)" }}
                      />
                    </svg>
                    <span className="absolute font-mono text-[9.5px] font-semibold text-[var(--accent)] tabular-nums">
                      {taskPercent}%
                    </span>
                  </div>

                  <div>
                    <h2 className="text-[14.5px] font-semibold text-[var(--text-primary)]">今日小目标</h2>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      已完成 {completedTaskCount} / {tasks.length} 项 · 双击任务可随时修改
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCarryover}
                    title="将往日未完成的任务顺延到今天"
                    className="btn-hairline inline-flex h-7.5 items-center gap-1 rounded-lg px-2.5 text-xs text-[var(--text-secondary)]"
                  >
                    <History className="h-3.5 w-3.5" />
                    结转未完
                  </button>
                  <button
                    type="button"
                    onClick={() => openCalendarDate(today)}
                    className="btn-sage-soft inline-flex h-7.5 items-center gap-1 rounded-lg px-2.5 text-xs font-medium"
                  >
                    今日笔记
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              </div>

              {/* Add Task Form */}
              <form onSubmit={handleAddTask} className="mb-3.5 flex flex-wrap items-center gap-2">
                <input
                  value={taskInput}
                  onChange={(e) => setTaskInput(e.target.value)}
                  placeholder="写下一件今天想专注完成的小事，回车添加..."
                  className="min-w-[180px] flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none transition-colors placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface)]"
                />
                <select
                  value={taskPriority}
                  onChange={(e) => setTaskPriority(e.target.value as "high" | "medium" | "low")}
                  className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs text-[var(--text-secondary)] outline-none focus:border-[var(--accent)]"
                >
                  <option value="high">重要</option>
                  <option value="medium">常规</option>
                  <option value="low">轻松</option>
                </select>
                <input
                  value={taskCategory}
                  onChange={(e) => setTaskCategory(e.target.value)}
                  placeholder="分类"
                  className="w-18 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs text-[var(--text-secondary)] outline-none focus:border-[var(--accent)]"
                />
                <button
                  type="submit"
                  className="btn-sage inline-flex h-[34px] items-center gap-1 rounded-lg px-3.5 text-xs font-medium"
                >
                  <Plus className="h-3.5 w-3.5" />
                  添加
                </button>
              </form>

              {/* Checklist */}
              <div className="space-y-1.5">
                <AnimatePresence initial={false}>
                  {tasks.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 py-8 text-center text-xs text-[var(--text-muted)]">
                      今天还没有清单，先定 1~3 个轻盈可达的小目标吧。
                    </div>
                  ) : (
                    tasks.map((task) => {
                      const prioBadge =
                        task.priority === "high"
                          ? { label: "重要", cls: "bg-[#fbeee9] text-[#a6523e] dark:bg-rose-500/14 dark:text-rose-300" }
                          : task.priority === "medium"
                          ? { label: "常规", cls: "bg-[#fdf3e7] text-[#a96225] dark:bg-amber-500/14 dark:text-amber-300" }
                          : { label: "轻松", cls: "bg-[var(--accent-soft)] text-[var(--accent)]" };
                      return (
                        <motion.div
                          key={task.id}
                          layout
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, x: -12 }}
                          transition={{ duration: 0.16 }}
                          className={cn(
                            "group flex items-center gap-2.5 rounded-lg border px-3 py-2.5 transition-colors",
                            task.completed
                              ? "border-transparent bg-[var(--bg-subtle)]/65"
                              : "border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--accent)]/35"
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleTask(task.id)}
                            className="shrink-0 transition-transform active:scale-90"
                          >
                            {task.completed ? (
                              <CheckCircle2 className="h-4.5 w-4.5 text-[var(--accent)]" />
                            ) : (
                              <Circle className="h-4.5 w-4.5 text-[var(--border-strong)] hover:text-[var(--accent)]" />
                            )}
                          </button>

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
                                className="min-w-[140px] flex-1 rounded-md border border-[var(--accent)] bg-[var(--bg-surface)] px-2 py-1 text-xs outline-none"
                              />
                              <select
                                value={editingTaskPriority}
                                onChange={(e) =>
                                  setEditingTaskPriority(e.target.value as "high" | "medium" | "low")
                                }
                                className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-1 text-[11px]"
                              >
                                <option value="high">重要</option>
                                <option value="medium">常规</option>
                                <option value="low">轻松</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => handleSaveTaskEdit(task.id)}
                                className="btn-sage rounded-md px-2.5 py-1 text-[11px]"
                              >
                                保存
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingTaskId(null)}
                                className="rounded-md px-1.5 py-1 text-[11px] text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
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
                                    : "font-medium text-[var(--text-primary)]"
                                )}
                              >
                                {task.title}
                              </span>

                              <span className={cn("rounded-md px-1.5 py-0.5 text-[10px] font-medium", prioBadge.cls)}>
                                {prioBadge.label}
                              </span>

                              {task.category && (
                                <span className="rounded-md bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                                  {task.category}
                                </span>
                              )}

                              <button
                                type="button"
                                title="编辑"
                                onClick={() => {
                                  setEditingTaskId(task.id);
                                  setEditingTaskTitle(task.title);
                                  setEditingTaskPriority((task.priority as "high" | "medium" | "low") || "medium");
                                  setEditingTaskCategory(task.category || "学习");
                                }}
                                className="rounded-md p-1 text-[var(--text-muted)] opacity-0 transition-opacity hover:bg-[var(--bg-subtle)] hover:text-[var(--accent)] group-hover:opacity-100"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                title="删除"
                                onClick={() => handleDeleteTask(task.id)}
                                className="rounded-md p-1 text-[var(--text-muted)] opacity-0 transition-opacity hover:bg-[#fbeee9] hover:text-[#b04b38] group-hover:opacity-100"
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

            {/* Today's Local File Dropzone & Archive */}
            <section className="studio-panel rounded-xl p-5">
              <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[14.5px] font-semibold text-[var(--text-primary)]">
                    今日资料箱
                    <span className="ml-2 font-mono text-xs font-normal text-[var(--text-muted)]">
                      {overview?.todayFiles.length ?? 0} 份 · 15 天后 ({addDaysISO(today, 15)}) 复习
                    </span>
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    点击任意文件名直接调用系统程序打开实际文件，修改后 Ctrl+S 保存自动生效。
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setNewFileOpen((v) => !v)}
                    className="btn-hairline inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium"
                  >
                    <FilePlus2 className="h-3.5 w-3.5 text-[var(--accent)]" />
                    新建文档
                  </button>
                  <button
                    type="button"
                    onClick={() => pickAndAddFilesToDate(today)}
                    className="btn-sage inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium"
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
                    <div className="flex items-center gap-2 rounded-lg border border-[var(--accent)]/30 bg-[var(--accent-soft)]/45 p-2">
                      <input
                        value={newFileName}
                        onChange={(e) => setNewFileName(e.target.value)}
                        placeholder="输入新文件名（如：今日学习笔记.md）..."
                        autoFocus
                        className="flex-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
                      />
                      <button type="submit" className="btn-sage rounded-md px-3 py-1.5 text-xs font-medium">
                        创建并打开
                      </button>
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>

              {/* Soft Botanical Dropzone */}
              <button
                type="button"
                onClick={() => pickAndAddFilesToDate(today)}
                className="group mb-3.5 flex w-full items-center justify-center gap-3 rounded-lg border border-dashed border-[var(--accent)]/35 bg-[var(--accent-soft)]/30 px-4 py-4 text-left transition-all hover:border-[var(--accent)]/65 hover:bg-[var(--accent-soft)]/55"
              >
                <div className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-surface)] text-[var(--accent)] shadow-2xs transition-transform group-hover:scale-105">
                  <UploadCloud className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xs font-medium text-[var(--text-primary)]">
                    把今天的讲义、Word 笔记或 PDF 轻轻拖进窗口，或点击此处选择文件
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    本地安心存储 · 自动 SHA-256 哈希 · 15 天后准时提醒温故
                  </div>
                </div>
              </button>

              <div className="space-y-2">
                <AnimatePresence initial={false}>
                  {(overview?.todayFiles || []).length === 0 ? (
                    <div className="py-4 text-center text-xs text-[var(--text-muted)]">
                      今日资料箱还是空的，随时收纳你的学习成果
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

          {/* RIGHT 5 COLS: 15-Day Review + Soft Watercolor AI & Custom Websites */}
          <div className="space-y-6 xl:col-span-5">
            {/* 15-Day Due Review */}
            <section className="studio-panel rounded-xl p-5">
              <div className="mb-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--warm-soft)] text-[var(--warm)]">
                    <Sparkles className="h-3.5 w-3.5" />
                  </span>
                  <div>
                    <h2 className="text-[14.5px] font-semibold text-[var(--text-primary)]">15 天温故提醒</h2>
                    <p className="text-[11px] text-[var(--text-muted)]">十五天前种下的知识，今天再次相见</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab("review")}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[var(--warm)] transition-colors hover:bg-[var(--warm-soft)]"
                >
                  复习中心
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>

              {(overview?.dueReviewFiles || []).length === 0 ? (
                <div className="rounded-lg bg-[var(--accent-soft)]/50 px-4 py-6 text-center">
                  <Leaf className="mx-auto h-6 w-6 text-[var(--accent)]" />
                  <p className="mt-2 text-xs font-medium text-[var(--accent)]">
                    今日到期的复习任务已全部完成，轻装上阵
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {(overview?.dueReviewFiles || []).slice(0, 4).map((file) => {
                    const overdueDays = diffDaysISO(file.reviewDueDate, today);
                    return (
                      <div
                        key={file.id}
                        className="rounded-lg border border-[var(--warm)]/20 bg-[var(--warm-soft)]/45 p-3 transition-all hover:border-[var(--warm)]/40"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => openFileInSystem(file.id, file.fileName)}
                            title={`直接用系统默认程序打开实际文件：${file.storedPath}`}
                            className="group flex min-w-0 flex-1 items-center gap-1 text-left"
                          >
                            <span className="truncate text-[13.5px] font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent)] group-hover:underline underline-offset-4">
                              {file.fileName}
                            </span>
                            <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[var(--accent)] opacity-70" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleCompleteReviewInline(file.id, file.fileName)}
                            className="btn-sage inline-flex h-7 shrink-0 items-center gap-1 rounded-md px-2.5 text-[11px] font-medium"
                          >
                            <Check className="h-3 w-3" />
                            已复习
                          </button>
                        </div>

                        <div className="mt-1.5 flex items-center justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
                          <span>归档于 {file.studyDate}</span>
                          <span
                            className={cn(
                              "rounded-md px-1.5 py-0.5 text-[10px] font-semibold",
                              overdueDays > 0
                                ? "bg-[#fbeee9] text-[#a6523e] dark:bg-rose-500/15 dark:text-rose-300"
                                : "bg-[var(--bg-surface)]/80 text-[var(--warm)]"
                            )}
                          >
                            {overdueDays > 0 ? `逾期 ${overdueDays} 天` : "正好第 15 天"}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* AI One-Click Launchpad & Custom Websites */}
            <section className="studio-panel rounded-xl p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[14.5px] font-semibold text-[var(--text-primary)]">AI 快捷唤起 & 常用网站</h2>
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">一键在浏览器唤起，支持自由增删自定义网址</p>
                </div>

                <button
                  type="button"
                  onClick={openAddLinkModal}
                  className="btn-sage-soft inline-flex h-7.5 shrink-0 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold"
                >
                  <Plus className="h-3.5 w-3.5" />
                  自定义
                </button>
              </div>

              {/* Clean Sage Underline Tabs */}
              <div className="mb-3.5 flex items-center gap-4 border-b border-[var(--border-hairline)]">
                {(
                  [
                    { id: "all", label: "全部" },
                    { id: "ai", label: "AI 助手" },
                    { id: "study", label: "学习资源" },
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
                          ? "font-semibold text-[var(--accent)]"
                          : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                      )}
                    >
                      {tab.label}
                      {active && (
                        <motion.div
                          layoutId="ai-filter-sage-line"
                          transition={{ type: "spring", stiffness: 420, damping: 34 }}
                          className="absolute inset-x-0 bottom-[-1px] h-[2px] rounded-full bg-[var(--accent)]"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Soft Watercolor Monogram Link Cards */}
              <div className="grid grid-cols-2 gap-2.5">
                <AnimatePresence mode="popLayout">
                  {filteredLinks.map((link) => (
                    <motion.div
                      key={link.id}
                      layout
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.96 }}
                      whileHover={{ y: -1.5 }}
                      transition={{ duration: 0.15 }}
                      onClick={() => handleLaunchLink(link)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => e.key === "Enter" && handleLaunchLink(link)}
                      className="group relative flex cursor-pointer items-center gap-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-2.5 transition-all hover:border-[var(--accent)]/40 hover:shadow-xs"
                    >
                      <div
                        style={{
                          backgroundColor: hexToSoftBg(link.accentColor),
                          color: link.accentColor || "#2F7D63",
                        }}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-[11px] font-bold"
                      >
                        {link.icon || link.name.slice(0, 2)}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1">
                          <span className="truncate text-xs font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent)]">
                            {link.name}
                          </span>
                          <ArrowUpRight className="h-3 w-3 shrink-0 text-[var(--accent)] opacity-0 transition-opacity group-hover:opacity-100" />
                        </div>
                        <p className="truncate text-[10.5px] text-[var(--text-muted)]">
                          {link.description || link.url.replace(/^https?:\/\//, "")}
                        </p>
                      </div>

                      {/* Quiet Hover Edit/Delete */}
                      <div className="absolute top-1.5 right-1.5 flex items-center gap-0.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5 opacity-0 shadow-2xs transition-opacity group-hover:opacity-100">
                        <button
                          type="button"
                          title="编辑"
                          onClick={(e) => openEditLinkModal(link, e)}
                          className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--accent)]"
                        >
                          <Pencil className="h-2.5 w-2.5" />
                        </button>
                        <button
                          type="button"
                          title="删除"
                          onClick={(e) => handleDeleteLink(link, e)}
                          className="rounded p-1 text-[var(--text-muted)] hover:bg-[#fbeee9] hover:text-[#b04b38]"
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
                    className="col-span-2 flex items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--border-strong)] py-6 text-xs text-[var(--text-muted)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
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
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#182921]/30 p-4 backdrop-blur-[2px]"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.97, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: 4 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleSaveLink}
              className="w-full max-w-md space-y-4 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {linkForm.id ? "编辑快捷入口" : "添加自定义网站"}
                </h3>
                <button
                  type="button"
                  onClick={() => setLinkModalOpen(false)}
                  className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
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
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-surface)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">简写 / 符号</label>
                  <input
                    maxLength={4}
                    value={linkForm.icon}
                    onChange={(e) => setLinkForm({ ...linkForm, icon: e.target.value })}
                    placeholder="AI"
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-center font-mono text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-surface)]"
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
                  className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 font-mono text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-surface)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">分类</label>
                  <select
                    value={linkForm.category}
                    onChange={(e) => setLinkForm({ ...linkForm, category: e.target.value })}
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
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
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-surface)]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs text-[var(--text-secondary)]">水彩徽标色调</label>
                <div className="flex flex-wrap items-center gap-2">
                  {HEALING_ACCENTS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setLinkForm({ ...linkForm, accentColor: hex })}
                      style={{ backgroundColor: hex }}
                      className={cn(
                        "h-6 w-6 rounded-full transition-transform hover:scale-110",
                        linkForm.accentColor === hex &&
                          "ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-surface)]"
                      )}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-3">
                <button
                  type="button"
                  onClick={() => setLinkModalOpen(false)}
                  className="btn-hairline rounded-lg px-3.5 py-1.5 text-xs font-medium"
                >
                  取消
                </button>
                <button type="submit" className="btn-sage rounded-lg px-4 py-1.5 text-xs font-medium">
                  保存入口
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
