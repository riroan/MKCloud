"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useOptimistic, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, RotateCw, Search, X } from "lucide-react";
import { KindIcon } from "@/components/kind-icon";
import { iconButtonClass } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { fileKind } from "@/lib/file-kind";
import type { FileItem, Usage } from "@/lib/files";
import { dayLabel, formatBytes, formatEta, groupByDay } from "@/lib/format";
import { cn } from "@/lib/utils";
import { api } from "@/components/items/api";
import { ItemDialogs } from "@/components/items/lazy-dialogs";
import { placeDropped } from "@/components/items/drop-upload";
import { DropOverlay, nameClipboardFiles, useFileDrop, useLiveRefresh, type DroppedFile } from "@/components/items/live";
import { notifyEnabled } from "@/components/items/notify";
import { useItemActions } from "@/components/items/use-item-actions";
import { useUploads } from "@/components/items/use-uploads";
import type { FolderItem } from "@/lib/folders";
import { Bubble } from "./bubble";
import { Album, groupRuns } from "./album";
import { FloatingDate } from "./floating-date";
import { Composer } from "./composer";
import { PhotoGrid } from "./photo-grid";
import { useTimelineWindow } from "./use-timeline-window";

const FILTERS = [
  { kind: "", label: "전체" },
  { kind: "note", label: "메모" },
  { kind: "image", label: "사진" },
  { kind: "video", label: "영상" },
  { kind: "audio", label: "음악" },
  { kind: "doc", label: "문서" },
  { kind: "archive", label: "압축" },
  { kind: "code", label: "코드" },
  { kind: "other", label: "기타" },
];

const scrollToBottom = (smooth = false) =>
  window.scrollTo({ top: document.documentElement.scrollHeight, behavior: smooth ? "smooth" : "instant" });

const isAtBottom = () => window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 160;

// 나에게 보내는 채팅방. 글·파일을 보내면 로그인한 모든 기기에 몇 초 안에 나타난다.
export function Chat({
  items,
  usage,
  stamp,
  device,
  query,
  kind,
  moreHref,
  folders,
}: {
  items: FileItem[];
  usage: Usage;
  stamp: string;
  device: string;
  query: string;
  kind: string;
  moreHref: string | null;
  folders: FolderItem[];
}) {
  const router = useRouter();
  const toast = useToast();
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // 방금 이 기기에서 보낸 항목 — 서버 목록이 새로 올 때까지 바로 보여준다 (stamp 가 바뀌면 서버 목록에 들어 있음)
  const [sent, setSent] = useState<{ item: FileItem; stamp: string }[]>([]);
  const [search, setSearch] = useState(query);
  const [searchOpen, setSearchOpen] = useState(!!query);
  // `/` — 검색 열기 (글을 쓰는 중이 아닐 때, 파일 보기와 같게)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      if ((e.target as Element).closest?.("input, textarea, [contenteditable], [role=dialog]")) return;
      e.preventDefault();
      setSearchOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const { refresh, stampRef } = useLiveRefresh(stamp);
  const itemState = useItemActions(refresh);
  const { actions, applyLocal } = itemState;

  const list = useMemo(() => {
    const known = new Set(items.map((i) => i.id));
    return applyLocal([...items, ...sent.filter((s) => s.stamp === stamp && !known.has(s.item.id)).map((s) => s.item)]);
  }, [items, sent, stamp, applyLocal]);
  const lastId = list.length ? list[list.length - 1].id : 0;

  // 처음 열 때 있던 항목은 애니메이션 없이, 그 뒤 도착한 것만 떠오르게
  const [initialLastId] = useState(lastId);
  const [atBottom, setAtBottom] = useState(true);
  const [seenId, setSeenId] = useState(lastId);
  const lastIdRef = useRef(lastId);
  // 맨 아래를 보고 있는지 — 그렇다면 새 항목을 따라 내려간다. 내가 보내면 항상 true 로.
  const stickRef = useRef(true);

  const { uploads, add, addTo, cancel, retry } = useUploads(device, ({ item, duplicate }) => {
    if (duplicate) return toast(`"${item.name}" 은 이미 있는 파일이야 — 새로 올리지 않았어`);
    stickRef.current = isAtBottom() || stickRef.current;
    setSent((s) => [...s, { item, stamp: stampRef.current }]);
    refresh();
  });

  // ─── 스크롤: 처음엔 맨 아래(최신). 새 항목이 오면 맨 아래에 있을 때만 따라 내려간다 ───
  useLayoutEffect(() => {
    scrollToBottom();
  }, [query, kind]);

  useEffect(() => {
    const onScroll = () => {
      const bottom = isAtBottom();
      stickRef.current = bottom;
      setAtBottom(bottom);
      if (bottom) setSeenId(lastIdRef.current);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // ─── 다른 탭을 보는 사이 들어온 항목 수를 탭 제목에 — "(2) MKCloud" ───
  // hiddenSince: 탭이 가려진 순간의 마지막 항목 id (보고 있으면 null)
  const [hiddenSince, setHiddenSince] = useState<number | null>(null);
  useEffect(() => {
    const onVisibility = () => setHiddenSince(document.hidden ? lastIdRef.current : null);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);
  const sentIds = new Set(sent.map((s) => s.item.id));
  const unseen = hiddenSince === null ? 0 : list.filter((i) => i.id > hiddenSince && !sentIds.has(i.id)).length;
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\) /, "");
    document.title = unseen > 0 ? `(${unseen}) ${base}` : base;
  }, [unseen]);

  // 가려진 사이 다른 기기에서 온 항목은 시스템 알림으로도 (설정에서 켰을 때만)
  const notifiedRef = useRef(lastId);
  useEffect(() => {
    const fresh = list.filter((i) => i.id > notifiedRef.current && !sentIds.has(i.id));
    notifiedRef.current = Math.max(notifiedRef.current, lastId);
    if (fresh.length === 0 || !document.hidden || !notifyEnabled()) return;
    const latest = fresh[fresh.length - 1];
    const body = (latest.text ?? latest.name).slice(0, 120);
    const n = new Notification(fresh.length > 1 ? `새 항목 ${fresh.length}개` : "MKCloud", { body, tag: "mkcloud-new" });
    n.onclick = () => {
      window.focus();
      n.close();
    };
  });

  useEffect(() => {
    const grew = lastId > lastIdRef.current;
    lastIdRef.current = lastId;
    // 새 항목이 그려진 뒤에는 이미 문서가 길어져 있으므로, 그 전에 맨 아래였는지(stickRef)로 판단
    if (grew && stickRef.current) requestAnimationFrame(() => scrollToBottom(true));
  }, [lastId]);

  // ─── 보내기 ───
  const addFiles = useCallback(
    (files: File[]) => {
      if (files.length === 0) return;
      add(nameClipboardFiles(files));
      stickRef.current = true;
      requestAnimationFrame(() => scrollToBottom(true));
    },
    [add],
  );

  const sendText = async (text: string): Promise<boolean> => {
    try {
      const { item } = await api<{ item: FileItem }>("/api/notes", "POST", { text, device });
      stickRef.current = true;
      setSent((s) => [...s, { item, stamp: stampRef.current }]);
      refresh();
      return true;
    } catch (e) {
      toast((e as Error).message === "quota_exceeded" ? "저장 공간이 부족해" : "보내지 못했어 — 연결을 확인해줘", "error");
      return false;
    }
  };

  // 화면 어디에든 붙여넣기: 파일·스크린샷은 바로 보내고, 글은 작성 칸에 넣는다
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []);
      if (files.length > 0) {
        e.preventDefault();
        addFiles(files);
        return;
      }
      if ((e.target as HTMLElement | null)?.closest?.("input, textarea, [contenteditable]")) return;
      const text = e.clipboardData?.getData("text/plain");
      if (!text || !inputRef.current) return;
      e.preventDefault();
      inputRef.current.focus();
      document.execCommand("insertText", false, text);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [addFiles]);

  // 끌어 넣기 — 폴더째 넣으면 같은 구조의 폴더를 만들어 담는다
  const onDropped = useCallback(
    async (dropped: DroppedFile[]) => {
      if (dropped.length === 0) return;
      try {
        addTo(await placeDropped(dropped, null, folders));
        stickRef.current = true;
        requestAnimationFrame(() => scrollToBottom(true));
      } catch {
        toast("폴더를 만들지 못했어 — 연결을 확인해줘", "error");
      }
    },
    [addTo, folders, toast],
  );
  const dragging = useFileDrop(onDropped);

  // ─── 검색·필터 (주소의 ?q= · ?kind= 로) ───
  const hrefFor = (next: { q?: string; kind?: string }) => {
    const params = new URLSearchParams();
    const q = next.q ?? query;
    const k = next.kind ?? kind;
    if (q) params.set("q", q);
    if (k) params.set("kind", k);
    const qs = params.toString();
    return qs ? `/?${qs}` : "/";
  };
  // 필터를 누르면 결과를 기다리지 않고 누른 칩이 바로 켜지고, 목록은 새 결과가 올 때까지 흐려진다
  const [switching, startSwitch] = useTransition();
  const [activeKind, setActiveKind] = useOptimistic(kind);
  const go = (href: string, nextKind?: string) =>
    startSwitch(() => {
      if (nextKind !== undefined) setActiveKind(nextKind);
      router.replace(href, { scroll: false });
    });
  const [loadingMore, startMore] = useTransition();
  const loadMore = useMemo(
    () => (moreHref ? () => startMore(() => router.replace(moreHref, { scroll: false })) : null),
    [moreHref, router],
  );
  const { shown, sentinel } = useTimelineWindow(
    list,
    `${kind}|${query}`,
    loadingMore ? null : loadMore,
    // 바둑판은 한 줄에 여러 장이라 화면을 채우려면 더 많이 필요하다
    kind === "image" || kind === "video" ? 100 : 40,
  );
  const days = useMemo(() => groupByDay(shown).map((day) => ({ ...day, runs: groupRuns(day.items) })), [shown]);
  const searchTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const onSearch = (value: string) => {
    setSearch(value);
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => go(hrefFor({ q: value.trim() })), 250);
  };

  const folderNames = new Map(folders.map((f) => [f.id, f.name]));
  const filtered = !!query || !!kind;
  const full = (usage.used + usage.trash) / usage.capacity;
  const showJump = !atBottom && lastId > seenId;

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      {/* 필터 줄 */}
      <div
        className="sticky z-20 border-b border-line backdrop-blur-md bg-[color-mix(in_oklab,var(--color-app)_85%,transparent)]"
        style={{ top: "var(--header-h)" }}
      >
        <div className="mx-auto flex min-h-11 w-full max-w-3xl items-center gap-1.5 px-3 pb-1.5">
          {searchOpen ? (
            <div className="flex flex-1 items-center gap-2 rounded-md border border-line bg-surface px-2.5 focus-within:border-accent">
              <Search className="w-4 h-4 shrink-0 text-text-3" aria-hidden />
              <input
                autoFocus
                value={search}
                onChange={(e) => onSearch(e.target.value)}
                placeholder="이름·내용 검색"
                aria-label="검색"
                onKeyDown={(e) => {
                  // Esc — 검색 닫고 다시 전체로
                  if (e.key !== "Escape" || e.nativeEvent.isComposing) return;
                  setSearchOpen(false);
                  if (search) onSearch("");
                  inputRef.current?.focus();
                }}
                className="composer-input min-h-8 min-w-0 flex-1 bg-transparent text-body-s outline-none placeholder:text-text-4"
              />
              <button
                type="button"
                aria-label="검색 닫기"
                className="text-text-3 hover:text-text"
                onClick={() => {
                  setSearchOpen(false);
                  if (search) onSearch("");
                }}
              >
                <X className="w-4 h-4" aria-hidden />
              </button>
            </div>
          ) : (
            <>
              <nav aria-label="종류" className="scrollbar-hidden fade-end flex min-w-0 flex-1 items-center gap-1 overflow-x-auto pr-6">
                {FILTERS.map((f) => (
                  <Link
                    key={f.kind}
                    href={hrefFor({ kind: f.kind })}
                    replace
                    prefetch={false}
                    onClick={(e) => {
                      if (e.metaKey || e.ctrlKey || e.shiftKey) return; // 새 탭으로 열기는 그대로
                      e.preventDefault();
                      // 이미 켜진 칩을 또 누르면 맨 아래(최신)로
                      if (kind === f.kind) return scrollToBottom(true);
                      go(hrefFor({ kind: f.kind }), f.kind);
                      e.currentTarget.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
                    }}
                    aria-current={activeKind === f.kind ? "true" : undefined}
                    className={cn(
                      "pressable shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-caption font-medium",
                      activeKind === f.kind ? "bg-accent/15 text-accent" : "text-text-3 hover:bg-elevated hover:text-text",
                    )}
                  >
                    {f.label}
                  </Link>
                ))}
              </nav>
              <button type="button" aria-label="검색" title="검색" className={iconButtonClass} onClick={() => setSearchOpen(true)}>
                <Search className="w-[18px] h-[18px]" aria-hidden />
              </button>
            </>
          )}
        </div>
      </div>

      {/* 타임라인 */}
      <div
        aria-busy={switching}
        className={cn(
          "mx-auto flex w-full max-w-3xl flex-1 flex-col justify-end gap-2.5 px-3 py-4 [overflow-anchor:none] transition-opacity duration-200",
          // 금방 오면 깜빡이지 않게 조금 기다렸다가 흐린다
          switching && "opacity-50 delay-150",
        )}
      >
        {/* 여기가 가까워지면 이전 항목을 이어서 그리거나 받아온다 */}
        {kind !== "image" && kind !== "video" && <FloatingDate />}
        <div ref={sentinel} aria-hidden className="h-px" />
        {(moreHref || shown.length < list.length) && (
          <p role="status" className="py-2 text-center text-caption text-text-4">
            이전 항목 불러오는 중…
          </p>
        )}

        {list.length === 0 && uploads.length === 0 && (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 py-16 text-center">
            {filtered ? (
              <p className="text-body-s text-text-3">찾는 게 없어.</p>
            ) : (
              <>
                <p className="text-title font-semibold">여기로 보내면 다른 기기에서 바로 보여</p>
                <p className="max-w-xs text-body-s text-text-3">
                  {device === "mobile"
                    ? "＋ 를 눌러 사진·파일을 보내거나, 아래에 글·링크를 써서 보내봐."
                    : "파일을 이 창에 끌어다 놓거나 ⌘V 로 붙여넣고, 글·링크는 아래에 써서 보내봐."}
                </p>
              </>
            )}
          </div>
        )}

        {(kind === "image" || kind === "video") && <PhotoGrid items={shown} actions={actions} />}

        {kind !== "image" && kind !== "video" &&
          days.map((day) => (
            // data-day-label: 스크롤하는 동안 떠 있는 날짜(FloatingDate)가 읽는다
            <section key={day.key} data-day-label={dayLabel(day.items[0].createdAt)} className="flex flex-col" suppressHydrationWarning>
              <p className="mt-6 flex items-center gap-3 text-micro font-medium text-text-4" suppressHydrationWarning>
                <span aria-hidden className="h-px flex-1 bg-line" />
                {dayLabel(day.items[0].createdAt)}
                <span aria-hidden className="h-px flex-1 bg-line" />
              </p>
              {day.runs.map((run) => {
                const item = run.items[0];
                return run.items.length > 1 ? (
                  <Album
                    key={item.id}
                    items={run.items}
                    head={run.head}
                    mine={item.device === device}
                    fresh={item.id > initialLastId}
                    actions={actions}
                  />
                ) : (
                  <Bubble
                    key={item.id}
                    item={item}
                    mine={item.device === device}
                    fresh={item.id > initialLastId}
                    actions={actions}
                    head={run.head}
                    tail={run.tail}
                    folderName={item.folderId === null ? undefined : folderNames.get(item.folderId)}
                    query={query}
                  />
                );
              })}
            </section>
          ))}

        {/* 보내는 중 */}
        {uploads.map((u) => (
          <div key={u.key} className="flex flex-row-reverse items-end gap-1.5">
            <div className="w-72 max-w-[82%] overflow-hidden rounded-[1.125rem] rounded-br-md bg-bubble">
              <div className="flex items-center gap-3 py-2.5 pl-2.5 pr-4">
                <KindIcon kind={fileKind(u.name)} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-body-s font-medium">{u.name}</p>
                  <p className={cn("mt-0.5 text-micro tabular-nums", u.status === "error" ? "text-danger" : "text-text-3")}>
                    {u.status === "error"
                      ? u.error
                      : u.status === "queued"
                        ? `대기 중 · ${formatBytes(u.size)}`
                        : u.status === "waiting"
                          ? `연결을 기다리는 중 · ${Math.round(u.progress * 100)}%`
                        : `${Math.round(u.progress * 100)}% · ${formatBytes(u.size)}${u.eta && u.eta >= 5 ? ` · ${formatEta(u.eta)} 남음` : ""}`}
                  </p>
                </div>
              </div>
              <div
                role="progressbar"
                aria-label={`${u.name} 보내는 중`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(u.progress * 100)}
                className="h-1 bg-black/20"
              >
                <div
                  className={cn("h-full transition-[width] duration-200", u.status === "error" ? "bg-danger" : "bg-accent")}
                  style={{ width: `${u.status === "error" ? 100 : u.progress * 100}%` }}
                />
              </div>
            </div>
            <div className="mb-1 flex items-center">
              {u.status === "error" && (
                <button type="button" aria-label="다시 보내기" title="다시 보내기" className={iconButtonClass} onClick={() => retry(u.key)}>
                  <RotateCw className="w-4 h-4" aria-hidden />
                </button>
              )}
              <button type="button" aria-label="취소" title="취소" className={iconButtonClass} onClick={() => cancel(u.key)}>
                <X className="w-4 h-4" aria-hidden />
              </button>
            </div>
          </div>
        ))}
      </div>

      {showJump && (
        <button
          type="button"
          onClick={() => scrollToBottom(true)}
          className="pressable fixed bottom-24 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-caption font-semibold text-accent-ink shadow-float"
        >
          <ArrowDown className="w-4 h-4" aria-hidden />새 항목
        </button>
      )}

      {full >= 0.9 && (
        <p className="mx-auto w-full max-w-3xl px-4 pb-2 text-caption text-danger">
          저장 공간이 거의 찼어 ({formatBytes(usage.used + usage.trash)} / {formatBytes(usage.capacity)}).{" "}
          <Link href="/trash" className="underline underline-offset-2">
            휴지통 비우기
          </Link>
        </p>
      )}

      <Composer
        device={device}
        onSendText={sendText}
        onFiles={addFiles}
        inputRef={inputRef}
        onEditLast={() => {
          const last = list.findLast((i) => i.text !== null && i.device === device);
          if (last) actions.edit(last);
        }}
      />

      {dragging && <DropOverlay label="놓으면 바로 보내" />}

      <ItemDialogs state={itemState} folders={folders} items={list} onNeedMore={loadMore} />
    </div>
  );
}
