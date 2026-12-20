import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, Calendar, CheckCircle2, Circle, FileText, Search, X } from "lucide-react";
import { useWorkbench } from "../context/WorkbenchContext";
import { api } from "../lib/backend";
import { cn, formatBytes, getFileTypeStyle } from "../lib/utils";
import type { SearchResult } from "../types";

export const SearchModal: React.FC = () => {
  const { searchOpen, setSearchOpen, openFileInSystem, openCalendarDate } = useWorkbench();
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<SearchResult>({ files: [], notes: [], tasks: [] });
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => inputRef.current?.focus(), 30);
    } else {
      setQuery("");
      setResult({ files: [], notes: [], tasks: [] });
    }
  }, [searchOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    const q = query.trim();
    if (!q) {
      setResult({ files: [], notes: [], tasks: [] });
      return;
    }
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api.searchWorkspace(q);
        setResult(res);
      } finally {
        setLoading(false);
      }
    }, 140);
    return () => window.clearTimeout(timer);
  }, [query, searchOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSearchOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [searchOpen, setSearchOpen]);

  const hasResults = result.files.length > 0 || result.notes.length > 0 || result.tasks.length > 0;

  return (
    <AnimatePresence>
      {searchOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          onClick={() => setSearchOpen(false)}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/35 px-4 pt-[12vh] backdrop-blur-[2px]"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.98, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl overflow-hidden rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl"
          >
            <div className="flex items-center gap-2.5 border-b border-[var(--border-hairline)] px-4 py-3">
              <Search className="h-4 w-4 text-[var(--text-muted)]" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索文件名、笔记、标签、任务或日期..."
                className="flex-1 bg-transparent text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              <kbd className="rounded border border-[var(--border-hairline)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                ESC
              </kbd>
            </div>

            <div className="max-h-[58vh] overflow-y-auto p-2.5">
              {!query.trim() ? (
                <div className="py-10 text-center text-xs text-[var(--text-muted)]">
                  输入关键词检索本地 SQLite 档案库；点击任意文件名直接用系统默认程序打开实际文件。
                </div>
              ) : loading ? (
                <div className="py-10 text-center text-xs text-[var(--text-muted)]">检索中...</div>
              ) : !hasResults ? (
                <div className="py-10 text-center text-xs text-[var(--text-muted)]">未找到「{query}」相关内容</div>
              ) : (
                <div className="space-y-4">
                  {result.files.length > 0 && (
                    <div>
                      <div className="mb-1 px-2 text-[10px] font-medium tracking-wider text-[var(--text-muted)] uppercase">
                        本地文件
                      </div>
                      <div className="space-y-0.5">
                        {result.files.map((file) => {
                          const st = getFileTypeStyle(file.extension);
                          return (
                            <div
                              key={file.id}
                              className="group flex items-center justify-between gap-2 rounded-md px-2.5 py-2 transition-colors hover:bg-[var(--bg-subtle)]"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  openFileInSystem(file.id, file.fileName);
                                  setSearchOpen(false);
                                }}
                                className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                              >
                                <span
                                  className={cn(
                                    "flex h-5 shrink-0 items-center gap-1 rounded px-1.5 font-mono text-[10px]",
                                    st.bg,
                                    st.text
                                  )}
                                >
                                  <span className={cn("h-1.5 w-1.5 rounded-full", st.dot)} />
                                  {st.label}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1 text-[13px] font-medium text-[var(--text-primary)] group-hover:underline underline-offset-4">
                                    <span className="truncate">{file.fileName}</span>
                                    <ArrowUpRight className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                                  </div>
                                  <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                                    归档 {file.studyDate} · 复习 {file.reviewDueDate} · {formatBytes(file.fileSize)}
                                  </div>
                                </div>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  openCalendarDate(file.studyDate);
                                  setSearchOpen(false);
                                }}
                                className="shrink-0 rounded px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                              >
                                当日
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {result.notes.length > 0 && (
                    <div>
                      <div className="mb-1 px-2 text-[10px] font-medium tracking-wider text-[var(--text-muted)] uppercase">
                        学习笔记
                      </div>
                      <div className="space-y-0.5">
                        {result.notes.map((n) => (
                          <button
                            key={n.studyDate}
                            type="button"
                            onClick={() => {
                              openCalendarDate(n.studyDate);
                              setSearchOpen(false);
                            }}
                            className="flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-[var(--bg-subtle)]"
                          >
                            <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between text-xs font-medium text-[var(--text-primary)]">
                                <span className="truncate">{n.title || `${n.studyDate} 笔记`}</span>
                                <span className="ml-2 shrink-0 font-mono text-[11px] text-[var(--text-muted)]">{n.studyDate}</span>
                              </div>
                              <p className="mt-0.5 line-clamp-1 text-xs text-[var(--text-secondary)]">{n.content}</p>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {result.tasks.length > 0 && (
                    <div>
                      <div className="mb-1 px-2 text-[10px] font-medium tracking-wider text-[var(--text-muted)] uppercase">
                        任务
                      </div>
                      <div className="space-y-0.5">
                        {result.tasks.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              openCalendarDate(t.taskDate);
                              setSearchOpen(false);
                            }}
                            className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-[var(--bg-subtle)]"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              {t.completed ? (
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                              ) : (
                                <Circle className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                              )}
                              <span
                                className={cn(
                                  "truncate text-xs",
                                  t.completed ? "text-[var(--text-muted)] line-through" : "text-[var(--text-primary)]"
                                )}
                              >
                                {t.title}
                              </span>
                            </div>
                            <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] text-[var(--text-muted)]">
                              <Calendar className="h-3 w-3" />
                              {t.taskDate}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
