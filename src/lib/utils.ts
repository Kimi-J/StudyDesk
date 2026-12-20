import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDateISO(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseDateISO(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDaysISO(iso: string, days: number): string {
  const d = parseDateISO(iso);
  d.setDate(d.getDate() + days);
  return formatDateISO(d);
}

export function diffDaysISO(fromISO: string, toISO: string): number {
  const a = parseDateISO(fromISO);
  const b = parseDateISO(toISO);
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

export function formatChineseDate(iso: string): string {
  const d = parseDateISO(iso);
  const weekdays = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 · ${weekdays[d.getDay()]}`;
}

export function formatShortDate(iso: string): string {
  const [, m, d] = iso.split("-");
  return `${Number(m)}月${Number(d)}日`;
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, idx);
  return `${val >= 100 || idx === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
}

export function formatDurationCompact(minutes: number): string {
  if (minutes < 60) return `${minutes} 分钟`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h} 小时 ${m} 分` : `${h} 小时`;
}

export function formatTimerMMSS(totalSeconds: number): { hours: string; minutes: string; seconds: string } {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return {
    hours: String(h).padStart(2, "0"),
    minutes: String(m).padStart(2, "0"),
    seconds: String(s).padStart(2, "0"),
  };
}

export function getGreeting(hour: number = new Date().getHours()): { title: string; subtitle: string } {
  if (hour < 6) return { title: "夜深了，注意休息", subtitle: "静谧时刻，整理思绪与明日计划" };
  if (hour < 9) return { title: "早安，开启高效一天", subtitle: "趁清晨头脑最清晰，推进核心学习任务" };
  if (hour < 12) return { title: "上午好，专注当下", subtitle: "保持节奏，今日资料将在 15 天后自动提醒复习" };
  if (hour < 14) return { title: "午安，小憩片刻", subtitle: "劳逸结合，给大脑留出巩固记忆的间隙" };
  if (hour < 18) return { title: "下午好，稳步推进", subtitle: "打开待复习文档，温故知新事半功倍" };
  if (hour < 22) return { title: "晚上好，沉淀复盘", subtitle: "梳理今日新增资料与任务完成度" };
  return { title: "夜安，收官复盘", subtitle: "把今日学习成果归档，安心迎接明天" };
}

export interface FileTypeStyle {
  label: string;
  bg: string;
  text: string;
  dot: string;
}

export function getFileTypeStyle(ext: string): FileTypeStyle {
  const e = (ext || "").toLowerCase();
  const baseBg = "bg-[var(--bg-subtle)] border border-[var(--border-hairline)]";
  const baseText = "text-[var(--text-secondary)]";
  if (["doc", "docx", "rtf", "wps"].includes(e)) {
    return { label: "DOC", bg: baseBg, text: baseText, dot: "bg-sky-600/80 dark:bg-sky-400/75" };
  }
  if (["pdf"].includes(e)) {
    return { label: "PDF", bg: baseBg, text: baseText, dot: "bg-rose-600/75 dark:bg-rose-400/75" };
  }
  if (["xls", "xlsx", "csv"].includes(e)) {
    return { label: "XLS", bg: baseBg, text: baseText, dot: "bg-emerald-600/75 dark:bg-emerald-400/75" };
  }
  if (["ppt", "pptx"].includes(e)) {
    return { label: "PPT", bg: baseBg, text: baseText, dot: "bg-amber-600/80 dark:bg-amber-400/75" };
  }
  if (["md", "txt", "json", "yaml", "yml", "xml"].includes(e)) {
    return { label: (e || "TXT").slice(0, 4).toUpperCase(), bg: baseBg, text: baseText, dot: "bg-zinc-500/75 dark:bg-zinc-400/70" };
  }
  if (["png", "jpg", "jpeg", "webp", "gif", "svg", "bmp"].includes(e)) {
    return { label: "IMG", bg: baseBg, text: baseText, dot: "bg-stone-500/80 dark:bg-stone-400/75" };
  }
  if (["mp4", "mkv", "mov", "avi", "mp3", "wav", "flac"].includes(e)) {
    return { label: "MED", bg: baseBg, text: baseText, dot: "bg-zinc-600/80 dark:bg-zinc-300/75" };
  }
  if (["zip", "rar", "7z", "tar", "gz"].includes(e)) {
    return { label: "ZIP", bg: baseBg, text: baseText, dot: "bg-amber-700/70 dark:bg-amber-300/70" };
  }
  if (["ts", "tsx", "js", "jsx", "py", "rs", "c", "cpp", "java", "go", "html", "css"].includes(e)) {
    return { label: "CODE", bg: baseBg, text: baseText, dot: "bg-teal-600/75 dark:bg-teal-400/70" };
  }
  return {
    label: (e || "FILE").slice(0, 4).toUpperCase(),
    bg: baseBg,
    text: baseText,
    dot: "bg-zinc-400 dark:bg-zinc-500",
  };
}

/** Synthesize crisp subtle audio tones using Web Audio API (no external mp3 needed). */
let sharedAudioCtx: AudioContext | null = null;
function getAudioCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!sharedAudioCtx) {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx && sharedAudioCtx.state === "suspended") {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function playFlipTick() {
  const ctx = getAudioCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(120, now + 0.032);
    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.04);
  } catch {
    // Ignore audio context autoplay errors
  }
}

export function playCompletionChime() {
  const ctx = getAudioCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const freqs = [523.25, 659.25, 783.99, 1046.5];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      const start = now + idx * 0.11;
      osc.frequency.setValueAtTime(f, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.09, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.7);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.72);
    });
  } catch {
    // Ignore
  }
}
