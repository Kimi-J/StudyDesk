import { invoke } from "@tauri-apps/api/core";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import type {
  AddFilesResult,
  BackupRecord,
  BackupVerification,
  CalendarDaySummary,
  DailyNote,
  DailyTask,
  DashboardOverview,
  DayDetail,
  FocusSession,
  IntegrityReport,
  QuickLink,
  QuickLinkInput,
  ReviewDashboard,
  SearchResult,
  StudyFile,
  SyncResult,
  VaultInfo,
} from "../types";
import { addDaysISO, formatDateISO } from "./utils";

export function isTauriEnv(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

// ============================================================================
// Browser Preview Fallback (used ONLY when opening http://localhost:1420
// directly in Chrome/Edge outside Tauri for UI preview).
// Inside the Tauri Windows app, 100% of calls go straight to Rust + SQLite!
// ============================================================================

interface MockStore {
  files: StudyFile[];
  notes: Record<string, DailyNote>;
  tasks: DailyTask[];
  links: QuickLink[];
  sessions: FocusSession[];
  backups: BackupRecord[];
  motto: string;
  storageMode: string;
  reviewIntervalDays: number;
}

function createInitialMockStore(): MockStore {
  const today = formatDateISO();
  const fifteenDaysAgo = addDaysISO(today, -15);
  const sixteenDaysAgo = addDaysISO(today, -16);
  const tenDaysAgo = addDaysISO(today, -10);
  const nowStr = `${today} 09:30:00`;

  return {
    motto: "日拱一卒，功不唐捐；慢即是快，久久为功。",
    storageMode: "vault",
    reviewIntervalDays: 15,
    files: [
      {
        id: "mock-f-1",
        studyDate: today,
        reviewDueDate: addDaysISO(today, 15),
        fileName: "线性代数特征值与矩阵分解笔记.docx",
        extension: "docx",
        storedPath: `C:\\Users\\Demo\\AppData\\Local\\StudyWorkbench\\vault\\files\\${today}\\线性代数特征值与矩阵分解笔记.docx`,
        originalPath: "D:\\Study\\线性代数特征值与矩阵分解笔记.docx",
        storageMode: "vault",
        fileSize: 284120,
        sha256: "8f4b1a2c9e7d6f503214a8b9c7d6e5f4a3b2c1d0e9f8a7b6c5d4e3f2a1b0c9d8",
        initialSha256: "8f4b1a2c9e7d6f503214a8b9c7d6e5f4a3b2c1d0e9f8a7b6c5d4e3f2a1b0c9d8",
        modifiedAtMs: Date.now(),
        note: "重点回顾相似对角化判定条件",
        tags: "数学,核心",
        reviewStatus: "pending",
        reviewCount: 0,
        lastReviewedAt: null,
        createdAt: nowStr,
        updatedAt: nowStr,
        fileExists: true,
        externallyModified: false,
      },
      {
        id: "mock-f-2",
        studyDate: fifteenDaysAgo,
        reviewDueDate: today,
        fileName: "操作系统内存管理与分页机制精讲.pdf",
        extension: "pdf",
        storedPath: `C:\\Users\\Demo\\AppData\\Local\\StudyWorkbench\\vault\\files\\${fifteenDaysAgo}\\操作系统内存管理与分页机制精讲.pdf`,
        originalPath: "D:\\Study\\操作系统内存管理与分页机制精讲.pdf",
        storageMode: "vault",
        fileSize: 4182048,
        sha256: "c1d2e3f4a5b6c7d8e9f0123456789abcdef0123456789abcdef0123456789abc",
        initialSha256: "a0b1c2d3e4f5061728394a5b6c7d8e9f0123456789abcdef0123456789abcdef",
        modifiedAtMs: Date.now() - 86400_000,
        note: "15天前归档，今日正好到期复习！重点检查 TLB 与缺页中断流程。",
        tags: "操作系统,408",
        reviewStatus: "pending",
        reviewCount: 0,
        lastReviewedAt: null,
        createdAt: `${fifteenDaysAgo} 14:20:00`,
        updatedAt: `${fifteenDaysAgo} 18:10:00`,
        fileExists: true,
        externallyModified: true,
      },
      {
        id: "mock-f-3",
        studyDate: sixteenDaysAgo,
        reviewDueDate: addDaysISO(today, -1),
        fileName: "英语真题长难句精析与作文模板.docx",
        extension: "docx",
        storedPath: `C:\\Users\\Demo\\AppData\\Local\\StudyWorkbench\\vault\\files\\${sixteenDaysAgo}\\英语真题长难句精析与作文模板.docx`,
        originalPath: "D:\\Study\\英语真题长难句精析与作文模板.docx",
        storageMode: "vault",
        fileSize: 192400,
        sha256: "3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f",
        initialSha256: "3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f",
        modifiedAtMs: Date.now() - 86400_000 * 2,
        note: "包含 5 篇高分议论文句型框架",
        tags: "英语,写作",
        reviewStatus: "pending",
        reviewCount: 0,
        lastReviewedAt: null,
        createdAt: `${sixteenDaysAgo} 10:00:00`,
        updatedAt: `${sixteenDaysAgo} 10:00:00`,
        fileExists: true,
        externallyModified: false,
      },
      {
        id: "mock-f-4",
        studyDate: tenDaysAgo,
        reviewDueDate: addDaysISO(tenDaysAgo, 15),
        fileName: "Rust异步编程与Tokio核心原理解析.md",
        extension: "md",
        storedPath: `C:\\Users\\Demo\\AppData\\Local\\StudyWorkbench\\vault\\files\\${tenDaysAgo}\\Rust异步编程与Tokio核心原理解析.md`,
        originalPath: "D:\\Study\\Rust异步编程与Tokio核心原理解析.md",
        storageMode: "vault",
        fileSize: 48200,
        sha256: "7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b",
        initialSha256: "7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b",
        modifiedAtMs: Date.now() - 86400_000 * 5,
        note: "Pin 与 Future 状态机笔记",
        tags: "Rust,编程",
        reviewStatus: "pending",
        reviewCount: 0,
        lastReviewedAt: null,
        createdAt: `${tenDaysAgo} 20:15:00`,
        updatedAt: `${tenDaysAgo} 20:15:00`,
        fileExists: true,
        externallyModified: false,
      },
    ],
    notes: {
      [today]: {
        studyDate: today,
        title: "专注矩阵分解与操作系统分页复习",
        content: "上午完成线代特征值习题 15 道，下午复习 15 天前归档的操作系统分页讲义。",
        mood: "专注",
        updatedAt: nowStr,
      },
    },
    tasks: [
      {
        id: "mock-t-1",
        taskDate: today,
        title: "完成《操作系统内存管理》15天到期复习并补充批注",
        completed: false,
        priority: "high",
        category: "复习",
        linkedFileId: "mock-f-2",
        sortOrder: 1,
        createdAt: nowStr,
        completedAt: null,
      },
      {
        id: "mock-t-2",
        taskDate: today,
        title: "整理线性代数第 5 章错题并归档至今日工作台",
        completed: false,
        priority: "medium",
        category: "数学",
        linkedFileId: null,
        sortOrder: 2,
        createdAt: nowStr,
        completedAt: null,
      },
      {
        id: "mock-t-3",
        taskDate: today,
        title: "完成 2 轮 25 分钟番茄专注阅读",
        completed: true,
        priority: "low",
        category: "专注",
        linkedFileId: null,
        sortOrder: 3,
        createdAt: nowStr,
        completedAt: nowStr,
      },
    ],
    links: [
      { id: "l1", name: "DeepSeek", url: "https://chat.deepseek.com", category: "ai", icon: "DS", accentColor: "#2563EB", description: "深度推理与代码问答", pinned: true, sortOrder: 1, createdAt: nowStr },
      { id: "l2", name: "Kimi 智能助手", url: "https://kimi.moonshot.cn", category: "ai", icon: "KM", accentColor: "#0F172A", description: "长文档总结与文献阅读", pinned: true, sortOrder: 2, createdAt: nowStr },
      { id: "l3", name: "ChatGPT", url: "https://chatgpt.com", category: "ai", icon: "GP", accentColor: "#10A37F", description: "全能通用对话与写作助手", pinned: true, sortOrder: 3, createdAt: nowStr },
      { id: "l4", name: "Claude", url: "https://claude.ai", category: "ai", icon: "CL", accentColor: "#D97757", description: "精细写作与逻辑分析", pinned: true, sortOrder: 4, createdAt: nowStr },
      { id: "l5", name: "Gemini", url: "https://gemini.google.com", category: "ai", icon: "GM", accentColor: "#4F46E5", description: "多模态理解与资料研究", pinned: true, sortOrder: 5, createdAt: nowStr },
      { id: "l6", name: "豆包", url: "https://www.doubao.com", category: "ai", icon: "DB", accentColor: "#0EA5E9", description: "高效中文学习与日常问答", pinned: true, sortOrder: 6, createdAt: nowStr },
      { id: "l7", name: "秘塔 AI 搜索", url: "https://metaso.cn", category: "ai", icon: "MT", accentColor: "#7C3AED", description: "无广告学术与中文深度检索", pinned: true, sortOrder: 7, createdAt: nowStr },
      { id: "l8", name: "Perplexity", url: "https://www.perplexity.ai", category: "ai", icon: "PX", accentColor: "#0D9488", description: "带引用来源的即时研究搜索", pinned: true, sortOrder: 8, createdAt: nowStr },
      { id: "l9", name: "哔哩哔哩", url: "https://www.bilibili.com", category: "study", icon: "BL", accentColor: "#FB7299", description: "公开课、网课与技术教程", pinned: false, sortOrder: 9, createdAt: nowStr },
      { id: "l10", name: "GitHub", url: "https://github.com", category: "study", icon: "GH", accentColor: "#24292F", description: "开源代码与项目资料库", pinned: false, sortOrder: 10, createdAt: nowStr },
    ],
    sessions: [
      { id: "s1", sessionDate: today, mode: "pomodoro", label: "线代专题刷题", durationSeconds: 1500, completedAt: nowStr },
      { id: "s2", sessionDate: today, mode: "pomodoro", label: "英语阅读精读", durationSeconds: 1500, completedAt: nowStr },
    ],
    backups: [],
  };
}

let mockStore: MockStore | null = null;
function getMock(): MockStore {
  if (!mockStore) mockStore = createInitialMockStore();
  return mockStore;
}

// ============================================================================
// Unified Backend API
// ============================================================================

export const api = {
  async getDashboardOverview(today?: string): Promise<DashboardOverview> {
    const t = today || formatDateISO();
    if (isTauriEnv()) {
      return invoke<DashboardOverview>("get_dashboard_overview", { today: t });
    }
    const s = getMock();
    const due = s.files.filter((f) => f.reviewDueDate <= t && f.reviewStatus === "pending");
    return {
      today: t,
      todayTasks: s.tasks.filter((x) => x.taskDate === t),
      todayFiles: s.files.filter((x) => x.studyDate === t),
      dueReviewFiles: due,
      overdueCount: due.filter((f) => f.reviewDueDate < t).length,
      dueTodayCount: due.filter((f) => f.reviewDueDate === t).length,
      todayFocusMinutes: Math.floor(
        s.sessions.filter((x) => x.sessionDate === t).reduce((a, b) => a + b.durationSeconds, 0) / 60
      ),
      streakDays: 5,
      totalFiles: s.files.length,
      quickLinks: [...s.links],
      dailyMotto: s.motto,
    };
  },

  async getVaultInfo(): Promise<VaultInfo> {
    if (isTauriEnv()) {
      return invoke<VaultInfo>("get_vault_info");
    }
    const s = getMock();
    return {
      vaultDir: "C:\\Users\\Demo\\AppData\\Local\\StudyWorkbench\\vault",
      dbPath: "C:\\Users\\Demo\\AppData\\Local\\StudyWorkbench\\vault\\workbench.db",
      filesDir: "C:\\Users\\Demo\\AppData\\Local\\StudyWorkbench\\vault\\files",
      backupsDir: "C:\\Users\\Demo\\AppData\\Local\\StudyWorkbench\\vault\\backups",
      storageMode: s.storageMode,
      reviewIntervalDays: s.reviewIntervalDays,
      totalFiles: s.files.length,
      totalFilesBytes: s.files.reduce((a, b) => a + b.fileSize, 0),
      dbSizeBytes: 131072,
      dailyMotto: s.motto,
    };
  },

  async updateSetting(key: string, value: string): Promise<void> {
    if (isTauriEnv()) {
      return invoke("update_setting", { key, value });
    }
    const s = getMock();
    if (key === "daily_motto") s.motto = value;
    if (key === "storage_mode") s.storageMode = value;
    if (key === "review_interval_days") s.reviewIntervalDays = Number(value) || 15;
  },

  async openVaultFolder(): Promise<void> {
    if (isTauriEnv()) {
      return invoke("open_vault_folder");
    }
  },

  async getCalendarRange(startDate: string, endDate: string): Promise<CalendarDaySummary[]> {
    if (isTauriEnv()) {
      return invoke<CalendarDaySummary[]>("get_calendar_range", { startDate, endDate });
    }
    const s = getMock();
    const map = new Map<string, CalendarDaySummary>();
    const ensure = (d: string) => {
      if (!map.has(d)) {
        map.set(d, {
          date: d,
          fileCount: 0,
          filesPreview: [],
          taskTotal: 0,
          taskCompleted: 0,
          hasNote: false,
          noteExcerpt: "",
          focusMinutes: 0,
          reviewDueCount: 0,
        });
      }
      return map.get(d)!;
    };
    for (const f of s.files) {
      if (f.studyDate >= startDate && f.studyDate <= endDate) {
        const e = ensure(f.studyDate);
        e.fileCount += 1;
        if (e.filesPreview.length < 4) {
          e.filesPreview.push({
            id: f.id,
            fileName: f.fileName,
            extension: f.extension,
            storedPath: f.storedPath,
            reviewStatus: f.reviewStatus,
          });
        }
      }
      if (f.reviewDueDate >= startDate && f.reviewDueDate <= endDate && f.reviewStatus === "pending") {
        ensure(f.reviewDueDate).reviewDueCount += 1;
      }
    }
    for (const [d, n] of Object.entries(s.notes)) {
      if (d >= startDate && d <= endDate && (n.title.trim() || n.content.trim())) {
        const e = ensure(d);
        e.hasNote = true;
        e.noteExcerpt = (n.title || n.content).slice(0, 36);
      }
    }
    for (const t of s.tasks) {
      if (t.taskDate >= startDate && t.taskDate <= endDate) {
        const e = ensure(t.taskDate);
        e.taskTotal += 1;
        if (t.completed) e.taskCompleted += 1;
      }
    }
    for (const sess of s.sessions) {
      if (sess.sessionDate >= startDate && sess.sessionDate <= endDate) {
        ensure(sess.sessionDate).focusMinutes += Math.floor(sess.durationSeconds / 60);
      }
    }
    return Array.from(map.values());
  },

  async getDayDetail(date: string): Promise<DayDetail> {
    if (isTauriEnv()) {
      return invoke<DayDetail>("get_day_detail", { date });
    }
    const s = getMock();
    return {
      date,
      note: s.notes[date] || null,
      files: s.files.filter((f) => f.studyDate === date),
      tasks: s.tasks.filter((t) => t.taskDate === date),
      focusMinutes: Math.floor(
        s.sessions.filter((x) => x.sessionDate === date).reduce((a, b) => a + b.durationSeconds, 0) / 60
      ),
      reviewDueFiles: s.files.filter((f) => f.reviewDueDate === date),
    };
  },

  async upsertDailyNote(date: string, title: string, content: string, mood: string): Promise<DailyNote> {
    if (isTauriEnv()) {
      return invoke<DailyNote>("upsert_daily_note", { date, title, content, mood });
    }
    const s = getMock();
    const note: DailyNote = { studyDate: date, title, content, mood, updatedAt: new Date().toISOString() };
    s.notes[date] = note;
    return note;
  },

  async searchWorkspace(query: string): Promise<SearchResult> {
    if (isTauriEnv()) {
      return invoke<SearchResult>("search_workspace", { query });
    }
    const s = getMock();
    const q = query.trim().toLowerCase();
    if (!q) return { files: [], notes: [], tasks: [] };
    return {
      files: s.files.filter((f) => f.fileName.toLowerCase().includes(q) || f.note.toLowerCase().includes(q) || f.tags.toLowerCase().includes(q)),
      notes: Object.values(s.notes).filter((n) => n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q)),
      tasks: s.tasks.filter((t) => t.title.toLowerCase().includes(q)),
    };
  },

  async pickLocalFiles(): Promise<string[]> {
    if (isTauriEnv()) {
      const selected = await openDialog({
        multiple: true,
        directory: false,
        title: "选择要归档的学习文件",
      });
      if (!selected) return [];
      return Array.isArray(selected) ? selected : [selected];
    }
    return [];
  },

  async pickLocalFolder(title = "选择备份保存目录"): Promise<string | null> {
    if (isTauriEnv()) {
      const selected = await openDialog({
        multiple: false,
        directory: true,
        title,
      });
      if (!selected || Array.isArray(selected)) return null;
      return selected;
    }
    return null;
  },

  async addFilesToDate(date: string, paths: string[], storageMode?: string): Promise<AddFilesResult> {
    if (isTauriEnv()) {
      return invoke<AddFilesResult>("add_files_to_date", { date, paths, storageMode });
    }
    const s = getMock();
    const added: StudyFile[] = paths.map((p, idx) => {
      const name = p.split(/[\\/]/).pop() || `学习资料_${idx + 1}.docx`;
      const ext = name.includes(".") ? name.split(".").pop()!.toLowerCase() : "";
      const item: StudyFile = {
        id: `mock-${Date.now()}-${idx}`,
        studyDate: date,
        reviewDueDate: addDaysISO(date, s.reviewIntervalDays),
        fileName: name,
        extension: ext,
        storedPath: p,
        originalPath: p,
        storageMode: storageMode || s.storageMode,
        fileSize: 102400,
        sha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
        initialSha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
        modifiedAtMs: Date.now(),
        note: "",
        tags: "",
        reviewStatus: "pending",
        reviewCount: 0,
        lastReviewedAt: null,
        createdAt: `${date} 12:00:00`,
        updatedAt: `${date} 12:00:00`,
        fileExists: true,
        externallyModified: false,
      };
      s.files.unshift(item);
      return item;
    });
    return { added, duplicatesDetected: [], errors: [] };
  },

  async createNewStudyFile(date: string, fileName: string, initialContent?: string): Promise<StudyFile> {
    if (isTauriEnv()) {
      return invoke<StudyFile>("create_new_study_file", { date, fileName, initialContent });
    }
    const res = await this.addFilesToDate(date, [fileName.includes(".") ? fileName : `${fileName}.md`]);
    return res.added[0];
  },

  async openStudyFile(fileId: string): Promise<string> {
    if (isTauriEnv()) {
      return invoke<string>("open_study_file", { fileId });
    }
    const f = getMock().files.find((x) => x.id === fileId);
    return f?.storedPath || "";
  },

  async revealStudyFile(fileId: string): Promise<void> {
    if (isTauriEnv()) {
      return invoke("reveal_study_file", { fileId });
    }
  },

  async updateStudyFile(
    fileId: string,
    payload: { note?: string; tags?: string; reviewDueDate?: string }
  ): Promise<StudyFile> {
    if (isTauriEnv()) {
      return invoke<StudyFile>("update_study_file", {
        fileId,
        note: payload.note,
        tags: payload.tags,
        reviewDueDate: payload.reviewDueDate,
      });
    }
    const f = getMock().files.find((x) => x.id === fileId)!;
    if (payload.note !== undefined) f.note = payload.note;
    if (payload.tags !== undefined) f.tags = payload.tags;
    if (payload.reviewDueDate !== undefined) f.reviewDueDate = payload.reviewDueDate;
    return { ...f };
  },

  async renameStudyFile(fileId: string, newName: string): Promise<StudyFile> {
    if (isTauriEnv()) {
      return invoke<StudyFile>("rename_study_file", { fileId, newName });
    }
    const f = getMock().files.find((x) => x.id === fileId)!;
    f.fileName = newName;
    f.extension = newName.includes(".") ? newName.split(".").pop()!.toLowerCase() : f.extension;
    return { ...f };
  },

  async moveStudyFileDate(fileId: string, newDate: string, resetReviewDue = true): Promise<StudyFile> {
    if (isTauriEnv()) {
      return invoke<StudyFile>("move_study_file_date", { fileId, newDate, resetReviewDue });
    }
    const s = getMock();
    const f = s.files.find((x) => x.id === fileId)!;
    f.studyDate = newDate;
    if (resetReviewDue) f.reviewDueDate = addDaysISO(newDate, s.reviewIntervalDays);
    return { ...f };
  },

  async deleteStudyFile(fileId: string, deleteFromDisk = true): Promise<void> {
    if (isTauriEnv()) {
      return invoke("delete_study_file", { fileId, deleteFromDisk });
    }
    const s = getMock();
    s.files = s.files.filter((x) => x.id !== fileId);
  },

  async syncModifiedFiles(fileIds?: string[]): Promise<SyncResult> {
    if (isTauriEnv()) {
      return invoke<SyncResult>("sync_modified_files", { fileIds });
    }
    return { checked: getMock().files.length, updated: 0, missing: 0 };
  },

  async runIntegrityCheck(autoSyncModified = false): Promise<IntegrityReport> {
    if (isTauriEnv()) {
      return invoke<IntegrityReport>("run_integrity_check", { autoSyncModified });
    }
    const s = getMock();
    return {
      checkedAt: new Date().toLocaleString("zh-CN"),
      totalFiles: s.files.length,
      intactCount: s.files.length,
      modifiedCount: 0,
      missingCount: 0,
      syncedCount: 0,
      items: s.files.map((f) => ({
        fileId: f.id,
        fileName: f.fileName,
        studyDate: f.studyDate,
        storedPath: f.storedPath,
        status: "intact",
        oldSha256: f.sha256,
        currentSha256: f.sha256,
        oldSize: f.fileSize,
        currentSize: f.fileSize,
      })),
    };
  },

  async getReviewDashboard(today?: string): Promise<ReviewDashboard> {
    const t = today || formatDateISO();
    if (isTauriEnv()) {
      return invoke<ReviewDashboard>("get_review_dashboard", { today: t });
    }
    const s = getMock();
    const limit = addDaysISO(t, 15);
    return {
      today: t,
      dueToday: s.files.filter((f) => f.reviewDueDate === t && f.reviewStatus === "pending"),
      overdue: s.files.filter((f) => f.reviewDueDate < t && f.reviewStatus === "pending"),
      upcoming: s.files.filter((f) => f.reviewDueDate > t && f.reviewDueDate <= limit && f.reviewStatus === "pending"),
      completed: s.files.filter((f) => f.reviewStatus === "completed"),
    };
  },

  async completeFileReview(
    fileId: string,
    reviewNote?: string,
    scheduleNextDays?: number
  ): Promise<StudyFile> {
    if (isTauriEnv()) {
      return invoke<StudyFile>("complete_file_review", { fileId, reviewNote, scheduleNextDays });
    }
    const f = getMock().files.find((x) => x.id === fileId)!;
    f.reviewCount += 1;
    f.lastReviewedAt = new Date().toLocaleString("zh-CN");
    if (reviewNote !== undefined) f.note = reviewNote;
    if (scheduleNextDays) {
      f.reviewStatus = "pending";
      f.reviewDueDate = addDaysISO(formatDateISO(), scheduleNextDays);
    } else {
      f.reviewStatus = "completed";
    }
    return { ...f };
  },

  async rescheduleFileReview(fileId: string, newDueDate: string): Promise<StudyFile> {
    if (isTauriEnv()) {
      return invoke<StudyFile>("reschedule_file_review", { fileId, newDueDate });
    }
    const f = getMock().files.find((x) => x.id === fileId)!;
    f.reviewDueDate = newDueDate;
    f.reviewStatus = "pending";
    return { ...f };
  },

  async reopenFileReview(fileId: string): Promise<StudyFile> {
    if (isTauriEnv()) {
      return invoke<StudyFile>("reopen_file_review", { fileId });
    }
    const f = getMock().files.find((x) => x.id === fileId)!;
    f.reviewStatus = "pending";
    return { ...f };
  },

  async addDailyTask(
    taskDate: string,
    title: string,
    priority = "medium",
    category = "学习",
    linkedFileId?: string
  ): Promise<DailyTask> {
    if (isTauriEnv()) {
      return invoke<DailyTask>("add_daily_task", { taskDate, title, priority, category, linkedFileId });
    }
    const s = getMock();
    const task: DailyTask = {
      id: `t-${Date.now()}`,
      taskDate,
      title,
      completed: false,
      priority,
      category,
      linkedFileId: linkedFileId || null,
      sortOrder: s.tasks.length + 1,
      createdAt: new Date().toISOString(),
      completedAt: null,
    };
    s.tasks.push(task);
    return task;
  },

  async toggleDailyTask(taskId: string): Promise<DailyTask> {
    if (isTauriEnv()) {
      return invoke<DailyTask>("toggle_daily_task", { taskId });
    }
    const t = getMock().tasks.find((x) => x.id === taskId)!;
    t.completed = !t.completed;
    t.completedAt = t.completed ? new Date().toISOString() : null;
    return { ...t };
  },

  async updateDailyTask(taskId: string, title: string, priority: string, category: string): Promise<DailyTask> {
    if (isTauriEnv()) {
      return invoke<DailyTask>("update_daily_task", { taskId, title, priority, category });
    }
    const t = getMock().tasks.find((x) => x.id === taskId)!;
    t.title = title;
    t.priority = priority;
    t.category = category;
    return { ...t };
  },

  async deleteDailyTask(taskId: string): Promise<void> {
    if (isTauriEnv()) {
      return invoke("delete_daily_task", { taskId });
    }
    const s = getMock();
    s.tasks = s.tasks.filter((x) => x.id !== taskId);
  },

  async carryoverUnfinishedTasks(toDate: string): Promise<number> {
    if (isTauriEnv()) {
      return invoke<number>("carryover_unfinished_tasks", { toDate });
    }
    return 0;
  },

  async listQuickLinks(): Promise<QuickLink[]> {
    if (isTauriEnv()) {
      return invoke<QuickLink[]>("list_quick_links");
    }
    return [...getMock().links];
  },

  async saveQuickLink(input: QuickLinkInput): Promise<QuickLink> {
    if (isTauriEnv()) {
      return invoke<QuickLink>("save_quick_link", { input });
    }
    const s = getMock();
    if (input.id) {
      const idx = s.links.findIndex((x) => x.id === input.id);
      if (idx >= 0) {
        s.links[idx] = {
          ...s.links[idx],
          ...input,
          id: input.id,
          sortOrder: input.sortOrder ?? s.links[idx].sortOrder,
        };
        return s.links[idx];
      }
    }
    const created: QuickLink = {
      id: `link-${Date.now()}`,
      name: input.name,
      url: input.url.startsWith("http") ? input.url : `https://${input.url}`,
      category: input.category,
      icon: input.icon || "🌐",
      accentColor: input.accentColor || "#2563EB",
      description: input.description || "",
      pinned: input.pinned,
      sortOrder: s.links.length + 1,
      createdAt: new Date().toISOString(),
    };
    s.links.push(created);
    return created;
  },

  async deleteQuickLink(linkId: string): Promise<void> {
    if (isTauriEnv()) {
      return invoke("delete_quick_link", { linkId });
    }
    const s = getMock();
    s.links = s.links.filter((x) => x.id !== linkId);
  },

  async openExternalUrl(url: string): Promise<void> {
    if (isTauriEnv()) {
      return invoke("open_external_url", { url });
    }
    window.open(url.startsWith("http") ? url : `https://${url}`, "_blank", "noopener,noreferrer");
  },

  async recordFocusSession(
    sessionDate: string,
    mode: string,
    label: string,
    durationSeconds: number
  ): Promise<FocusSession> {
    if (isTauriEnv()) {
      return invoke<FocusSession>("record_focus_session", { sessionDate, mode, label, durationSeconds });
    }
    const item: FocusSession = {
      id: `fs-${Date.now()}`,
      sessionDate,
      mode,
      label,
      durationSeconds,
      completedAt: new Date().toLocaleString("zh-CN"),
    };
    getMock().sessions.unshift(item);
    return item;
  },

  async listFocusSessions(date?: string, limit = 20): Promise<FocusSession[]> {
    if (isTauriEnv()) {
      return invoke<FocusSession[]>("list_focus_sessions", { date, limit });
    }
    const s = getMock().sessions;
    return (date ? s.filter((x) => x.sessionDate === date) : s).slice(0, limit);
  },

  async createLocalBackup(targetDir?: string, note?: string): Promise<BackupRecord> {
    if (isTauriEnv()) {
      return invoke<BackupRecord>("create_local_backup", { targetDir, note });
    }
    const rec: BackupRecord = {
      id: `bk-${Date.now()}`,
      backupPath: "C:\\Users\\Demo\\AppData\\Local\\StudyWorkbench\\vault\\backups\\StudyWorkbench_Backup_Demo.zip",
      fileCount: getMock().files.length,
      totalBytes: getMock().files.reduce((a, b) => a + b.fileSize, 0),
      archiveSize: 2150000,
      manifestSha256: "9b74c9897bac770ffc029102a200c5de",
      createdAt: new Date().toLocaleString("zh-CN"),
      note: note || "",
    };
    getMock().backups.unshift(rec);
    return rec;
  },

  async listBackupRecords(): Promise<BackupRecord[]> {
    if (isTauriEnv()) {
      return invoke<BackupRecord[]>("list_backup_records");
    }
    return [...getMock().backups];
  },

  async verifyLocalBackup(backupPath: string): Promise<BackupVerification> {
    if (isTauriEnv()) {
      return invoke<BackupVerification>("verify_local_backup", { backupPath });
    }
    return {
      backupPath,
      valid: true,
      verifiedFiles: getMock().files.length,
      failedFiles: 0,
      dbValid: true,
      details: ["全部文件及 SQLite 数据库快照 SHA-256 校验通过"],
    };
  },

  async revealPathInExplorer(path: string): Promise<void> {
    if (isTauriEnv()) {
      return invoke("reveal_path_in_explorer", { path });
    }
  },
};
