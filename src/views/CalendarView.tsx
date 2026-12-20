import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BellRing,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  FilePlus2,
  FolderPlus,
  Leaf,
  Pencil,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { useWorkbench } from "../context/WorkbenchContext";
import { api } from "../lib/backend";
import { addDaysISO, cn, formatChineseDate, formatDateISO, parseDateISO } from "../lib/utils";
import { FileItemRow, InlineFilePill } from "../components/FileItemRow";
import type { CalendarDaySummary, DayDetail } from "../types";

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];
const MOODS = ["专注", "充实", "突破", "平静", "复盘"];

interface CalendarCell {
  iso: string;
  day: number;
  inCurrentMonth: boolean;
}

function buildMonthGrid(year: number, monthIndex: number): CalendarCell[] {
  const firstDay = new Date(year, monthIndex, 1);
  const startWeekday = (firstDay.getDay() + 6) % 7;
  const startDate = new Date(year, monthIndex, 1 - startWeekday);

  const cells: CalendarCell[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
    cells.push({
      iso: formatDateISO(d),
      day: d.getDate(),
      inCurrentMonth: d.getMonth() === monthIndex,
    });
  }
  return cells;
}

export const CalendarView: React.FC = () => {
  const {
    selectedCalendarDate,
    setSelectedCalendarDate,
    dataVersion,
    refreshAll,
    pickAndAddFilesToDate,
    openFileInSystem,
    pushToast,
  } = useWorkbench();

  const today = useMemo(() => formatDateISO(), []);
  const initialDate = useMemo(() => parseDateISO(selectedCalendarDate), [selectedCalendarDate]);

  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const [slideDir, setSlideDir] = useState(1);

  const [summaries, setSummaries] = useState<Record<string, CalendarDaySummary>>({});
  const [dayDetail, setDayDetail] = useState<DayDetail | null>(null);

  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [noteMood, setNoteMood] = useState("专注");
  const [noteSaveStatus, setNoteSaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const noteDirtyRef = useRef(false);

  const [newTaskText, setNewTaskText] = useState("");
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editingTaskText, setEditingTaskText] = useState("");
  const [newFileOpen, setNewFileOpen] = useState(false);
  const [newFileName, setNewFileName] = useState("");

  useEffect(() => {
    const d = parseDateISO(selectedCalendarDate);
    if (d.getFullYear() !== viewYear || d.getMonth() !== viewMonth) {
      setViewYear(d.getFullYear());
      setViewMonth(d.getMonth());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCalendarDate]);

  const gridCells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);
  const rangeStart = gridCells[0].iso;
  const rangeEnd = gridCells[gridCells.length - 1].iso;

  useEffect(() => {
    api
      .getCalendarRange(rangeStart, rangeEnd)
      .then((list) => {
        const map: Record<string, CalendarDaySummary> = {};
        for (const item of list) map[item.date] = item;
        setSummaries(map);
      })
      .catch((err) => {
        pushToast({ type: "error", title: "加载日历数据失败", description: String(err) });
      });
  }, [rangeStart, rangeEnd, dataVersion, pushToast]);

  useEffect(() => {
    noteDirtyRef.current = false;
    setNoteSaveStatus("idle");
    api
      .getDayDetail(selectedCalendarDate)
      .then((detail) => {
        setDayDetail(detail);
        setNoteTitle(detail.note?.title || "");
        setNoteContent(detail.note?.content || "");
        setNoteMood(detail.note?.mood || "专注");
      })
      .catch((err) => {
        pushToast({ type: "error", title: "加载当日详情失败", description: String(err) });
      });
  }, [selectedCalendarDate, dataVersion, pushToast]);

  const persistNote = useCallback(
    async (date: string, title: string, content: string, mood: string) => {
      setNoteSaveStatus("saving");
      try {
        await api.upsertDailyNote(date, title, content, mood);
        noteDirtyRef.current = false;
        setNoteSaveStatus("saved");
        api.getCalendarRange(rangeStart, rangeEnd).then((list) => {
          const map: Record<string, CalendarDaySummary> = {};
          for (const item of list) map[item.date] = item;
          setSummaries(map);
        });
      } catch (err) {
        setNoteSaveStatus("idle");
        pushToast({ type: "error", title: "保存笔记失败", description: String(err) });
      }
    },
    [pushToast, rangeStart, rangeEnd]
  );

  useEffect(() => {
    if (!noteDirtyRef.current) return;
    const id = window.setTimeout(() => {
      persistNote(selectedCalendarDate, noteTitle, noteContent, noteMood);
    }, 600);
    return () => window.clearTimeout(id);
  }, [selectedCalendarDate, noteTitle, noteContent, noteMood, persistNote]);

  const navigateMonth = (delta: number) => {
    setSlideDir(delta);
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const jumpToToday = () => {
    const t = parseDateISO(today);
    setSlideDir(t.getTime() >= new Date(viewYear, viewMonth, 1).getTime() ? 1 : -1);
    setViewYear(t.getFullYear());
    setViewMonth(t.getMonth());
    setSelectedCalendarDate(today);
  };

  const stepSelectedDay = (delta: number) => {
    setSelectedCalendarDate(addDaysISO(selectedCalendarDate, delta));
  };

  const handleAddTaskForDay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskText.trim()) return;
    try {
      await api.addDailyTask(selectedCalendarDate, newTaskText.trim(), "medium", "学习");
      setNewTaskText("");
      refreshAll();
    } catch (err) {
      pushToast({ type: "error", title: "添加当日任务失败", description: String(err) });
    }
  };

  const handleCreateFileForDay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFileName.trim()) return;
    try {
      const created = await api.createNewStudyFile(selectedCalendarDate, newFileName.trim());
      setNewFileName("");
      setNewFileOpen(false);
      refreshAll();
      pushToast({
        type: "success",
        title: `已于 ${selectedCalendarDate} 创建 ${created.fileName}`,
        description: "正在调用系统默认程序打开实际文件",
      });
      openFileInSystem(created.id, created.fileName);
    } catch (err) {
      pushToast({ type: "error", title: "新建文档失败", description: String(err) });
    }
  };

  const monthStats = useMemo(() => {
    let files = 0;
    let noteDays = 0;
    let focusMin = 0;
    for (const c of gridCells) {
      if (!c.inCurrentMonth) continue;
      const s = summaries[c.iso];
      if (!s) continue;
      files += s.fileCount;
      if (s.hasNote) noteDays += 1;
      focusMin += s.focusMinutes;
    }
    return { files, noteDays, focusMin };
  }, [gridCells, summaries]);

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-5 min-[1160px]:flex-row min-[1160px]:overflow-hidden lg:gap-5 lg:p-6">
      {/* LEFT: Botanical Growth Monthly Calendar */}
      <div className="studio-panel flex h-[590px] min-h-[590px] min-w-0 shrink-0 flex-col overflow-hidden rounded-xl p-4 min-[1160px]:h-auto min-[1160px]:min-h-0 min-[1160px]:flex-1 sm:p-5">
        {/* Toolbar */}
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5">
              <button
                type="button"
                onClick={() => navigateMonth(-1)}
                className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--accent)]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div className="min-w-[108px] text-center text-xs font-semibold text-[var(--text-primary)] tabular-nums">
                {viewYear} 年 {viewMonth + 1} 月
              </div>
              <button
                type="button"
                onClick={() => navigateMonth(1)}
                className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--accent)]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <button type="button" onClick={jumpToToday} className="btn-sage-soft h-8 rounded-lg px-3 text-xs font-semibold">
              回到今天
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="rounded-md bg-[var(--accent-soft)] px-2.5 py-1 font-medium text-[var(--accent)] tabular-nums">
              归档 {monthStats.files} 份
            </span>
            <span className="rounded-md bg-[var(--bg-subtle)] px-2.5 py-1 font-medium text-[var(--text-secondary)] tabular-nums">
              笔记 {monthStats.noteDays} 天
            </span>
            <span className="rounded-md bg-[var(--sky-soft)] px-2.5 py-1 font-medium text-[var(--sky)] tabular-nums">
              专注 {monthStats.focusMin}m
            </span>
          </div>
        </div>

        {/* Weekday Headers */}
        <div className="mb-1.5 grid grid-cols-7 gap-1.5 text-center text-[11px] font-medium text-[var(--text-muted)]">
          {WEEKDAYS.map((w, idx) => (
            <div key={w} className={cn("py-1", idx >= 5 && "text-[var(--warm)]/80")}>
              周{w}
            </div>
          ))}
        </div>

        {/* Animated 6-Week Botanical Grid */}
        <div className="relative flex-1 overflow-hidden">
          <AnimatePresence mode="wait" initial={false} custom={slideDir}>
            <motion.div
              key={`${viewYear}-${viewMonth}`}
              custom={slideDir}
              initial={{ opacity: 0, x: slideDir * 18 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: slideDir * -18 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="grid h-full grid-cols-7 grid-rows-6 gap-1.5"
            >
              {gridCells.map((cell) => {
                const s = summaries[cell.iso];
                const isToday = cell.iso === today;
                const isSelected = cell.iso === selectedCalendarDate;
                const activityLevel = s
                  ? Math.min(3, s.fileCount + (s.hasNote ? 1 : 0) + (s.taskTotal > 0 ? 1 : 0))
                  : 0;

                const heatBg =
                  activityLevel >= 3
                    ? "bg-[#e3f2ea] dark:bg-[#5cb796]/[0.12] border-[#c4e0d1] dark:border-[#5cb796]/25"
                    : activityLevel >= 1
                    ? "bg-[#f1f8f4] dark:bg-[#5cb796]/[0.06] border-[#dbeae1] dark:border-white/[0.09]"
                    : "bg-[var(--bg-surface)] border-[var(--border-hairline)]/80";

                return (
                  <div
                    key={cell.iso}
                    onClick={() => setSelectedCalendarDate(cell.iso)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === "Enter" && setSelectedCalendarDate(cell.iso)}
                    className={cn(
                      "group relative flex cursor-pointer flex-col overflow-hidden rounded-lg border p-1.5 transition-all duration-140",
                      !cell.inCurrentMonth && "opacity-40",
                      isSelected
                        ? "border-[var(--accent)] bg-[var(--accent-soft)]/55 ring-2 ring-[var(--accent)]/18"
                        : cn(heatBg, "hover:border-[var(--accent)]/45")
                    )}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={cn(
                          "flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-semibold tabular-nums",
                          isToday
                            ? "bg-[var(--accent)] text-[var(--accent-fg)] shadow-2xs"
                            : "text-[var(--text-primary)]"
                        )}
                      >
                        {cell.day}
                      </span>

                      <div className="flex shrink-0 items-center gap-1">
                        {s?.hasNote && (
                          <span
                            title={`有笔记：${s.noteExcerpt}`}
                            className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]"
                          />
                        )}
                        {s && s.reviewDueCount > 0 && (
                          <span
                            title={`该日有 ${s.reviewDueCount} 份 15 天到期复习文件`}
                            className="shrink-0 whitespace-nowrap rounded bg-[var(--warm-soft)] px-1 py-0.5 font-mono text-[9px] leading-none font-semibold text-[var(--warm)] tabular-nums"
                          >
                            复{s.reviewDueCount}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-1 flex min-h-0 flex-1 flex-col gap-1 overflow-hidden">
                      {s?.filesPreview.slice(0, 2).map((fp) => (
                        <InlineFilePill key={fp.id} file={fp} compact />
                      ))}
                      {s && s.fileCount > 2 && (
                        <span className="px-1 font-mono text-[10px] font-medium text-[var(--accent)]">
                          +{s.fileCount - 2} 份
                        </span>
                      )}
                      {(!s || s.fileCount === 0) && s?.hasNote && (
                        <p className="line-clamp-2 px-0.5 text-[10px] leading-tight text-[var(--text-muted)]">
                          {s.noteExcerpt}
                        </p>
                      )}
                    </div>

                    {s && (s.taskTotal > 0 || s.focusMinutes > 0) && (
                      <div className="mt-auto flex items-center justify-between pt-0.5 font-mono text-[9px] text-[var(--text-muted)] tabular-nums">
                        {s.taskTotal > 0 ? (
                          <span>
                            ✓ {s.taskCompleted}/{s.taskTotal}
                          </span>
                        ) : (
                          <span />
                        )}
                        {s.focusMinutes > 0 && <span>{s.focusMinutes}m</span>}
                      </div>
                    )}
                  </div>
                );
              })}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2.5 text-[11px] text-[var(--text-muted)]">
          <div className="flex items-center gap-4">
            <span>点击格内文件名直接用系统程序打开</span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />
              笔记足迹
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="rounded bg-[var(--warm-soft)] px-1 font-mono text-[9px] font-semibold text-[var(--warm)]">
                复
              </span>
              15天到期
            </span>
          </div>
          <span>拖入文件即归档至当前选中日期</span>
        </div>
      </div>

      {/* RIGHT: Live Editable Panel for Selected Day */}
      <aside className="studio-panel flex w-full shrink-0 flex-col overflow-hidden rounded-xl min-[1160px]:w-[385px] xl:w-[435px]">
        <div className="border-b border-[var(--border-hairline)] bg-gradient-to-r from-[#f2f8f4] to-[#fbfcfa] px-4 py-3.5 dark:from-[#18231e] dark:to-[#1a221f]">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                  {selectedCalendarDate}
                </h2>
                {selectedCalendarDate === today && (
                  <span className="rounded-md bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-fg)]">
                    今天
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                {formatChineseDate(selectedCalendarDate)}
              </p>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => stepSelectedDay(-1)}
                title="前一天"
                className="btn-hairline flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => stepSelectedDay(1)}
                title="后一天"
                className="btn-hairline flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)]"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => pickAndAddFilesToDate(selectedCalendarDate)}
              className="btn-sage inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-medium"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              向该日添加文件
            </button>
            <button
              type="button"
              onClick={() => setNewFileOpen((v) => !v)}
              className="btn-hairline inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium"
            >
              <FilePlus2 className="h-3.5 w-3.5 text-[var(--accent)]" />
              新建文档
            </button>
          </div>

          <AnimatePresence initial={false}>
            {newFileOpen && (
              <motion.form
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                onSubmit={handleCreateFileForDay}
                className="mt-2.5 overflow-hidden"
              >
                <div className="flex items-center gap-1.5">
                  <input
                    value={newFileName}
                    onChange={(e) => setNewFileName(e.target.value)}
                    placeholder="新文件名（如：章节复盘.md）"
                    autoFocus
                    className="flex-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
                  />
                  <button type="submit" className="btn-sage rounded-md px-3 py-1.5 text-xs font-medium">
                    创建
                  </button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-4">
          {/* 1. Files */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                <BookOpen className="h-3.5 w-3.5 text-[var(--accent)]" />
                当日归档资料 ({dayDetail?.files.length ?? 0})
              </h3>
              <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                15天后 {addDaysISO(selectedCalendarDate, 15)}
              </span>
            </div>

            {(dayDetail?.files || []).length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 py-5 text-center text-xs text-[var(--text-muted)]">
                {selectedCalendarDate} 暂无资料，拖拽文件即可补录
              </div>
            ) : (
              <div className="space-y-2">
                {(dayDetail?.files || []).map((file) => (
                  <FileItemRow key={file.id} file={file} showReviewDue allowEdit />
                ))}
              </div>
            )}
          </section>

          {/* 2. Daily Note */}
          <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/55 p-3.5">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                <Leaf className="h-3.5 w-3.5 text-[var(--accent)]" />
                当日学习随笔
              </h3>
              <div className="flex items-center gap-2">
                {noteSaveStatus === "saving" && (
                  <span className="text-[10px] text-[var(--text-muted)]">保存中...</span>
                )}
                {noteSaveStatus === "saved" && (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[var(--accent)]">
                    <Check className="h-3 w-3" />
                    已自动保存
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => persistNote(selectedCalendarDate, noteTitle, noteContent, noteMood)}
                  className="btn-hairline inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px]"
                >
                  <Save className="h-2.5 w-2.5" />
                  保存
                </button>
              </div>
            </div>

            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              {MOODS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    noteDirtyRef.current = true;
                    setNoteMood(m);
                  }}
                  className={cn(
                    "rounded-md px-2 py-0.5 text-[10.5px] transition-all",
                    noteMood === m
                      ? "bg-[var(--accent)] font-medium text-[var(--accent-fg)]"
                      : "border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent)]/40"
                  )}
                >
                  {m}
                </button>
              ))}
            </div>

            <input
              value={noteTitle}
              onChange={(e) => {
                noteDirtyRef.current = true;
                setNoteTitle(e.target.value);
              }}
              placeholder="给今天起个温柔的小标题（选填）"
              className="mb-2 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            />
            <textarea
              rows={4}
              value={noteContent}
              onChange={(e) => {
                noteDirtyRef.current = true;
                setNoteContent(e.target.value);
              }}
              placeholder="随时记录或修改这一天的学习心得、错题反思与收获..."
              className="w-full resize-none rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs leading-relaxed text-[var(--text-secondary)] outline-none focus:border-[var(--accent)] focus:text-[var(--text-primary)]"
            />
          </section>

          {/* 3. Tasks */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                当日小目标 ({dayDetail?.tasks.filter((t) => t.completed).length ?? 0}/{dayDetail?.tasks.length ?? 0})
              </h3>
              {dayDetail && dayDetail.focusMinutes > 0 && (
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--sky)] tabular-nums">
                  <Clock className="h-3 w-3" />
                  专注 {dayDetail.focusMinutes}m
                </span>
              )}
            </div>

            <form onSubmit={handleAddTaskForDay} className="mb-2 flex items-center gap-1.5">
              <input
                value={newTaskText}
                onChange={(e) => setNewTaskText(e.target.value)}
                placeholder={`为 ${selectedCalendarDate} 添加任务...`}
                className="flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-surface)]"
              />
              <button type="submit" className="btn-sage flex h-7.5 w-7.5 items-center justify-center rounded-lg">
                <Plus className="h-3.5 w-3.5" />
              </button>
            </form>

            <div className="divide-y divide-[var(--border-hairline)]">
              {(dayDetail?.tasks || []).map((t) => (
                <div key={t.id} className="group flex items-center gap-2 py-2 text-xs">
                  <button
                    type="button"
                    onClick={async () => {
                      await api.toggleDailyTask(t.id);
                      refreshAll();
                    }}
                  >
                    {t.completed ? (
                      <CheckCircle2 className="h-4 w-4 text-[var(--accent)]" />
                    ) : (
                      <Circle className="h-4 w-4 text-[var(--border-strong)] hover:text-[var(--accent)]" />
                    )}
                  </button>

                  {editingTaskId === t.id ? (
                    <div className="flex flex-1 items-center gap-1.5">
                      <input
                        value={editingTaskText}
                        onChange={(e) => setEditingTaskText(e.target.value)}
                        onKeyDown={async (e) => {
                          if (e.key === "Enter" && editingTaskText.trim()) {
                            await api.updateDailyTask(t.id, editingTaskText.trim(), t.priority, t.category);
                            setEditingTaskId(null);
                            refreshAll();
                          }
                          if (e.key === "Escape") setEditingTaskId(null);
                        }}
                        autoFocus
                        className="flex-1 rounded border border-[var(--accent)] bg-[var(--bg-surface)] px-2 py-0.5 text-xs outline-none"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          if (!editingTaskText.trim()) return;
                          await api.updateDailyTask(t.id, editingTaskText.trim(), t.priority, t.category);
                          setEditingTaskId(null);
                          refreshAll();
                        }}
                        className="btn-sage rounded px-2 py-0.5 text-[10px]"
                      >
                        存
                      </button>
                    </div>
                  ) : (
                    <>
                      <span
                        onDoubleClick={() => {
                          setEditingTaskId(t.id);
                          setEditingTaskText(t.title);
                        }}
                        className={cn(
                          "flex-1 cursor-text",
                          t.completed ? "text-[var(--text-muted)] line-through" : "text-[var(--text-primary)]"
                        )}
                      >
                        {t.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTaskId(t.id);
                          setEditingTaskText(t.title);
                        }}
                        className="rounded p-1 text-[var(--text-muted)] opacity-0 hover:text-[var(--accent)] group-hover:opacity-100"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.deleteDailyTask(t.id);
                          refreshAll();
                        }}
                        className="rounded p-1 text-[var(--text-muted)] opacity-0 hover:text-[#b04b38] group-hover:opacity-100"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* 4. Due Reviews */}
          {dayDetail && dayDetail.reviewDueFiles.length > 0 && (
            <section className="rounded-lg border border-[var(--warm)]/25 bg-[var(--warm-soft)]/50 p-3">
              <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[var(--warm)]">
                <BellRing className="h-3.5 w-3.5" />
                该日 15 天到期复习 ({dayDetail.reviewDueFiles.length})
              </h3>
              <div className="space-y-2">
                {dayDetail.reviewDueFiles.map((rf) => (
                  <FileItemRow key={rf.id} file={rf} showStudyDate showReviewDue={false} allowEdit={false} />
                ))}
              </div>
            </section>
          )}
        </div>
      </aside>
    </div>
  );
};
