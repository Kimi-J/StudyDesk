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

export const HEALING_QUOTES = [
  "风起于青萍之末，学成于日积月累。",
  "慢慢来，每一步安静的积累都在生根发芽。",
  "保持自己的节拍，好风景都在专注之后。",
  "日拱一卒，功不唐捐；心有所栖，步履从容。",
  "把复杂的事拆成小步，今天只需做好眼前这一页。",
  "温故知新，十五天后的重逢会让记忆扎根更深。",
];

export function getGreeting(hour: number = new Date().getHours()): {
  title: string;
  subtitle: string;
  phase: "morning" | "afternoon" | "evening";
} {
  if (hour < 6) {
    return { title: "夜色温柔，早点歇息", subtitle: "合上书页前，轻轻收尾今天的思绪", phase: "evening" };
  }
  if (hour < 11) {
    return { title: "早安，晨光正好", subtitle: "泡一杯热茶，在清新的节奏里开启今天", phase: "morning" };
  }
  if (hour < 14) {
    return { title: "午安，松弛片刻", subtitle: "给大脑留一点留白，记忆会在休息时悄悄扎根", phase: "afternoon" };
  }
  if (hour < 18) {
    return { title: "下午好，从容前行", subtitle: "翻开今日资料或复习旧笔记，静心推进每一页", phase: "afternoon" };
  }
  if (hour < 22) {
    return { title: "晚上好，静心沉淀", subtitle: "把今天的收获轻轻归档，15 天后再次相遇", phase: "evening" };
  }
  return { title: "晚安，今日圆满", subtitle: "整理完最后一点思绪，安心迎接明天的微风", phase: "evening" };
}

export interface FileTypeStyle {
  label: string;
  bg: string;
  text: string;
  dot: string;
}

/** Soft watercolor-tinted file badges — calm & fresh, effortlessly distinguishable without harsh neon */
export function getFileTypeStyle(ext: string): FileTypeStyle {
  const e = (ext || "").toLowerCase();
  if (["doc", "docx", "rtf", "wps"].includes(e)) {
    return {
      label: "DOC",
      bg: "bg-[#eaf3fa] dark:bg-[#447ca4]/16",
      text: "text-[#35668c] dark:text-[#86bce3]",
      dot: "bg-[#4a85b0]",
    };
  }
  if (["pdf"].includes(e)) {
    return {
      label: "PDF",
      bg: "bg-[#fbeee9] dark:bg-[#c46d58]/16",
      text: "text-[#a6523e] dark:text-[#e39684]",
      dot: "bg-[#c46d58]",
    };
  }
  if (["xls", "xlsx", "csv"].includes(e)) {
    return {
      label: "XLS",
      bg: "bg-[#e7f4ed] dark:bg-[#2f7d63]/18",
      text: "text-[#296e57] dark:text-[#78c9a8]",
      dot: "bg-[#3c9174]",
    };
  }
  if (["ppt", "pptx"].includes(e)) {
    return {
      label: "PPT",
      bg: "bg-[#fdf3e7] dark:bg-[#c57835]/16",
      text: "text-[#a96225] dark:text-[#e3ab74]",
      dot: "bg-[#c9813f]",
    };
  }
  if (["md", "txt", "json", "yaml", "yml", "xml"].includes(e)) {
    return {
      label: (e || "TXT").slice(0, 4).toUpperCase(),
      bg: "bg-[#eff3f0] dark:bg-white/[0.07]",
      text: "text-[#4c6257] dark:text-[#a8bab0]",
      dot: "bg-[#6c8578]",
    };
  }
  if (["png", "jpg", "jpeg", "webp", "gif", "svg", "bmp"].includes(e)) {
    return {
      label: "IMG",
      bg: "bg-[#f1eff9] dark:bg-[#7d6eb0]/16",
      text: "text-[#5f538c] dark:text-[#b2a6db]",
      dot: "bg-[#7f70b3]",
    };
  }
  if (["mp4", "mkv", "mov", "avi", "mp3", "wav", "flac"].includes(e)) {
    return {
      label: "MED",
      bg: "bg-[#f7eef4] dark:bg-[#a66c90]/16",
      text: "text-[#854e70] dark:text-[#d49dc0]",
      dot: "bg-[#a3698d]",
    };
  }
  if (["zip", "rar", "7z", "tar", "gz"].includes(e)) {
    return {
      label: "ZIP",
      bg: "bg-[#f7f2e6] dark:bg-[#a88a48]/16",
      text: "text-[#826a32] dark:text-[#d4ba7d]",
      dot: "bg-[#a68947]",
    };
  }
  if (["ts", "tsx", "js", "jsx", "py", "rs", "c", "cpp", "java", "go", "html", "css"].includes(e)) {
    return {
      label: "CODE",
      bg: "bg-[#e7f4f4] dark:bg-[#3f8b8f]/16",
      text: "text-[#2d7074] dark:text-[#7bc2c6]",
      dot: "bg-[#3f8b8f]",
    };
  }
  return {
    label: (e || "FILE").slice(0, 4).toUpperCase(),
    bg: "bg-[#eff3f0] dark:bg-white/[0.07]",
    text: "text-[#4c6257] dark:text-[#a8bab0]",
    dot: "bg-[#6c8578]",
  };
}

/** Synthesize crisp subtle audio tones & healing ambient noise via Web Audio API */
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
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.028);
    gain.gain.setValueAtTime(0.028, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.036);
  } catch {
    // Ignore
  }
}

export function playCompletionChime() {
  const ctx = getAudioCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    // Gentle pentatonic wind-chime chord (C5, E5, G5, D6)
    const freqs = [523.25, 659.25, 783.99, 1174.66];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      const start = now + idx * 0.14;
      osc.frequency.setValueAtTime(f, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.065, start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 1.15);
    });
  } catch {
    // Ignore
  }
}

export type AmbientSoundType = "off" | "rain" | "breeze" | "hearth";

let ambientNode: { source: AudioBufferSourceNode; gain: GainNode } | null = null;

export function setAmbientSound(kind: AmbientSoundType) {
  // Smoothly stop existing sound
  if (ambientNode) {
    try {
      const prev = ambientNode;
      ambientNode = null;
      const ctx = sharedAudioCtx;
      if (ctx) {
        prev.gain.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.25);
        window.setTimeout(() => {
          try {
            prev.source.stop();
            prev.source.disconnect();
          } catch {
            // Ignore
          }
        }, 280);
      } else {
        prev.source.stop();
      }
    } catch {
      ambientNode = null;
    }
  }

  if (kind === "off") return;

  const ctx = getAudioCtx();
  if (!ctx) return;

  try {
    const bufferSize = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // Pink/Brownian soothing noise buffer
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      if (kind === "hearth") {
        lastOut = (lastOut + 0.025 * white) / 1.025;
        data[i] = lastOut * 2.8;
      } else if (kind === "breeze") {
        lastOut = (lastOut + 0.045 * white) / 1.045;
        data[i] = lastOut * 2.2;
      } else {
        // Gentle rain: soft filtered noise
        lastOut = (lastOut + 0.08 * white) / 1.08;
        data[i] = lastOut * 1.6;
      }
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    if (kind === "rain") {
      filter.type = "bandpass";
      filter.frequency.value = 1100;
      filter.Q.value = 0.45;
    } else if (kind === "breeze") {
      filter.type = "lowpass";
      filter.frequency.value = 620;
      filter.Q.value = 0.7;
    } else {
      filter.type = "lowpass";
      filter.frequency.value = 340;
      filter.Q.value = 0.6;
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    const targetVol = kind === "rain" ? 0.06 : kind === "breeze" ? 0.08 : 0.1;
    gain.gain.linearRampToValueAtTime(targetVol, ctx.currentTime + 0.6);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();

    ambientNode = { source, gain };
  } catch {
    // Ignore audio synthesis errors
  }
}
