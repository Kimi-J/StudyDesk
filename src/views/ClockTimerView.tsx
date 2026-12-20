import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  CircleDot,
  Clock,
  CloudRain,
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
  Wind,
} from "lucide-react";
import { FlipCard, FlipSeparator, FLIP_THEMES, type FlipThemeKey } from "../components/FlipDigit";
import { useWorkbench, type PomodoroPhase } from "../context/WorkbenchContext";
import { api, isTauriEnv } from "../lib/backend";
import {
  cn,
  formatChineseDate,
  formatDateISO,
  formatTimerMMSS,
  setAmbientSound,
  type AmbientSoundType,
} from "../lib/utils";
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

const AMBIENT_OPTIONS: { id: AmbientSoundType; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "off", label: "静音", icon: VolumeX },
  { id: "rain", label: "细雨", icon: CloudRain },
  { id: "breeze", label: "林风", icon: Wind },
  { id: "hearth", label: "暖炉", icon: Flame },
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
    theme === "dark" ? "pine" : "sage"
  );
  const [ambient, setAmbient] = useState<AmbientSoundType>("off");
  const [showSettings, setShowSettings] = useState(false);
  const [customMinutes, setCustomMinutes] = useState("30");
  const [recentSessions, setRecentSessions] = useState<FocusSession[]>([]);
  const [motto, setMotto] = useState("保持自己的节拍，好风景都在专注之后。");

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 250);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    setFlipTheme((prev) => {
      if (theme === "dark" && (prev === "sage" || prev === "linen")) return "pine";
      if (theme === "light" && (prev === "pine" || prev === "mist")) return "sage";
      return prev;
    });
  }, [theme]);

  useEffect(() => {
    api.listFocusSessions(formatDateISO(), 8).then(setRecentSessions).catch(() => {});
    api
      .getVaultInfo()
      .then((info) => {
        if (info.dailyMotto) setMotto(info.dailyMotto);
      })
      .catch(() => {});
  }, [dataVersion]);

  const handleAmbientChange = (kind: AmbientSoundType) => {
    setAmbient(kind);
    setAmbientSound(kind);
  };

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
      if (e.key === "Escape" && zenMode) toggleZenMode();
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

  const ghostStageBtn = isLightStage
    ? "border border-[#2f7d63]/18 bg-white/65 text-[#2d4539] hover:bg-white"
    : "border border-white/12 bg-white/[0.05] text-[#d5e3db] hover:bg-white/[0.1]";

  const stageContent = (
    <div
      className={cn(
        "relative flex flex-col justify-between transition-colors duration-300",
        tStyle.stageBg,
        zenMode
          ? "fixed inset-0 z-50 p-8 sm:p-12"
          : "min-h-[565px] shrink-0 rounded-xl border border-[var(--border-hairline)] p-5 shadow-xs sm:p-7"
      )}
    >
      {/* Top Bar */}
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
                  active ? "font-semibold opacity-100" : "opacity-55 hover:opacity-85"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                {active && (
                  <motion.div
                    layoutId="clock-mode-sage-line"
                    transition={{ type: "spring", stiffness: 440, damping: 36 }}
                    style={{ backgroundColor: tStyle.accentColor }}
                    className="absolute inset-x-0 -bottom-[15px] h-[2px] rounded-full"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Right Controls: Ambient Soundscape + Healing Themes + Zen */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Ambient White Noise Pill */}
          <div
            className={cn(
              "inline-flex items-center gap-0.5 rounded-lg p-0.5 text-[11px]",
              isLightStage ? "bg-white/70 ring-1 ring-black/8" : "bg-white/[0.06] ring-1 ring-white/10"
            )}
          >
            {AMBIENT_OPTIONS.map((opt) => {
              const OIcon = opt.icon;
              const active = ambient === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleAmbientChange(opt.id)}
                  title={`专注白噪音：${opt.label}`}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md px-2 py-1 transition-all",
                    active
                      ? isLightStage
                        ? "bg-[#2f7d63] font-medium text-white shadow-2xs"
                        : "bg-[#5cb796] font-medium text-[#0e1714]"
                      : "opacity-65 hover:opacity-100"
                  )}
                >
                  <OIcon className="h-3 w-3" />
                  <span className="hidden md:inline">{opt.label}</span>
                </button>
              );
            })}
          </div>

          {/* 4 Healing Theme Swatches */}
          <div
            className={cn(
              "flex items-center gap-1.5 rounded-lg px-2 py-1.5",
              isLightStage ? "bg-white/70 ring-1 ring-black/8" : "bg-white/[0.06] ring-1 ring-white/10"
            )}
          >
            {(Object.keys(FLIP_THEMES) as FlipThemeKey[]).map((key) => (
              <button
                key={key}
                type="button"
                title={`表盘氛围：${FLIP_THEMES[key].name}`}
                onClick={() => setFlipTheme(key)}
                className={cn(
                  "h-3.5 w-3.5 rounded-full border border-current/25 transition-transform hover:scale-110",
                  FLIP_THEMES[key].swatch,
                  flipTheme === key
                    ? "scale-110 ring-1.5 ring-current ring-offset-1 ring-offset-transparent"
                    : "opacity-70"
                )}
              />
            ))}
          </div>

          {clockMode !== "clock" && (
            <button
              type="button"
              onClick={() => setTimerVisualStyle((s) => (s === "flip" ? "ring" : "flip"))}
              className={cn("inline-flex h-7.5 items-center gap-1.5 rounded-lg px-2.5 text-xs", ghostStageBtn)}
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
            title={timer.soundEnabled ? "风铃完成提示音已开" : "提示音已关"}
            className={cn("flex h-7.5 w-7.5 items-center justify-center rounded-lg", ghostStageBtn)}
          >
            {timer.soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5 opacity-55" />}
          </button>

          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            title="时钟参数设置"
            className={cn("flex h-7.5 w-7.5 items-center justify-center rounded-lg", ghostStageBtn)}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={toggleZenMode}
            title={zenMode ? "退出沉浸全屏 (ESC)" : "沉浸式全屏书桌时钟"}
            className={cn("inline-flex h-7.5 items-center gap-1.5 rounded-lg px-2.5 text-xs", ghostStageBtn)}
          >
            {zenMode ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{zenMode ? "退出全屏" : "全屏"}</span>
          </button>
        </div>
      </div>

      {/* Inline Settings */}
      <AnimatePresence initial={false}>
        {showSettings && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.16 }}
            className="overflow-hidden"
          >
            <div className="mt-3.5 flex flex-wrap items-center gap-5 rounded-lg border border-current/12 bg-white/40 px-4 py-3 text-xs dark:bg-black/15">
              <label className="flex cursor-pointer items-center gap-1.5">
                <input type="checkbox" checked={use12Hour} onChange={(e) => setUse12Hour(e.target.checked)} className="accent-[#2f7d63]" />
                12 小时制
              </label>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input type="checkbox" checked={showSeconds} onChange={(e) => setShowSeconds(e.target.checked)} className="accent-[#2f7d63]" />
                显示秒数翻页
              </label>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input type="checkbox" checked={timer.flipTickSound} onChange={toggleFlipTickSound} className="accent-[#2f7d63]" />
                翻页机械轻响
              </label>

              <div className="flex items-center gap-2 border-l border-current/15 pl-4">
                <span className="opacity-70">番茄(分)</span>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={timer.pomodoroFocusMin}
                  onChange={(e) => setPomodoroDurations(Number(e.target.value) || 25, timer.pomodoroShortMin, timer.pomodoroLongMin)}
                  className="w-12 rounded border border-current/20 bg-transparent px-1.5 py-0.5 text-center font-mono tabular-nums outline-none"
                />
                <span className="opacity-70">短休</span>
                <input
                  type="number"
                  min={1}
                  max={45}
                  value={timer.pomodoroShortMin}
                  onChange={(e) => setPomodoroDurations(timer.pomodoroFocusMin, Number(e.target.value) || 5, timer.pomodoroLongMin)}
                  className="w-11 rounded border border-current/20 bg-transparent px-1.5 py-0.5 text-center font-mono tabular-nums outline-none"
                />
                <span className="opacity-70">长休</span>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={timer.pomodoroLongMin}
                  onChange={(e) => setPomodoroDurations(timer.pomodoroFocusMin, timer.pomodoroShortMin, Number(e.target.value) || 15)}
                  className="w-11 rounded border border-current/20 bg-transparent px-1.5 py-0.5 text-center font-mono tabular-nums outline-none"
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Center Stage */}
      <div className="my-auto flex flex-col items-center justify-center py-5">
        <AnimatePresence mode="wait">
          {clockMode === "clock" ? (
            <motion.div
              key="mode-clock"
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col items-center"
            >
              <div className="mb-6 flex items-center gap-2.5 text-xs font-medium opacity-75">
                <span>{formatChineseDate(formatDateISO(now))}</span>
                {use12Hour && (
                  <span className="rounded-md border border-current/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold">
                    {clockDigits.ampm}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 sm:gap-3.5">
                <FlipCard value={clockDigits.hours} label="HOURS" themeKey={flipTheme} size={zenMode ? "xl" : "lg"} enableTickSound={timer.flipTickSound} />
                <FlipSeparator active={clockDigits.colonLit} themeKey={flipTheme} />
                <FlipCard value={clockDigits.minutes} label="MINUTES" themeKey={flipTheme} size={zenMode ? "xl" : "lg"} enableTickSound={timer.flipTickSound} />
                {showSeconds && (
                  <>
                    <FlipSeparator active={clockDigits.colonLit} themeKey={flipTheme} />
                    <FlipCard value={clockDigits.seconds} label="SECONDS" themeKey={flipTheme} size={zenMode ? "xl" : "lg"} enableTickSound={timer.flipTickSound} />
                  </>
                )}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key={`mode-timer-${clockMode}-${timerVisualStyle}`}
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col items-center"
            >
              {clockMode === "pomodoro" && (
                <div className="mb-5 flex items-center gap-2">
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
                        style={active ? { backgroundColor: tStyle.accentColor, color: isLightStage ? "#ffffff" : "#0e1714" } : undefined}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all",
                          !active && ghostStageBtn
                        )}
                      >
                        <PIcon className="h-3 w-3" />
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {clockMode === "countdown" && !timer.running && (
                <div className="mb-5 flex flex-wrap items-center justify-center gap-1.5">
                  {COUNTDOWN_PRESETS.map((preset) => {
                    const active = timer.countdownTotalSec === preset.sec;
                    return (
                      <button
                        key={preset.sec}
                        type="button"
                        onClick={() => setCountdownDuration(preset.sec)}
                        style={active ? { backgroundColor: tStyle.accentColor, color: isLightStage ? "#ffffff" : "#0e1714" } : undefined}
                        className={cn("rounded-lg px-2.5 py-1 font-mono text-xs transition-all", !active && ghostStageBtn)}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                  <div className="ml-1 inline-flex items-center gap-1 rounded-lg border border-current/15 px-2 py-0.5 text-xs">
                    <input
                      type="number"
                      min={1}
                      max={600}
                      value={customMinutes}
                      onChange={(e) => setCustomMinutes(e.target.value)}
                      className="w-10 bg-transparent text-center font-mono tabular-nums outline-none"
                    />
                    <span className="opacity-65">分</span>
                    <button
                      type="button"
                      onClick={() => setCountdownDuration((Number(customMinutes) || 25) * 60)}
                      className="rounded px-1.5 py-0.5 text-[11px] font-semibold underline underline-offset-2"
                    >
                      设定
                    </button>
                  </div>
                </div>
              )}

              {timerVisualStyle === "flip" ? (
                <div className="flex items-center gap-2 sm:gap-3.5">
                  {Number(timerDigits.hours) > 0 && (
                    <>
                      <FlipCard value={timerDigits.hours} label="HOURS" themeKey={flipTheme} size={zenMode ? "xl" : "lg"} enableTickSound={timer.flipTickSound} />
                      <FlipSeparator active={timer.running} themeKey={flipTheme} />
                    </>
                  )}
                  <FlipCard value={timerDigits.minutes} label="MINUTES" themeKey={flipTheme} size={zenMode ? "xl" : "lg"} enableTickSound={timer.flipTickSound} />
                  <FlipSeparator active={timer.running} themeKey={flipTheme} />
                  <FlipCard value={timerDigits.seconds} label="SECONDS" themeKey={flipTheme} size={zenMode ? "xl" : "lg"} enableTickSound={timer.flipTickSound} />
                </div>
              ) : (
                <div className="relative flex items-center justify-center">
                  <svg width={ringRadius * 2 + 28} height={ringRadius * 2 + 28} className="-rotate-90">
                    <circle
                      cx={ringRadius + 14}
                      cy={ringRadius + 14}
                      r={ringRadius}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      className="opacity-12"
                    />
                    <circle
                      cx={ringRadius + 14}
                      cy={ringRadius + 14}
                      r={ringRadius}
                      fill="none"
                      stroke={tStyle.accentColor}
                      strokeWidth="5"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringDashOffset}
                      style={{ transition: "stroke-dashoffset 0.55s cubic-bezier(0.16, 1, 0.3, 1)" }}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <div className="font-mono text-[10px] tracking-[0.24em] uppercase opacity-55">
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
                    <div className="mt-2 text-xs opacity-65">{timer.sessionLabel || "专注学习"}</div>
                  </div>
                </div>
              )}

              {/* Topic & Action Buttons */}
              <div className="mt-5 flex flex-col items-center gap-3">
                <input
                  value={timer.sessionLabel}
                  onChange={(e) => setSessionLabel(e.target.value)}
                  placeholder="写下这段专注的主题..."
                  className={cn(
                    "w-64 rounded-lg border px-3 py-1.5 text-center text-xs outline-none transition-colors",
                    isLightStage
                      ? "border-[#2f7d63]/20 bg-white/75 text-[#1d2b24] focus:border-[#2f7d63] focus:bg-white"
                      : "border-white/14 bg-white/[0.06] text-[#eaf1ec] placeholder:text-white/40 focus:border-[#5cb796]"
                  )}
                />

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={timer.running ? pauseTimer : startTimer}
                    style={{
                      backgroundColor: timer.running ? "#c57835" : tStyle.accentColor,
                      color: isLightStage || timer.running ? "#ffffff" : "#0e1714",
                    }}
                    className="inline-flex h-9.5 items-center gap-2 rounded-lg px-6 text-xs font-semibold shadow-xs transition-transform hover:opacity-92 active:scale-[0.98]"
                  >
                    {timer.running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    <span>{timer.running ? "暂停歇息" : "开始专注"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={resetTimer}
                    title="重置计时器"
                    className={cn("flex h-9.5 w-9.5 items-center justify-center rounded-lg", ghostStageBtn)}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>

                  {clockMode === "stopwatch" && (
                    <>
                      <button
                        type="button"
                        onClick={addStopwatchLap}
                        disabled={!timer.running}
                        className={cn("inline-flex h-9.5 items-center gap-1.5 rounded-lg px-3 text-xs disabled:opacity-40", ghostStageBtn)}
                      >
                        <Flag className="h-3.5 w-3.5" />
                        计次
                      </button>
                      <button
                        type="button"
                        onClick={saveCurrentStopwatchSession}
                        disabled={timer.stopwatchSec < 10}
                        className="btn-sage inline-flex h-9.5 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold disabled:opacity-40"
                      >
                        <Save className="h-3.5 w-3.5" />
                        保存记录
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
          <span>今日专注 {todayTotalFocusMin} 分钟</span>
          {timer.pomodoroCompletedRounds > 0 && <span>番茄 ×{timer.pomodoroCompletedRounds}</span>}
        </div>
      </div>
    </div>
  );

  if (zenMode) return stageContent;

  return (
    <div className="flex h-full flex-col gap-5 overflow-y-auto px-6 py-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-[1380px] flex-col gap-5">
        {stageContent}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="studio-panel rounded-xl p-4.5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">今日专注足迹</h3>
              <span className="rounded-md bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent)] tabular-nums">
                累计 {todayTotalFocusMin} 分钟
              </span>
            </div>
            {recentSessions.length === 0 ? (
              <p className="py-5 text-center text-xs text-[var(--text-muted)]">
                完成一轮番茄或倒计时后，系统会安静记录并同步到日历档案。
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)]">
                {recentSessions.slice(0, 5).map((s) => (
                  <div key={s.id} className="flex items-center justify-between py-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                      <span className="font-medium text-[var(--text-primary)]">{s.label}</span>
                      <span className="rounded-md bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                        {s.mode === "pomodoro" ? "番茄" : s.mode === "countdown" ? "倒计时" : "正向"}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                      <span className="font-semibold text-[var(--accent)]">
                        {Math.max(1, Math.round(s.durationSeconds / 60))} 分
                      </span>
                      <span>{s.completedAt.slice(11, 16)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="studio-panel rounded-xl p-4.5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                {clockMode === "stopwatch" && timer.stopwatchLaps.length > 0 ? "正向计次分段" : "沉浸专注小贴士"}
              </h3>
              <span className="text-[11px] text-[var(--text-muted)]">切页保持计时不中断</span>
            </div>
            {clockMode === "stopwatch" && timer.stopwatchLaps.length > 0 ? (
              <div className="max-h-36 divide-y divide-[var(--border-hairline)] overflow-y-auto">
                {timer.stopwatchLaps.map((lapSec, idx) => {
                  const d = formatTimerMMSS(lapSec);
                  return (
                    <div key={`${lapSec}-${idx}`} className="flex items-center justify-between py-1.5 font-mono text-xs tabular-nums">
                      <span className="text-[var(--text-muted)]">第 {timer.stopwatchLaps.length - idx} 段</span>
                      <span className="font-medium text-[var(--text-primary)]">
                        {d.hours}:{d.minutes}:{d.seconds}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                <p>· 顶部内置「细雨 / 林风 / 暖炉」轻柔白噪音，配合晨露青瓷翻页时钟瞬间进入心流。</p>
                <p>· 点击右上角「全屏」进入无干扰书桌模式，按 ESC 即可优雅退出。</p>
                <p>· 计时进行时可自由查阅日历或打开文档，侧边栏会温柔保留实时倒计时。</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
