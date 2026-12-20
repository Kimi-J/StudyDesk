import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { api, isTauriEnv } from "../lib/backend";
import { formatDateISO, playCompletionChime } from "../lib/utils";
import type { ClockMode, NavTab } from "../types";

export interface ToastMessage {
  id: string;
  type: "success" | "info" | "warning" | "error";
  title: string;
  description?: string;
}

export type PomodoroPhase = "focus" | "shortBreak" | "longBreak";

export interface TimerState {
  mode: ClockMode;
  running: boolean;
  // Pomodoro
  pomodoroPhase: PomodoroPhase;
  pomodoroFocusMin: number;
  pomodoroShortMin: number;
  pomodoroLongMin: number;
  pomodoroCompletedRounds: number;
  // Countdown
  countdownTotalSec: number;
  // Shared remaining seconds (pomodoro & countdown)
  remainingSec: number;
  // Stopwatch
  stopwatchSec: number;
  stopwatchLaps: number[];
  // Label & Sound
  sessionLabel: string;
  soundEnabled: boolean;
  flipTickSound: boolean;
  elapsedThisRunSec: number;
}

interface WorkbenchContextValue {
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  clockMode: ClockMode;
  setClockMode: (mode: ClockMode) => void;
  openClockWithMode: (mode: ClockMode) => void;

  theme: "light" | "dark";
  toggleTheme: () => void;

  // Calendar date sync (also determines target date for global window drag-drop!)
  selectedCalendarDate: string;
  setSelectedCalendarDate: (date: string) => void;
  openCalendarDate: (date: string) => void;

  // Data reactivity version
  dataVersion: number;
  refreshAll: () => void;

  // Review badge count for sidebar
  dueReviewBadgeCount: number;
  setDueReviewBadgeCount: (count: number) => void;

  // Global search palette (Ctrl+K)
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;

  // Global drag-and-drop overlay state
  isDraggingFiles: boolean;
  dropTargetDate: string;

  // Unified native file actions
  openFileInSystem: (fileId: string, fileName?: string) => Promise<void>;
  revealFileInExplorer: (fileId: string) => Promise<void>;
  ingestFilesToDate: (date: string, paths: string[]) => Promise<void>;
  pickAndAddFilesToDate: (date: string) => Promise<void>;

  // Toast notifications
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, "id">) => void;
  dismissToast: (id: string) => void;

  // Global persistent timer
  timer: TimerState;
  startTimer: () => void;
  pauseTimer: () => void;
  resetTimer: () => void;
  setPomodoroPhase: (phase: PomodoroPhase) => void;
  setPomodoroDurations: (focusMin: number, shortMin: number, longMin: number) => void;
  setCountdownDuration: (seconds: number) => void;
  addStopwatchLap: () => void;
  saveCurrentStopwatchSession: () => Promise<void>;
  setSessionLabel: (label: string) => void;
  toggleSoundEnabled: () => void;
  toggleFlipTickSound: () => void;
}

const WorkbenchContext = createContext<WorkbenchContextValue | null>(null);

export const WorkbenchProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeTab, setActiveTab] = useState<NavTab>("today");
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    const saved = localStorage.getItem("study-workbench-theme");
    return saved === "dark" ? "dark" : "light";
  });
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string>(() => formatDateISO());
  const [dataVersion, setDataVersion] = useState(0);
  const [dueReviewBadgeCount, setDueReviewBadgeCount] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [timer, setTimer] = useState<TimerState>({
    mode: "clock",
    running: false,
    pomodoroPhase: "focus",
    pomodoroFocusMin: 25,
    pomodoroShortMin: 5,
    pomodoroLongMin: 15,
    pomodoroCompletedRounds: 0,
    countdownTotalSec: 30 * 60,
    remainingSec: 25 * 60,
    stopwatchSec: 0,
    stopwatchLaps: [],
    sessionLabel: "深度专注学习",
    soundEnabled: true,
    flipTickSound: false,
    elapsedThisRunSec: 0,
  });

  const activeTabRef = useRef(activeTab);
  const selectedDateRef = useRef(selectedCalendarDate);
  activeTabRef.current = activeTab;
  selectedDateRef.current = selectedCalendarDate;

  const refreshAll = useCallback(() => {
    setDataVersion((v) => v + 1);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastMessage, "id">) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      window.setTimeout(() => {
        dismissToast(id);
      }, 3800);
    },
    [dismissToast]
  );

  // Sync dark mode class
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    localStorage.setItem("study-workbench-theme", theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === "light" ? "dark" : "light"));
  }, []);

  // Global keyboard shortcut Ctrl+K for Search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Keep due review badge count updated whenever dataVersion changes
  useEffect(() => {
    api
      .getDashboardOverview()
      .then((res) => {
        setDueReviewBadgeCount(res.dueTodayCount + res.overdueCount);
      })
      .catch(() => {});
  }, [dataVersion]);

  // Automatic external edit detection on window focus (e.g. after editing & saving in Word!)
  useEffect(() => {
    let lastSyncTs = 0;
    const onFocus = async () => {
      const now = Date.now();
      if (now - lastSyncTs < 1500) return;
      lastSyncTs = now;
      try {
        const res = await api.syncModifiedFiles();
        if (res.updated > 0) {
          refreshAll();
          pushToast({
            type: "success",
            title: `检测到 ${res.updated} 个文件外部保存修改`,
            description: "已自动同步最新文件大小、修改时间与 SHA-256 指纹",
          });
        }
      } catch {
        // Ignore transient lock errors
      }
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [pushToast, refreshAll]);

  const ingestFilesToDate = useCallback(
    async (date: string, paths: string[]) => {
      if (!paths.length) return;
      try {
        const result = await api.addFilesToDate(date, paths);
        if (result.added.length > 0) {
          refreshAll();
          const firstDue = result.added[0].reviewDueDate;
          pushToast({
            type: "success",
            title: `已归档 ${result.added.length} 个文件至 ${date}`,
            description: `本地保存完毕并已计算 SHA-256，将于 ${firstDue}（15天后）自动出现在复习中心`,
          });
        }
        if (result.duplicatesDetected.length > 0) {
          pushToast({
            type: "info",
            title: `提示：${result.duplicatesDetected.length} 个文件与历史资料内容一致`,
            description: "已独立保存至当日目录，修改互不影响",
          });
        }
        if (result.errors.length > 0) {
          pushToast({
            type: "error",
            title: `${result.errors.length} 个文件导入失败`,
            description: result.errors[0],
          });
        }
      } catch (err) {
        pushToast({
          type: "error",
          title: "文件归档失败",
          description: String(err),
        });
      }
    },
    [pushToast, refreshAll]
  );

  const pickAndAddFilesToDate = useCallback(
    async (date: string) => {
      if (!isTauriEnv()) {
        pushToast({
          type: "info",
          title: "当前为浏览器预览模式",
          description: "请在 Tauri Windows 桌面窗口中选择或拖拽本地文件",
        });
        return;
      }
      try {
        const paths = await api.pickLocalFiles();
        if (paths.length > 0) {
          await ingestFilesToDate(date, paths);
        }
      } catch (err) {
        pushToast({
          type: "error",
          title: "打开文件选择框失败",
          description: String(err),
        });
      }
    },
    [ingestFilesToDate, pushToast]
  );

  // Global Tauri v2 Native Drag & Drop listener (receives real absolute Windows file paths!)
  useEffect(() => {
    if (!isTauriEnv()) return;
    let unlisten: (() => void) | null = null;
    let cancelled = false;

    getCurrentWebview()
      .onDragDropEvent((event) => {
        if (cancelled) return;
        const payload = event.payload;
        if (payload.type === "enter" || payload.type === "over") {
          setIsDraggingFiles(true);
        } else if (payload.type === "leave") {
          setIsDraggingFiles(false);
        } else if (payload.type === "drop") {
          setIsDraggingFiles(false);
          const targetDate =
            activeTabRef.current === "calendar" ? selectedDateRef.current : formatDateISO();
          if (payload.paths && payload.paths.length > 0) {
            ingestFilesToDate(targetDate, payload.paths);
          }
        }
      })
      .then((fn) => {
        if (cancelled) {
          fn();
        } else {
          unlisten = fn;
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if (unlisten) unlisten();
    };
  }, [ingestFilesToDate]);

  const openFileInSystem = useCallback(
    async (fileId: string, fileName?: string) => {
      try {
        const realPath = await api.openStudyFile(fileId);
        pushToast({
          type: "info",
          title: `已用系统默认程序打开 ${fileName || "文件"}`,
          description: isTauriEnv()
            ? `实际路径：${realPath}（直接编辑保存即可永久生效）`
            : "浏览器预览模式下仅展示模拟状态，桌面版将直接调用系统默认程序打开实际文件",
        });
      } catch (err) {
        pushToast({
          type: "error",
          title: "无法打开文件",
          description: String(err),
        });
      }
    },
    [pushToast]
  );

  const revealFileInExplorer = useCallback(
    async (fileId: string) => {
      try {
        await api.revealStudyFile(fileId);
      } catch (err) {
        pushToast({
          type: "error",
          title: "定位文件失败",
          description: String(err),
        });
      }
    },
    [pushToast]
  );

  // ============================================================================
  // Global Persistent Timer Engine
  // ============================================================================
  const timerRef = useRef(timer);
  timerRef.current = timer;

  useEffect(() => {
    if (!timer.running) return;

    const interval = window.setInterval(() => {
      setTimer((prev) => {
        if (!prev.running) return prev;

        if (prev.mode === "stopwatch") {
          return {
            ...prev,
            stopwatchSec: prev.stopwatchSec + 1,
            elapsedThisRunSec: prev.elapsedThisRunSec + 1,
          };
        }

        if (prev.mode === "pomodoro" || prev.mode === "countdown") {
          if (prev.remainingSec <= 1) {
            // Timer completed!
            if (prev.soundEnabled) playCompletionChime();

            const completedDuration =
              prev.mode === "pomodoro"
                ? (prev.pomodoroPhase === "focus"
                    ? prev.pomodoroFocusMin
                    : prev.pomodoroPhase === "shortBreak"
                    ? prev.pomodoroShortMin
                    : prev.pomodoroLongMin) * 60
                : prev.countdownTotalSec;

            const shouldRecordFocus =
              prev.mode === "countdown" || (prev.mode === "pomodoro" && prev.pomodoroPhase === "focus");

            if (shouldRecordFocus && completedDuration >= 60) {
              api
                .recordFocusSession(
                  formatDateISO(),
                  prev.mode,
                  prev.sessionLabel || "专注学习",
                  completedDuration
                )
                .then(() => {
                  refreshAll();
                })
                .catch(() => {});
            }

            if (prev.mode === "pomodoro") {
              const wasFocus = prev.pomodoroPhase === "focus";
              const nextRounds = wasFocus ? prev.pomodoroCompletedRounds + 1 : prev.pomodoroCompletedRounds;
              const nextPhase: PomodoroPhase = wasFocus
                ? nextRounds % 4 === 0
                  ? "longBreak"
                  : "shortBreak"
                : "focus";
              const nextSec =
                (nextPhase === "focus"
                  ? prev.pomodoroFocusMin
                  : nextPhase === "shortBreak"
                  ? prev.pomodoroShortMin
                  : prev.pomodoroLongMin) * 60;

              pushToast({
                type: "success",
                title: wasFocus ? "本轮番茄专注完成！" : "休息结束，准备下一轮专注",
                description: wasFocus
                  ? `已记录 ${prev.pomodoroFocusMin} 分钟专注时长，切换至${nextPhase === "longBreak" ? "长休息" : "短休息"}`
                  : "点击开始继续专注",
              });

              return {
                ...prev,
                running: false,
                pomodoroPhase: nextPhase,
                pomodoroCompletedRounds: nextRounds,
                remainingSec: nextSec,
                elapsedThisRunSec: 0,
              };
            } else {
              pushToast({
                type: "success",
                title: "倒计时结束！",
                description: `「${prev.sessionLabel || "倒计时"}」已完成并记入今日专注统计`,
              });
              return {
                ...prev,
                running: false,
                remainingSec: 0,
                elapsedThisRunSec: 0,
              };
            }
          }

          return {
            ...prev,
            remainingSec: prev.remainingSec - 1,
            elapsedThisRunSec: prev.elapsedThisRunSec + 1,
          };
        }

        return prev;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [timer.running, pushToast, refreshAll]);

  const setClockMode = useCallback((mode: ClockMode) => {
    setTimer((prev) => {
      if (prev.mode === mode) return prev;
      let nextRemaining = prev.remainingSec;
      if (mode === "pomodoro") {
        nextRemaining =
          (prev.pomodoroPhase === "focus"
            ? prev.pomodoroFocusMin
            : prev.pomodoroPhase === "shortBreak"
            ? prev.pomodoroShortMin
            : prev.pomodoroLongMin) * 60;
      } else if (mode === "countdown") {
        nextRemaining = prev.countdownTotalSec;
      }
      return {
        ...prev,
        mode,
        running: false,
        remainingSec: nextRemaining,
        elapsedThisRunSec: 0,
      };
    });
  }, []);

  const openClockWithMode = useCallback(
    (mode: ClockMode) => {
      setClockMode(mode);
      setActiveTab("clock");
    },
    [setClockMode]
  );

  const openCalendarDate = useCallback((date: string) => {
    setSelectedCalendarDate(date);
    setActiveTab("calendar");
  }, []);

  const startTimer = useCallback(() => {
    setTimer((prev) => {
      if (prev.mode === "clock") {
        return { ...prev, mode: "pomodoro", running: true, remainingSec: prev.pomodoroFocusMin * 60 };
      }
      if ((prev.mode === "countdown" || prev.mode === "pomodoro") && prev.remainingSec <= 0) {
        const resetSec =
          prev.mode === "countdown"
            ? prev.countdownTotalSec
            : (prev.pomodoroPhase === "focus"
                ? prev.pomodoroFocusMin
                : prev.pomodoroPhase === "shortBreak"
                ? prev.pomodoroShortMin
                : prev.pomodoroLongMin) * 60;
        return { ...prev, running: true, remainingSec: resetSec };
      }
      return { ...prev, running: true };
    });
  }, []);

  const pauseTimer = useCallback(() => {
    setTimer((prev) => ({ ...prev, running: false }));
  }, []);

  const resetTimer = useCallback(() => {
    setTimer((prev) => {
      if (prev.mode === "stopwatch") {
        return { ...prev, running: false, stopwatchSec: 0, stopwatchLaps: [], elapsedThisRunSec: 0 };
      }
      if (prev.mode === "countdown") {
        return { ...prev, running: false, remainingSec: prev.countdownTotalSec, elapsedThisRunSec: 0 };
      }
      const sec =
        (prev.pomodoroPhase === "focus"
          ? prev.pomodoroFocusMin
          : prev.pomodoroPhase === "shortBreak"
          ? prev.pomodoroShortMin
          : prev.pomodoroLongMin) * 60;
      return { ...prev, running: false, remainingSec: sec, elapsedThisRunSec: 0 };
    });
  }, []);

  const setPomodoroPhase = useCallback((phase: PomodoroPhase) => {
    setTimer((prev) => {
      const sec =
        (phase === "focus"
          ? prev.pomodoroFocusMin
          : phase === "shortBreak"
          ? prev.pomodoroShortMin
          : prev.pomodoroLongMin) * 60;
      return {
        ...prev,
        mode: "pomodoro",
        running: false,
        pomodoroPhase: phase,
        remainingSec: sec,
        elapsedThisRunSec: 0,
      };
    });
  }, []);

  const setPomodoroDurations = useCallback((focusMin: number, shortMin: number, longMin: number) => {
    const f = Math.max(1, Math.min(180, Math.round(focusMin)));
    const s = Math.max(1, Math.min(60, Math.round(shortMin)));
    const l = Math.max(1, Math.min(90, Math.round(longMin)));
    setTimer((prev) => {
      const nextRemaining =
        prev.mode === "pomodoro" && !prev.running
          ? (prev.pomodoroPhase === "focus" ? f : prev.pomodoroPhase === "shortBreak" ? s : l) * 60
          : prev.remainingSec;
      return {
        ...prev,
        pomodoroFocusMin: f,
        pomodoroShortMin: s,
        pomodoroLongMin: l,
        remainingSec: nextRemaining,
      };
    });
  }, []);

  const setCountdownDuration = useCallback((seconds: number) => {
    const clamped = Math.max(10, Math.min(12 * 3600, Math.round(seconds)));
    setTimer((prev) => ({
      ...prev,
      mode: "countdown",
      running: false,
      countdownTotalSec: clamped,
      remainingSec: clamped,
      elapsedThisRunSec: 0,
    }));
  }, []);

  const addStopwatchLap = useCallback(() => {
    setTimer((prev) => ({
      ...prev,
      stopwatchLaps: [prev.stopwatchSec, ...prev.stopwatchLaps].slice(0, 30),
    }));
  }, []);

  const saveCurrentStopwatchSession = useCallback(async () => {
    const secs = timerRef.current.stopwatchSec;
    if (secs < 10) {
      pushToast({ type: "warning", title: "计时不足 10 秒，暂未保存" });
      return;
    }
    try {
      await api.recordFocusSession(
        formatDateISO(),
        "stopwatch",
        timerRef.current.sessionLabel || "正向计时学习",
        secs
      );
      refreshAll();
      pushToast({
        type: "success",
        title: "已保存本次正向计时记录",
        description: `累计 ${Math.floor(secs / 60)} 分 ${secs % 60} 秒已计入今日专注统计`,
      });
      setTimer((prev) => ({ ...prev, running: false, stopwatchSec: 0, stopwatchLaps: [] }));
    } catch (err) {
      pushToast({ type: "error", title: "保存专注记录失败", description: String(err) });
    }
  }, [pushToast, refreshAll]);

  const setSessionLabel = useCallback((label: string) => {
    setTimer((prev) => ({ ...prev, sessionLabel: label }));
  }, []);

  const toggleSoundEnabled = useCallback(() => {
    setTimer((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  }, []);

  const toggleFlipTickSound = useCallback(() => {
    setTimer((prev) => ({ ...prev, flipTickSound: !prev.flipTickSound }));
  }, []);

  const dropTargetDate = activeTab === "calendar" ? selectedCalendarDate : formatDateISO();

  return (
    <WorkbenchContext.Provider
      value={{
        activeTab,
        setActiveTab,
        clockMode: timer.mode,
        setClockMode,
        openClockWithMode,
        theme,
        toggleTheme,
        selectedCalendarDate,
        setSelectedCalendarDate,
        openCalendarDate,
        dataVersion,
        refreshAll,
        dueReviewBadgeCount,
        setDueReviewBadgeCount,
        searchOpen,
        setSearchOpen,
        isDraggingFiles,
        dropTargetDate,
        openFileInSystem,
        revealFileInExplorer,
        ingestFilesToDate,
        pickAndAddFilesToDate,
        toasts,
        pushToast,
        dismissToast,
        timer,
        startTimer,
        pauseTimer,
        resetTimer,
        setPomodoroPhase,
        setPomodoroDurations,
        setCountdownDuration,
        addStopwatchLap,
        saveCurrentStopwatchSession,
        setSessionLabel,
        toggleSoundEnabled,
        toggleFlipTickSound,
      }}
    >
      {children}
    </WorkbenchContext.Provider>
  );
};

export function useWorkbench() {
  const ctx = useContext(WorkbenchContext);
  if (!ctx) throw new Error("useWorkbench must be used inside WorkbenchProvider");
  return ctx;
}
