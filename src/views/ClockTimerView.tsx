import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  CircleDot,
  Clock,
  Coffee,
  Flag,
  Flame,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Timer,
  Volume2,
  VolumeX,
  Watch,
} from "lucide-react";
import { FlipCard, FlipSeparator, FLIP_THEMES, type FlipThemeKey } from "../components/FlipDigit";
import { useWorkbench, type PomodoroPhase } from "../context/WorkbenchContext";
import { api, isTauriEnv } from "../lib/backend";
import { cn, formatChineseDate, formatDateISO, formatTimerMMSS } from "../lib/utils";
import type { ClockMode, FocusSession } from "../types";

const MODE_TABS: { id: ClockMode; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "clock", label: "翻页时钟", icon: Clock },
  { id: "pomodoro", label: "番茄专注", icon: Flame },
  { id: "countdown", label: "倒计时", icon: Timer },
  { id: "stopwatch", label: "正向计时", icon: Watch },
];

const COUNTDOWN_PRESETS = [
  { label: "10m", sec: 10 * 60 },
  { label: "15m", sec: 15 * 60 },
  { label: "25m", sec: 25 * 60 },
  { label: "45m", sec: 45 * 60 },
  { label: "60m", sec: 60 * 60 },
  { label: "90m", sec: 90 * 60 },
];

export const ClockTimerView: React.FC = () => {
  const {
    clockMode,
    setClockMode,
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
    dataVersion,
    theme,
  } = useWorkbench();

  const [now, setNow] = useState(() => new Date());
  const [use12Hour, setUse12Hour] = useState(false);
  const [showSeconds, setShowSeconds] = useState(true);
  const [zenMode, setZenMode] = useState(false);
  const [timerVisualStyle, setTimerVisualStyle] = useState<"flip" | "ring">("flip");
  const [flipTheme, setFlipTheme] = useState<FlipThemeKey>(() =>
    theme === "dark" ? "obsidian" : "paper"
  );
  const [showSettings, setShowSettings] = useState(false);
  const [customMinutes, setCustomMinutes] = useState("30");
  const [recentSessions, setRecentSessions] = useState<FocusSession[]>([]);
  const [motto, setMotto] = useState("日拱一卒，功不唐捐；慢即是快，久久为功。");

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 250);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    api.listFocusSessions(formatDateISO(), 8).then(setRecentSessions).catch(() => {});
    api
      .getVaultInfo()
      .then((info) => {
        if (info.dailyMotto) setMotto(info.dailyMotto);
      })
      .catch(() => {});
  }, [dataVersion]);

  const toggleZenMode = async () => {
    const next = !zenMode;
    setZenMode(next);
    if (isTauriEnv()) {
      try {
        await getCurrentWindow().setFullscreen(next);
      } catch {
        // Ignore
      }
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && zenMode) {
        toggleZenMode();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zenMode]);

  const clockDigits = useMemo(() => {
    let h = now.getHours();
    const ampm = h >= 12 ? "PM" : "AM";
    if (use12Hour) h = h % 12 || 12;
    return {
      hours: String(h).padStart(2, "0"),
      minutes: String(now.getMinutes()).padStart(2, "0"),
      seconds: String(now.getSeconds()).padStart(2, "0"),
      ampm,
      colonLit: now.getSeconds() % 2 === 0,
    };
  }, [now, use12Hour]);

  const activeTimerSec = clockMode === "stopwatch" ? timer.stopwatchSec : timer.remainingSec;
  const timerDigits = useMemo(() => formatTimerMMSS(activeTimerSec), [activeTimerSec]);

  const totalDurationSec = useMemo(() => {
    if (clockMode === "pomodoro") {
      return (
        (timer.pomodoroPhase === "focus"
          ? timer.pomodoroFocusMin
          : timer.pomodoroPhase === "shortBreak"
          ? timer.pomodoroShortMin
          : timer.pomodoroLongMin) * 60
      );
    }
    if (clockMode === "countdown") return Math.max(1, timer.countdownTotalSec);
    return 1;
  }, [clockMode, timer]);

  const progressRatio = useMemo(() => {
    if (clockMode === "stopwatch") return (timer.stopwatchSec % 60) / 60;
    return Math.max(0, Math.min(1, 1 - timer.remainingSec / totalDurationSec));
  }, [clockMode, timer.remainingSec, timer.stopwatchSec, totalDurationSec]);

  const tStyle = FLIP_THEMES[flipTheme];
  const isLightStage = tStyle.isLight;
  const todayTotalFocusMin = Math.floor(
    recentSessions.reduce((acc, s) => acc + s.durationSeconds, 0) / 60
  );

  const ringRadius = zenMode ? 164 : 116;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - progressRatio);

  const primaryStageBtn = isLightStage
    ? "bg-[#18181B] text-white hover:bg-[#27272A]"
    : "bg-[#EDEDEE] text-[#111214] hover:bg-white";

  const ghostStageBtn = isLightStage
    ? "border border-black/10 text-zinc-700 hover:bg-black/[0.05]"
    : "border border-white/10 text-zinc-300 hover:bg-white/[0.06]";

  const stageContent = (
    <div
      className={cn(
        "relative flex flex-col justify-between transition-colors duration-300",
        tStyle.stageBg,
        zenMode
          ? "fixed inset-0 z-50 p-8 sm:p-12"
          : "min-h-[560px] shrink-0 rounded-lg border border-[var(--border-hairline)] p-5 sm:p-7"
      )}
    >
      {/* Top Bar: Quiet Hairline Mode Tabs + Minimal Instrument Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-current/10 pb-3.5">
        <div className="flex items-center gap-5">
          {MODE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = clockMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setClockMode(tab.id)}
                className={cn(
                  "relative inline-flex items-center gap-1.5 pb-1 text-xs transition-opacity",
                  active ? "font-semibold opacity-100" : "opacity-50 hover:opacity-80"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                {active && (
                  <motion.div
                    layoutId="clock-mode-line"
                    transition={{ type: "spring", stiffness: 480, damping: 38 }}
                    className="absolute inset-x-0 -bottom-[15px] h-[1.5px] bg-current"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2">
          {/* 4 Matte Swatches */}
          <div className="flex items-center gap-1.5 rounded-md border border-current/10 px-2 py-1.5">
            {(Object.keys(FLIP_THEMES) as FlipThemeKey[]).map((key) => (
              <button
                key={key}
                type="button"
                title={`表盘材质：${FLIP_THEMES[key].name}`}
                onClick={() => setFlipTheme(key)}
                className={cn(
                  "h-3.5 w-3.5 rounded-full border border-current/25 transition-transform hover:scale-110",
                  FLIP_THEMES[key].swatch,
                  flipTheme === key ? "scale-110 ring-1 ring-current ring-offset-1 ring-offset-transparent" : "opacity-65"
                )}
              />
            ))}
          </div>

          {clockMode !== "clock" && (
            <button
              type="button"
              onClick={() => setTimerVisualStyle((s) => (s === "flip" ? "ring" : "flip"))}
              title={timerVisualStyle === "flip" ? "切换为表盘圆环" : "切换为机械翻页"}
              className={cn("inline-flex h-7.5 items-center gap-1.5 rounded-md px-2.5 text-xs", ghostStageBtn)}
            >
              {timerVisualStyle === "flip" ? (
                <>
                  <CircleDot className="h-3.5 w-3.5" />
                  <span>圆环</span>
                </>
              ) : (
                <>
                  <LayoutGrid className="h-3.5 w-3.5" />
                  <span>翻页</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={toggleSoundEnabled}
            title={timer.soundEnabled ? "提示音已开启" : "已静音"}
            className={cn("flex h-7.5 w-7.5 items-center justify-center rounded-md", ghostStageBtn)}
          >
            {timer.soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5 opacity-55" />}
          </button>

          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            title="时钟参数设置"
            className={cn(
              "flex h-7.5 w-7.5 items-center justify-center rounded-md",
              showSettings ? primaryStageBtn : ghostStageBtn
            )}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={toggleZenMode}
            title={zenMode ? "退出全屏 (ESC)" : "沉浸全屏"}
            className={cn("inline-flex h-7.5 items-center gap-1.5 rounded-md px-2.5 text-xs", ghostStageBtn)}
          >
            {zenMode ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{zenMode ? "退出全屏" : "全屏"}</span>
          </button>
        </div>
      </div>

      {/* Collapsible Inline Settings */}
      <AnimatePresence initial={false}>
        {showSettings && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.16 }}
            className="overflow-hidden"
          >
            <div className="mt-3.5 flex flex-wrap items-center gap-5 rounded-md border border-current/12 px-4 py-3 text-xs">
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={use12Hour}
                  onChange={(e) => setUse12Hour(e.target.checked)}
                  className="accent-current"
                />
                12 小时制
              </label>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={showSeconds}
                  onChange={(e) => setShowSeconds(e.target.checked)}
                  className="accent-current"
                />
                显示秒数
              </label>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={timer.flipTickSound}
                  onChange={toggleFlipTickSound}
                  className="accent-current"
                />
                机械滴答声
              </label>

              <div className="flex items-center gap-2 border-l border-current/15 pl-4">
                <span className="opacity-65">番茄(分)</span>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={timer.pomodoroFocusMin}
                  onChange={(e) =>
                    setPomodoroDurations(
                      Number(e.target.value) || 25,
                      timer.pomodoroShortMin,
                      timer.pomodoroLongMin
                    )
                  }
                  className="w-12 rounded border border-current/20 bg-transparent px-1.5 py-0.5 text-center font-mono tabular-nums outline-none"
                />
                <span className="opacity-65">短休</span>
                <input
                  type="number"
                  min={1}
                  max={45}
                  value={timer.pomodoroShortMin}
                  onChange={(e) =>
                    setPomodoroDurations(
                      timer.pomodoroFocusMin,
                      Number(e.target.value) || 5,
                      timer.pomodoroLongMin
                    )
                  }
                  className="w-11 rounded border border-current/20 bg-transparent px-1.5 py-0.5 text-center font-mono tabular-nums outline-none"
                />
                <span className="opacity-65">长休</span>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={timer.pomodoroLongMin}
                  onChange={(e) =>
                    setPomodoroDurations(
                      timer.pomodoroFocusMin,
                      timer.pomodoroShortMin,
                      Number(e.target.value) || 15
                    )
                  }
                  className="w-11 rounded border border-current/20 bg-transparent px-1.5 py-0.5 text-center font-mono tabular-nums outline-none"
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Center Display Stage */}
      <div className="my-auto flex flex-col items-center justify-center py-5">
        <AnimatePresence mode="wait">
          {clockMode === "clock" ? (
            <motion.div
              key="mode-clock"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col items-center"
            >
              <div className="mb-6 flex items-center gap-2.5 font-mono text-xs opacity-75">
                <span>{formatChineseDate(formatDateISO(now))}</span>
                {use12Hour && (
                  <span className="rounded border border-current/20 px-1.5 py-0.5 text-[10px] font-semibold">
                    {clockDigits.ampm}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 sm:gap-3.5">
                <FlipCard
                  value={clockDigits.hours}
                  label="HOURS"
                  themeKey={flipTheme}
                  size={zenMode ? "xl" : "lg"}
                  enableTickSound={timer.flipTickSound}
                />
                <FlipSeparator active={clockDigits.colonLit} themeKey={flipTheme} />
                <FlipCard
                  value={clockDigits.minutes}
                  label="MINUTES"
                  themeKey={flipTheme}
                  size={zenMode ? "xl" : "lg"}
                  enableTickSound={timer.flipTickSound}
                />
                {showSeconds && (
                  <>
                    <FlipSeparator active={clockDigits.colonLit} themeKey={flipTheme} />
                    <FlipCard
                      value={clockDigits.seconds}
                      label="SECONDS"
                      themeKey={flipTheme}
                      size={zenMode ? "xl" : "lg"}
                      enableTickSound={timer.flipTickSound}
                    />
                  </>
                )}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key={`mode-timer-${clockMode}-${timerVisualStyle}`}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col items-center"
            >
              {/* Pomodoro Phase Selector */}
              {clockMode === "pomodoro" && (
                <div className="mb-5 flex items-center gap-1.5">
                  {(
                    [
                      { id: "focus", label: `专注 ${timer.pomodoroFocusMin}m`, icon: Flame },
                      { id: "shortBreak", label: `短休 ${timer.pomodoroShortMin}m`, icon: Coffee },
                      { id: "longBreak", label: `长休 ${timer.pomodoroLongMin}m`, icon: Coffee },
                    ] as { id: PomodoroPhase; label: string; icon: React.ComponentType<{ className?: string }> }[]
                  ).map((p) => {
                    const PIcon = p.icon;
                    const active = timer.pomodoroPhase === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setPomodoroPhase(p.id)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                          active ? primaryStageBtn : ghostStageBtn
                        )}
                      >
                        <PIcon className="h-3 w-3" />
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Countdown Presets */}
              {clockMode === "countdown" && !timer.running && (
                <div className="mb-5 flex flex-wrap items-center justify-center gap-1.5">
                  {COUNTDOWN_PRESETS.map((preset) => (
                    <button
                      key={preset.sec}
                      type="button"
                      onClick={() => setCountdownDuration(preset.sec)}
                      className={cn(
                        "rounded-md px-2.5 py-1 font-mono text-xs transition-colors",
                        timer.countdownTotalSec === preset.sec ? primaryStageBtn : ghostStageBtn
                      )}
                    >
                      {preset.label}
                    </button>
                  ))}
                  <div className="ml-1 inline-flex items-center gap-1 rounded-md border border-current/15 px-2 py-0.5 text-xs">
                    <input
                      type="number"
                      min={1}
                      max={600}
                      value={customMinutes}
                      onChange={(e) => setCustomMinutes(e.target.value)}
                      className="w-10 bg-transparent text-center font-mono tabular-nums outline-none"
                    />
                    <span className="opacity-55">分</span>
                    <button
                      type="button"
                      onClick={() => setCountdownDuration((Number(customMinutes) || 25) * 60)}
                      className="rounded px-1.5 py-0.5 text-[11px] font-medium underline underline-offset-2 opacity-80 hover:opacity-100"
                    >
                      设定
                    </button>
                  </div>
                </div>
              )}

              {/* Timer Face: Precision Flip OR Precision Chronograph Ring */}
              {timerVisualStyle === "flip" ? (
                <div className="flex items-center gap-2 sm:gap-3.5">
                  {Number(timerDigits.hours) > 0 && (
                    <>
                      <FlipCard
                        value={timerDigits.hours}
                        label="HOURS"
                        themeKey={flipTheme}
                        size={zenMode ? "xl" : "lg"}
                        enableTickSound={timer.flipTickSound}
                      />
                      <FlipSeparator active={timer.running} themeKey={flipTheme} />
                    </>
                  )}
                  <FlipCard
                    value={timerDigits.minutes}
                    label="MINUTES"
                    themeKey={flipTheme}
                    size={zenMode ? "xl" : "lg"}
                    enableTickSound={timer.flipTickSound}
                  />
                  <FlipSeparator active={timer.running} themeKey={flipTheme} />
                  <FlipCard
                    value={timerDigits.seconds}
                    label="SECONDS"
                    themeKey={flipTheme}
                    size={zenMode ? "xl" : "lg"}
                    enableTickSound={timer.flipTickSound}
                  />
                </div>
              ) : (
                <div className="relative flex items-center justify-center">
                  <svg
                    width={ringRadius * 2 + 24}
                    height={ringRadius * 2 + 24}
                    className="-rotate-90"
                  >
                    <circle
                      cx={ringRadius + 12}
                      cy={ringRadius + 12}
                      r={ringRadius}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      className="opacity-15"
                    />
                    <circle
                      cx={ringRadius + 12}
                      cy={ringRadius + 12}
                      r={ringRadius}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="butt"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringDashOffset}
                      style={{ transition: "stroke-dashoffset 0.55s cubic-bezier(0.16, 1, 0.3, 1)" }}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <div className="font-mono text-[10px] tracking-[0.26em] uppercase opacity-45">
                      {clockMode === "pomodoro"
                        ? timer.pomodoroPhase === "focus"
                          ? "FOCUS"
                          : "BREAK"
                        : clockMode === "countdown"
                        ? "COUNTDOWN"
                        : "STOPWATCH"}
                    </div>
                    <div className="mt-1 font-mono text-5xl font-semibold tracking-tight tabular-nums">
                      {Number(timerDigits.hours) > 0 ? `${timerDigits.hours}:` : ""}
                      {timerDigits.minutes}:{timerDigits.seconds}
                    </div>
                    <div className="mt-2 text-xs opacity-55">{timer.sessionLabel || "专注学习"}</div>
                  </div>
                </div>
              )}

              {/* Label + Controls */}
              <div className="mt-5 flex flex-col items-center gap-3">
                <input
                  value={timer.sessionLabel}
                  onChange={(e) => setSessionLabel(e.target.value)}
                  placeholder="输入专注主题..."
                  className="w-64 rounded-md border border-current/15 bg-transparent px-3 py-1.5 text-center text-xs outline-none placeholder:opacity-45 focus:border-current/40"
                />

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={timer.running ? pauseTimer : startTimer}
                    className={cn(
                      "inline-flex h-9 items-center gap-2 rounded-md px-6 text-xs font-semibold transition-all active:scale-[0.98]",
                      primaryStageBtn
                    )}
                  >
                    {timer.running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    <span>{timer.running ? "暂停" : "开始专注"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={resetTimer}
                    title="重置"
                    className={cn(
                      "flex h-9 w-9 items-center justify-center rounded-md transition-colors",
                      ghostStageBtn
                    )}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>

                  {clockMode === "stopwatch" && (
                    <>
                      <button
                        type="button"
                        onClick={addStopwatchLap}
                        disabled={!timer.running}
                        className={cn(
                          "inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-xs disabled:opacity-35",
                          ghostStageBtn
                        )}
                      >
                        <Flag className="h-3.5 w-3.5" />
                        计次
                      </button>
                      <button
                        type="button"
                        onClick={saveCurrentStopwatchSession}
                        disabled={timer.stopwatchSec < 10}
                        className={cn(
                          "inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-xs font-medium disabled:opacity-35",
                          primaryStageBtn
                        )}
                      >
                        <Save className="h-3.5 w-3.5" />
                        保存
                      </button>
                    </>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Footer Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-current/10 pt-3 text-[11px] opacity-70">
        <span className="truncate">{motto}</span>
        <div className="flex items-center gap-4 font-mono tabular-nums">
          <span>今日专注 {todayTotalFocusMin}m</span>
          {timer.pomodoroCompletedRounds > 0 && <span>番茄 ×{timer.pomodoroCompletedRounds}</span>}
        </div>
      </div>
    </div>
  );

  if (zenMode) return stageContent;

  return (
    <div className="flex h-full flex-col gap-5 overflow-y-auto px-6 py-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-[1360px] flex-col gap-5">
        {stageContent}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="studio-panel rounded-lg p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">今日专注记录</h3>
              <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                累计 {todayTotalFocusMin} 分钟
              </span>
            </div>
            {recentSessions.length === 0 ? (
              <p className="py-5 text-center text-xs text-[var(--text-muted)]">
                完成番茄专注或倒计时后，自动写入本地 SQLite 并同步至日历。
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)]">
                {recentSessions.slice(0, 5).map((s) => (
                  <div key={s.id} className="flex items-center justify-between py-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-[var(--text-primary)]">{s.label}</span>
                      <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.2 text-[10px] text-[var(--text-muted)]">
                        {s.mode === "pomodoro" ? "番茄" : s.mode === "countdown" ? "倒计时" : "正向"}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                      <span className="font-medium text-[var(--text-primary)]">
                        {Math.max(1, Math.round(s.durationSeconds / 60))}m
                      </span>
                      <span>{s.completedAt.slice(11, 16)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="studio-panel rounded-lg p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                {clockMode === "stopwatch" && timer.stopwatchLaps.length > 0 ? "计次分段" : "使用说明"}
              </h3>
              <span className="text-[11px] text-[var(--text-muted)]">后台切页持续计时</span>
            </div>
            {clockMode === "stopwatch" && timer.stopwatchLaps.length > 0 ? (
              <div className="max-h-36 divide-y divide-[var(--border-hairline)] overflow-y-auto">
                {timer.stopwatchLaps.map((lapSec, idx) => {
                  const d = formatTimerMMSS(lapSec);
                  return (
                    <div key={`${lapSec}-${idx}`} className="flex items-center justify-between py-1.5 font-mono text-xs tabular-nums">
                      <span className="text-[var(--text-muted)]">#{timer.stopwatchLaps.length - idx}</span>
                      <span className="font-medium text-[var(--text-primary)]">
                        {d.hours}:{d.minutes}:{d.seconds}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                <p>· 点击右上角「全屏」进入无干扰沉浸式书桌翻页时钟，按 ESC 退出。</p>
                <p>· 计时进行中切换至首页、日历或复习中心均不中断，侧边栏实时显示倒计时。</p>
                <p>· 四套低饱和哑光材质表盘自由切换，长时间凝视不刺眼。</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
