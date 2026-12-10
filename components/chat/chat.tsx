"use client";

import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, RotateCw, Search, Upload as UploadIcon, X } from "lucide-react";
import { KindIcon } from "@/components/kind-icon";
import { iconButtonClass } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { fileKind } from "@/lib/file-kind";
import { goLogin } from "@/lib/go-login";
import type { FileItem, Usage } from "@/lib/files";
import { dayKey, dayLabel, formatBytes } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Bubble, type BubbleActions } from "./bubble";
import { copyText } from "./clipboard";
import { Composer } from "./composer";
import { PreviewDialog, RenameDialog } from "./dialogs";
import { useUploads } from "./use-uploads";

const FILTERS = [
  { kind: "", label: "전체" },
  { kind: "note", label: "메모" },
  { kind: "image", label: "사진" },
  { kind: "video", label: "영상" },
  { kind: "doc", label: "문서" },
];

// 다른 기기에서 보낸 게 뜨기까지 걸리는 최대 시간
const POLL_MS = 3000;

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
  });
  if (res.status === 401) {
    goLogin();
    throw new Error("unauthenticated");
  }
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "failed");
  return res.json();
}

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
}: {
  items: FileItem[];
  usage: Usage;
  stamp: string;
  device: string;
  query: string;
  kind: string;
  moreHref: string | null;
}) {
  const router = useRouter();
  const toast = useToast();
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // 방금 이 기기에서 보낸 항목 — 서버 목록이 새로 올 때까지 바로 보여준다 (stamp 가 바뀌면 서버 목록에 들어 있음)
  const [sent, setSent] = useState<{ item: FileItem; stamp: string }[]>([]);
  // 휴지통으로 보낸 항목 — 서버 응답을 기다리지 않고 바로 숨긴다
  const [hidden, setHidden] = useState<Set<number>>(new Set());
  const [previewing, setPreviewing] = useState<FileItem | null>(null);
  const [renaming, setRenaming] = useState<FileItem | null>(null);
  const [dragging, setDragging] = useState(false);
  const [search, setSearch] = useState(query);
  const [searchOpen, setSearchOpen] = useState(!!query);

  const known = new Set(items.map((i) => i.id));
  const list = [...items, ...sent.filter((s) => s.stamp === stamp && !known.has(s.item.id)).map((s) => s.item)].filter(
    (i) => !hidden.has(i.id),
  );
  const lastId = list.length ? list[list.length - 1].id : 0;

  // 처음 열 때 있던 항목은 애니메이션 없이, 그 뒤 도착한 것만 떠오르게
  const [initialLastId] = useState(lastId);
  const [atBottom, setAtBottom] = useState(true);
  const [seenId, setSeenId] = useState(lastId);
  const lastIdRef = useRef(lastId);
  // 맨 아래를 보고 있는지 — 그렇다면 새 항목을 따라 내려간다. 내가 보내면 항상 true 로.
  const stickRef = useRef(true);

  const refresh = useCallback(() => router.refresh(), [router]);

  // 최신 stamp 를 이벤트 핸들러·타이머에서 읽기 위한 ref
  const stampRef = useRef(stamp);
  useEffect(() => {
    stampRef.current = stamp;
  }, [stamp]);

  const { uploads, add, cancel, retry } = useUploads(device, (item) => {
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

  useEffect(() => {
    const grew = lastId > lastIdRef.current;
    lastIdRef.current = lastId;
    // 새 항목이 그려진 뒤에는 이미 문서가 길어져 있으므로, 그 전에 맨 아래였는지(stickRef)로 판단
    if (grew && stickRef.current) requestAnimationFrame(() => scrollToBottom(true));
  }, [lastId]);

  // ─── 다른 기기에서 보낸 것 받아오기: 화면이 보이는 동안 몇 초마다 변경 여부만 확인 ───
  useEffect(() => {
    let stopped = false;
    const check = async () => {
      if (stopped || document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/items/state", { cache: "no-store" });
        if (res.status === 401) return goLogin();
        if (!res.ok) return;
        const { stamp: latest } = await res.json();
        if (!stopped && latest !== stampRef.current) refresh();
      } catch {
        // 오프라인 — 다음 주기에 다시
      }
    };
    const timer = setInterval(check, POLL_MS);
    // 다른 앱에 갔다 돌아오면 바로 확인
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [refresh]);

  // ─── 보내기 ───
  const addFiles = useCallback(
    (files: File[]) => {
      if (files.length === 0) return;
      const stampName = new Date().toLocaleString("sv-SE").replace(/:/g, ".");
      add(
        files.map((f) =>
          // 붙여넣은 스크린샷은 이름이 전부 image.png — 구분되게 시각을 붙인다
          f.name === "image.png" ? new File([f], `붙여넣은 이미지 ${stampName}.png`, { type: f.type }) : f,
        ),
      );
      stickRef.current = true;
      requestAnimationFrame(() => scrollToBottom(true));
    },
    [add],
  );

  const sendText = async (text: string): Promise<boolean> => {
    try {
      const { item } = await api<{ item: FileItem }>("/api/notes", {
        method: "POST",
        body: JSON.stringify({ text, device }),
      });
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

  // 화면 어디에든 끌어다 놓기
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files");
    const onEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth++;
      setDragging(true);
    };
    const onOver = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault();
    };
    const onLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      addFiles(Array.from(e.dataTransfer?.files ?? []));
    };
    window.addEventListener("dragenter", onEnter);
    window.addEventListener("dragover", onOver);
    window.addEventListener("dragleave", onLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onEnter);
      window.removeEventListener("dragover", onOver);
      window.removeEventListener("dragleave", onLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, [addFiles]);

  // ─── 항목 동작 ───
  const patch = (id: number, body: object) =>
    api<{ item: FileItem }>(`/api/files/${id}`, { method: "PATCH", body: JSON.stringify(body) });
  const failed = () => toast("하지 못했어 — 연결을 확인해줘", "error");

  const actions: BubbleActions = {
    copy: async (item) => {
      toast((await copyText(item.text ?? "")) ? "복사했어" : "복사하지 못했어", undefined);
    },
    preview: setPreviewing,
    rename: setRenaming,
    share: async (item) => {
      const link = (item.shareToken ? Promise.resolve(item.shareToken) : patch(item.id, { shared: true }).then((r) => r.item.shareToken!)).then(
        (token) => `${window.location.origin}/s/${token}`,
      );
      const ok = await copyText(link);
      if (ok) toast("공유 링크를 복사했어 — 링크를 아는 사람은 누구나 받을 수 있어");
      else toast("링크를 복사하지 못했어", "error");
      refresh();
    },
    unshare: async (item) => {
      try {
        await patch(item.id, { shared: false });
        toast("공유를 껐어 — 이전 링크는 더 이상 열리지 않아");
        refresh();
      } catch {
        failed();
      }
    },
    trash: async (item) => {
      const setVisible = (visible: boolean) =>
        setHidden((h) => {
          const next = new Set(h);
          if (visible) next.delete(item.id);
          else next.add(item.id);
          return next;
        });
      setVisible(false);
      try {
        await patch(item.id, { deleted: true });
        refresh();
        toast("휴지통으로 옮겼어", "ok", {
          label: "되돌리기",
          onClick: async () => {
            try {
              await patch(item.id, { deleted: false });
              setVisible(true);
              refresh();
            } catch {
              failed();
            }
          },
        });
      } catch {
        setVisible(true);
        failed();
      }
    },
  };

  const rename = async (item: FileItem, name: string) => {
    try {
      await patch(item.id, { name });
      refresh();
    } catch {
      failed();
    }
  };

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
  const searchTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const onSearch = (value: string) => {
    setSearch(value);
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => router.replace(hrefFor({ q: value.trim() })), 300);
  };

  const filtered = !!query || !!kind;
  const full = (usage.used + usage.trash) / usage.capacity;
  const showJump = !atBottom && lastId > seenId;

  return (
    <div className="flex flex-1 flex-col">
      {/* 필터 줄 */}
      <div
        className="sticky z-20 border-b border-line backdrop-blur-md bg-[color-mix(in_oklab,var(--color-app)_85%,transparent)]"
        style={{ top: "var(--header-h)" }}
      >
        <div className="mx-auto flex h-11 w-full max-w-3xl items-center gap-1.5 px-3">
          {searchOpen ? (
            <div className="flex flex-1 items-center gap-2 rounded-md border border-line bg-surface px-2.5 focus-within:border-accent">
              <Search className="w-4 h-4 shrink-0 text-text-3" aria-hidden />
              <input
                autoFocus
                value={search}
                onChange={(e) => onSearch(e.target.value)}
                placeholder="이름·내용 검색"
                aria-label="검색"
                className="composer-input h-8 min-w-0 flex-1 bg-transparent text-body-s outline-none placeholder:text-text-4"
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
              <nav aria-label="종류" className="flex flex-1 items-center gap-1 overflow-x-auto">
                {FILTERS.map((f) => (
                  <Link
                    key={f.kind}
                    href={hrefFor({ kind: f.kind })}
                    replace
                    aria-current={kind === f.kind ? "true" : undefined}
                    className={cn(
                      "pressable shrink-0 rounded-full px-3 py-1 text-caption font-medium",
                      kind === f.kind ? "bg-accent/15 text-accent" : "text-text-3 hover:bg-elevated hover:text-text",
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
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-end gap-2.5 px-3 py-4">
        {moreHref && (
          <Link href={moreHref} replace scroll={false} className="mx-auto mb-2 rounded-full bg-elevated px-4 py-1.5 text-caption text-text-2 hover:text-text">
            이전 항목 더 보기
          </Link>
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

        {list.map((item, i) => {
          const newDay = i === 0 || dayKey(list[i - 1].createdAt) !== dayKey(item.createdAt);
          return (
            <Fragment key={item.id}>
              {newDay && (
                <p className="my-2 text-center font-mono text-micro text-text-4" suppressHydrationWarning>
                  {dayLabel(item.createdAt)}
                </p>
              )}
              <Bubble item={item} mine={item.device === device} fresh={item.id > initialLastId} actions={actions} />
            </Fragment>
          );
        })}

        {/* 보내는 중 */}
        {uploads.map((u) => (
          <div key={u.key} className="flex flex-row-reverse items-end gap-1.5">
            <div className="w-72 max-w-[82%] overflow-hidden rounded-[1.125rem] rounded-br-md bg-bubble">
              <div className="flex items-center gap-3 py-2.5 pl-2.5 pr-4">
                <KindIcon kind={fileKind(u.name)} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-body-s font-medium">{u.name}</p>
                  <p className={cn("mt-0.5 font-mono text-micro", u.status === "error" ? "text-danger" : "text-text-3")}>
                    {u.status === "error"
                      ? u.error
                      : u.status === "queued"
                        ? `대기 중 · ${formatBytes(u.size)}`
                        : `${Math.round(u.progress * 100)}% · ${formatBytes(u.size)}`}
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

      <Composer device={device} onSendText={sendText} onFiles={addFiles} inputRef={inputRef} />

      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-app/80 p-6 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-accent px-12 py-10 text-accent">
            <UploadIcon className="w-8 h-8" aria-hidden />
            <p className="text-title font-semibold">놓으면 바로 보내</p>
          </div>
        </div>
      )}

      <PreviewDialog item={previewing} onClose={() => setPreviewing(null)} />
      <RenameDialog item={renaming} onClose={() => setRenaming(null)} onRename={rename} />
    </div>
  );
}
