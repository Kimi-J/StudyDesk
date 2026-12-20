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
  Sprout,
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
  { id: "clock", label: "时钟与专注", icon: Clock },
  { id: "calendar", label: "日历档案", icon: CalendarDays },
  { id: "review", label: "15 天复习", icon: BookOpenCheck },
  { id: "vault", label: "仓库与备份", icon: ShieldCheck },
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
    <div className="healing-canvas flex h-screen w-screen overflow-hidden text-[var(--text-primary)]">
      {/* Fresh Eucalyptus Mist Navigation Rail */}
      <motion.aside
        animate={{ width: collapsed ? 68 : 216 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-20 flex h-full shrink-0 flex-col border-r border-[var(--border-hairline)] bg-[var(--bg-sidebar)]"
      >
        {/* Botanical Brand Header */}
        <div className={cn("flex items-center justify-between px-4 pt-5 pb-3.5", collapsed && "justify-center px-2")}>
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent)]/15">
              <Sprout className="h-4.5 w-4.5" />
            </div>
            {!collapsed && (
              <div className="min-w-0 leading-tight">
                <div className="truncate text-[14px] font-semibold tracking-tight text-[var(--text-primary)]">
                  知行书房
                </div>
                <div className="truncate text-[10px] text-[var(--text-muted)]">
                  清静致远 · 每日一耕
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

        {/* Search Trigger */}
        <div className="px-3 pb-3">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            title="全局搜索 (Ctrl+K)"
            className={cn(
              "flex h-8.5 w-full items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]/90 px-2.5 text-xs text-[var(--text-muted)] transition-all hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-secondary)]",
              collapsed && "justify-center px-0"
            )}
          >
            <Search className="h-3.5 w-3.5 shrink-0" />
            {!collapsed && (
              <>
                <span className="flex-1 text-left">搜索资料与笔记</span>
                <kbd className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                  Ctrl K
                </kbd>
              </>
            )}
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 px-3">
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
                  "group relative flex h-9.5 w-full items-center gap-2.5 rounded-lg px-3 text-left text-[13px] transition-colors",
                  collapsed && "justify-center px-0",
                  active
                    ? "font-semibold text-[var(--accent)]"
                    : "font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]/80 hover:text-[var(--text-primary)]"
                )}
              >
                {active && (
                  <motion.div
                    layoutId="sidebar-active-leaf"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xs dark:border-[var(--accent)]/20 dark:bg-[var(--accent-soft)]"
                  />
                )}

                <div className="relative z-10 flex items-center justify-center">
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-105",
                      active ? "text-[var(--accent)]" : "opacity-75 group-hover:opacity-100"
                    )}
                  />
                  {collapsed && showBadge && (
                    <span className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-[var(--warm)] ring-2 ring-[var(--bg-sidebar)]" />
                  )}
                </div>

                {!collapsed && (
                  <div className="relative z-10 flex min-w-0 flex-1 items-center justify-between gap-2">
                    <span className="truncate">{item.label}</span>
                    {showBadge && (
                      <span className="rounded-md bg-[var(--warm-soft)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--warm)] tabular-nums">
                        {dueReviewBadgeCount}
                      </span>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </nav>

        {/* Gentle Persistent Active Timer Card */}
        <AnimatePresence>
          {showFloatingTimer && activeTab !== "clock" && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              transition={{ duration: 0.18 }}
              className="mx-3 mb-3 rounded-lg border border-[var(--accent)]/25 bg-[var(--bg-surface)] p-2.5 shadow-xs"
            >
              {collapsed ? (
                <button
                  type="button"
                  onClick={() => setActiveTab("clock")}
                  title="返回运行中的计时器"
                  className="flex w-full flex-col items-center gap-1"
                >
                  <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--accent)]" />
                  <span className="font-mono text-[10px] font-semibold text-[var(--accent)] tabular-nums">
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
                          timer.running ? "animate-pulse bg-[var(--accent)]" : "bg-[var(--text-muted)]"
                        )}
                      />
                      <span className="truncate">{timer.sessionLabel || "专注中"}</span>
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[var(--accent)]">
                      {Number(miniDigits.hours) > 0 ? `${miniDigits.hours}:` : ""}
                      {miniDigits.minutes}:{miniDigits.seconds}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={timer.running ? pauseTimer : startTimer}
                    className="btn-sage-soft flex h-7 w-7 shrink-0 items-center justify-center rounded-md"
                  >
                    {timer.running ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                  </button>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Bottom Quiet Controls */}
        <div className="space-y-1.5 border-t border-[var(--border-hairline)] p-3">
          <button
            type="button"
            onClick={() => pickAndAddFilesToDate(dropTargetDate || formatDateISO())}
            title={`快速归档文件至 ${dropTargetDate}`}
            className={cn(
              "btn-sage-soft flex h-8.5 w-full items-center gap-2 rounded-lg px-3 text-xs font-semibold",
              collapsed && "justify-center px-0"
            )}
          >
            <FolderPlus className="h-3.5 w-3.5 shrink-0" />
            {!collapsed && <span className="truncate">归档新资料</span>}
          </button>

          <div className={cn("flex items-center gap-1.5", collapsed && "flex-col")}>
            <button
              type="button"
              onClick={toggleTheme}
              title={theme === "light" ? "切换为夜雨松窗（深色模式）" : "切换为晨露素笺（浅色模式）"}
              className={cn(
                "btn-hairline flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg text-xs text-[var(--text-secondary)]",
                collapsed && "w-full"
              )}
            >
              {theme === "light" ? (
                <Moon className="h-3.5 w-3.5 text-[var(--sky)]" />
              ) : (
                <Sun className="h-3.5 w-3.5 text-[var(--warm)]" />
              )}
              {!collapsed && <span>{theme === "light" ? "夜雨深色" : "晨露浅色"}</span>}
            </button>

            {collapsed && (
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                title="展开侧边栏"
                className="btn-hairline flex h-8 w-full items-center justify-center rounded-lg text-[var(--text-muted)]"
              >
                <PanelLeftOpen className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </motion.aside>

      {/* Main Content Area */}
      <main className="relative min-w-0 flex-1 overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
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
