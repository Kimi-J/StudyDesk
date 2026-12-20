import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookOpenCheck,
  CalendarDays,
  Clock,
  FolderPlus,
  LayoutDashboard,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Play,
  Search,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { WorkbenchProvider, useWorkbench } from "./context/WorkbenchContext";
import { TodayDashboard } from "./views/TodayDashboard";
import { ClockTimerView } from "./views/ClockTimerView";
import { CalendarView } from "./views/CalendarView";
import { ReviewView } from "./views/ReviewView";
import { VaultBackupView } from "./views/VaultBackupView";
import { SearchModal } from "./components/SearchModal";
import { GlobalDragDropOverlay, ToastContainer } from "./components/Overlays";
import { cn, formatDateISO, formatTimerMMSS } from "./lib/utils";
import type { NavTab } from "./types";

const NAV_ITEMS: {
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "today", label: "今日首页", icon: LayoutDashboard },
  { id: "clock", label: "翻页时钟与计时", icon: Clock },
  { id: "calendar", label: "日历档案", icon: CalendarDays },
  { id: "review", label: "15 天复习", icon: BookOpenCheck },
  { id: "vault", label: "本地仓库与备份", icon: ShieldCheck },
];

const WorkbenchShell: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    theme,
    toggleTheme,
    dueReviewBadgeCount,
    setSearchOpen,
    pickAndAddFilesToDate,
    dropTargetDate,
    timer,
    startTimer,
    pauseTimer,
  } = useWorkbench();

  const [collapsed, setCollapsed] = useState(false);

  const showFloatingTimer =
    timer.mode !== "clock" && (timer.running || timer.stopwatchSec > 0 || timer.elapsedThisRunSec > 0);
  const miniDigits = formatTimerMMSS(
    timer.mode === "stopwatch" ? timer.stopwatchSec : timer.remainingSec
  );

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Quiet Architectural Navigation Rail */}
      <motion.aside
        animate={{ width: collapsed ? 64 : 212 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-20 flex h-full shrink-0 flex-col border-r border-[var(--border-hairline)] bg-[var(--bg-sidebar)]"
      >
        {/* Minimal Brand Header */}
        <div className={cn("flex items-center justify-between px-3.5 pt-4 pb-3", collapsed && "justify-center px-2")}>
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] font-mono text-[11px] font-semibold tracking-tight text-[var(--text-primary)]">
              15
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="truncate text-[13.5px] font-semibold tracking-tight text-[var(--text-primary)]">
                  知行工作台
                </div>
              </div>
            )}
          </div>

          {!collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              title="收起侧边栏"
              className="rounded-md p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <PanelLeftClose className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Quiet Search Bar */}
        <div className="px-2.5 pb-3">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            title="全局搜索 (Ctrl+K)"
            className={cn(
              "flex h-8 w-full items-center gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-secondary)]",
              collapsed && "justify-center px-0"
            )}
          >
            <Search className="h-3.5 w-3.5 shrink-0" />
            {!collapsed && (
              <>
                <span className="flex-1 text-left">搜索</span>
                <kbd className="font-mono text-[10px] text-[var(--text-secondary)]/80">Ctrl K</kbd>
              </>
            )}
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-0.5 px-2.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const showBadge = item.id === "review" && dueReviewBadgeCount > 0;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                title={collapsed ? item.label : undefined}
                className={cn(
                  "group relative flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-[13px] transition-colors",
                  collapsed && "justify-center px-0",
                  active
                    ? "font-medium text-[var(--text-primary)]"
                    : "font-normal text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                )}
              >
                {active && (
                  <motion.div
                    layoutId="sidebar-active-surface"
                    transition={{ type: "spring", stiffness: 480, damping: 38 }}
                    className="absolute inset-0 rounded-md bg-black/[0.055] dark:bg-white/[0.075]"
                  >
                    <span className="absolute top-2 bottom-2 left-0 w-[2px] rounded-r bg-[var(--text-primary)]" />
                  </motion.div>
                )}

                <div className="relative z-10 flex items-center justify-center">
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0 transition-opacity",
                      active ? "opacity-100" : "opacity-70 group-hover:opacity-100"
                    )}
                  />
                  {collapsed && showBadge && (
                    <span className="absolute -top-1 -right-1 h-1.5 w-1.5 rounded-full bg-amber-600 dark:bg-amber-400" />
                  )}
                </div>

                {!collapsed && (
                  <div className="relative z-10 flex min-w-0 flex-1 items-center justify-between gap-2">
                    <span className="truncate">{item.label}</span>
                    {showBadge && (
                      <span className="rounded bg-amber-500/12 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-700 tabular-nums dark:text-amber-400">
                        {dueReviewBadgeCount}
                      </span>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </nav>

        {/* Restrained Persistent Timer Pill */}
        <AnimatePresence>
          {showFloatingTimer && activeTab !== "clock" && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              transition={{ duration: 0.16 }}
              className="mx-2.5 mb-2.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5"
            >
              {collapsed ? (
                <button
                  type="button"
                  onClick={() => setActiveTab("clock")}
                  title="返回运行中的计时器"
                  className="flex w-full flex-col items-center gap-1"
                >
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-600 dark:bg-amber-400" />
                  <span className="font-mono text-[10px] font-medium tabular-nums">
                    {miniDigits.minutes}:{miniDigits.seconds}
                  </span>
                </button>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab("clock")}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          timer.running ? "animate-pulse bg-amber-600 dark:bg-amber-400" : "bg-[var(--text-muted)]"
                        )}
                      />
                      <span className="truncate">{timer.sessionLabel || "计时中"}</span>
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                      {Number(miniDigits.hours) > 0 ? `${miniDigits.hours}:` : ""}
                      {miniDigits.minutes}:{miniDigits.seconds}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={timer.running ? pauseTimer : startTimer}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                  >
                    {timer.running ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                  </button>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Bottom Quiet Utilities */}
        <div className="space-y-1.5 border-t border-[var(--border-hairline)] p-2.5">
          <button
            type="button"
            onClick={() => pickAndAddFilesToDate(dropTargetDate || formatDateISO())}
            title={`归档文件至 ${dropTargetDate}`}
            className={cn(
              "btn-hairline flex h-8.5 w-full items-center gap-2 rounded-md border-[var(--border-strong)] px-3 text-xs font-medium text-[var(--text-primary)]",
              collapsed && "justify-center px-0"
            )}
          >
            <FolderPlus className="h-3.5 w-3.5 shrink-0" />
            {!collapsed && <span className="truncate">归档文件</span>}
          </button>

          <div className={cn("flex items-center gap-1.5", collapsed && "flex-col")}>
            <button
              type="button"
              onClick={toggleTheme}
              title={theme === "light" ? "切换至墨岩深色" : "切换至素纸浅色"}
              className={cn(
                "btn-hairline flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md text-xs text-[var(--text-secondary)]",
                collapsed && "w-full"
              )}
            >
              {theme === "light" ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
              {!collapsed && <span>{theme === "light" ? "深色" : "浅色"}</span>}
            </button>

            {collapsed && (
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                title="展开侧边栏"
                className="btn-hairline flex h-8 w-full items-center justify-center rounded-md text-[var(--text-muted)]"
              >
                <PanelLeftOpen className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </motion.aside>

      {/* Main Viewport */}
      <main className="relative min-w-0 flex-1 overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="h-full w-full"
          >
            {activeTab === "today" && <TodayDashboard />}
            {activeTab === "clock" && <ClockTimerView />}
            {activeTab === "calendar" && <CalendarView />}
            {activeTab === "review" && <ReviewView />}
            {activeTab === "vault" && <VaultBackupView />}
          </motion.div>
        </AnimatePresence>
      </main>

      <SearchModal />
      <GlobalDragDropOverlay />
      <ToastContainer />
    </div>
  );
};

export function App() {
  return (
    <WorkbenchProvider>
      <WorkbenchShell />
    </WorkbenchProvider>
  );
}

export default App;
