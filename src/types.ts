export type NavTab = "today" | "clock" | "calendar" | "review" | "vault";

export type ClockMode = "clock" | "pomodoro" | "countdown" | "stopwatch";

export interface StudyFile {
  id: string;
  studyDate: string;
  reviewDueDate: string;
  fileName: string;
  extension: string;
  storedPath: string;
  originalPath: string;
  storageMode: "vault" | "linked" | string;
  fileSize: number;
  sha256: string;
  initialSha256: string;
  modifiedAtMs: number;
  note: string;
  tags: string;
  reviewStatus: "pending" | "completed" | string;
  reviewCount: number;
  lastReviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
  fileExists: boolean;
  externallyModified: boolean;
}

export interface CalendarFilePreview {
  id: string;
  fileName: string;
  extension: string;
  storedPath: string;
  reviewStatus: string;
}

export interface DailyNote {
  studyDate: string;
  title: string;
  content: string;
  mood: string;
  updatedAt: string;
}

export interface DailyTask {
  id: string;
  taskDate: string;
  title: string;
  completed: boolean;
  priority: "high" | "medium" | "low" | string;
  category: string;
  linkedFileId: string | null;
  sortOrder: number;
  createdAt: string;
  completedAt: string | null;
}

export interface CalendarDaySummary {
  date: string;
  fileCount: number;
  filesPreview: CalendarFilePreview[];
  taskTotal: number;
  taskCompleted: number;
  hasNote: boolean;
  noteExcerpt: string;
  focusMinutes: number;
  reviewDueCount: number;
}

export interface DayDetail {
  date: string;
  note: DailyNote | null;
  files: StudyFile[];
  tasks: DailyTask[];
  focusMinutes: number;
  reviewDueFiles: StudyFile[];
}

export interface ReviewDashboard {
  today: string;
  dueToday: StudyFile[];
  overdue: StudyFile[];
  upcoming: StudyFile[];
  completed: StudyFile[];
}

export interface QuickLink {
  id: string;
  name: string;
  url: string;
  category: "ai" | "study" | "custom" | string;
  icon: string;
  accentColor: string;
  description: string;
  pinned: boolean;
  sortOrder: number;
  createdAt: string;
}

export interface QuickLinkInput {
  id?: string | null;
  name: string;
  url: string;
  category: string;
  icon: string;
  accentColor: string;
  description: string;
  pinned: boolean;
  sortOrder?: number | null;
}

export interface FocusSession {
  id: string;
  sessionDate: string;
  mode: string;
  label: string;
  durationSeconds: number;
  completedAt: string;
}

export interface BackupRecord {
  id: string;
  backupPath: string;
  fileCount: number;
  totalBytes: number;
  archiveSize: number;
  manifestSha256: string;
  createdAt: string;
  note: string;
}

export interface BackupVerification {
  backupPath: string;
  valid: boolean;
  verifiedFiles: number;
  failedFiles: number;
  dbValid: boolean;
  details: string[];
}

export interface IntegrityItem {
  fileId: string;
  fileName: string;
  studyDate: string;
  storedPath: string;
  status: "intact" | "modified" | "missing" | "synced" | string;
  oldSha256: string;
  currentSha256: string | null;
  oldSize: number;
  currentSize: number | null;
}

export interface IntegrityReport {
  checkedAt: string;
  totalFiles: number;
  intactCount: number;
  modifiedCount: number;
  missingCount: number;
  syncedCount: number;
  items: IntegrityItem[];
}

export interface VaultInfo {
  vaultDir: string;
  dbPath: string;
  filesDir: string;
  backupsDir: string;
  storageMode: string;
  reviewIntervalDays: number;
  totalFiles: number;
  totalFilesBytes: number;
  dbSizeBytes: number;
  dailyMotto: string;
}

export interface DashboardOverview {
  today: string;
  todayTasks: DailyTask[];
  todayFiles: StudyFile[];
  dueReviewFiles: StudyFile[];
  overdueCount: number;
  dueTodayCount: number;
  todayFocusMinutes: number;
  streakDays: number;
  totalFiles: number;
  quickLinks: QuickLink[];
  dailyMotto: string;
}

export interface SyncResult {
  checked: number;
  updated: number;
  missing: number;
}

export interface SearchResult {
  files: StudyFile[];
  notes: DailyNote[];
  tasks: DailyTask[];
}

export interface AddFilesResult {
  added: StudyFile[];
  duplicatesDetected: string[];
  errors: string[];
}
