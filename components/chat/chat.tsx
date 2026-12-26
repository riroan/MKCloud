"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useOptimistic, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { flushSync } from "react-dom";
import { ArrowDown, ArrowUpDown, Search, X } from "lucide-react";
import { Button, iconButtonClass } from "@/components/ui/button";
import { Empty } from "@/components/ui/empty";
import { useToast } from "@/components/ui/toast";
import type { FileItem, Usage } from "@/lib/files";
import { dayKey, dayLabel, formatBytes, groupByDay, quoted } from "@/lib/format";
import { fileKind } from "@/lib/file-kind";
import { cn } from "@/lib/utils";
import { ItemDialogs } from "@/components/items/lazy-dialogs";
import { placeDropped } from "@/components/items/drop-upload";
import { useFilterNav } from "@/components/items/use-filter-nav";
import { DropOverlay, nameClipboardFiles, useFileDrop, useLiveRefresh, type DroppedFile } from "@/components/items/live";
import { isLeaving, useLeaving } from "@/components/items/leaving";
import { notifyEnabled } from "@/components/items/notify";
import { SelectionBar } from "@/components/items/selection-bar";
import { useSearchBox } from "@/components/items/use-search-box";
import { useLaunchFiles } from "@/components/items/use-launch";
import { imageSrc } from "@/components/items/api";
import { copyImage, copyText, isBareCopy } from "@/components/items/clipboard";
import { useItemActions } from "@/components/items/use-item-actions";
import { useToday } from "@/components/items/use-today";
import { useDuplicateToast, useUploads } from "@/components/items/use-uploads";
import type { FolderItem } from "@/lib/folders";
import { Bubble } from "./bubble";
import { groupRuns } from "@/lib/chat-runs";
import { Album } from "./album";
import { DayPick } from "./day-pick";
import { FloatingDate } from "./floating-date";
import { Composer } from "./composer";
import { discard, enqueue, retryNote, useOutbox } from "./outbox";
import { OutgoingUploads, PendingBubble } from "./outgoing";
import { savePlace, scrollToPlace } from "./reading-place";
import { scrollToItem, stillAt, useJump } from "./use-jump";
import { PhotoGrid } from "./photo-grid";
import { KeepPlace } from "./keep-place";
import { usePick } from "./use-pick";
import { useTimelineWindow } from "./use-timeline-window";

const FILTERS = [
  { kind: "", label: "전체" },
  { kind: "starred", label: "즐겨찾기" },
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

/** 안 본 개수를 탭 제목에. 맥에 앱으로 설치했으면 독 아이콘에도 (못 하는 브라우저·권한이 없을 때는 조용히) */
function showUnseen(n: number) {
  const base = document.title.replace(/^\(\d+\) /, "");
  document.title = n > 0 ? `(${n}) ${base}` : base;
  void (n > 0 ? navigator.setAppBadge?.(n) : navigator.clearAppBadge?.())?.catch(() => {});
}

// 서버가 시각을 적고 저장을 마칠 때까지 걸릴 수 있는 시간
const SAVE_MS = 50;

type Seen = { id: number; asOf: number };
/** 그 뒤에 새로 온 것인지. 옛 대화를 이어 받으면 더 큰 id 가 들어오지만 새로 온 건 아니라, 저장된 시각도 본다 */
const arrivedAfter = (item: FileItem, seen: Seen) => item.id > seen.id && +new Date(item.createdAt) + SAVE_MS > seen.asOf;

const distanceToBottom = () => document.documentElement.scrollHeight - window.innerHeight - window.scrollY;
const isAtBottom = () => distanceToBottom() <= 160;

// 나에게 보내는 채팅방. 글·파일을 보내면 로그인한 모든 기기에 몇 초 안에 나타난다.
export function Chat({
  items,
  usage,
  stamp,
  asOf,
  device,
  query,
  kind,
  at,
  hasNewer,
  newerHref,
  moreHref,
  olderAt,
  folders,
  kinds,
}: {
  items: FileItem[];
  usage: Usage;
  stamp: string;
  /** 서버가 이 목록을 읽기 시작한 시각 */
  asOf: number;
  device: string;
  query: string;
  kind: string;
  /** "채팅에서 보기" 로 연 항목 (아니면 0) — items 는 그 앞뒤 */
  at: number;
  /** at 일 때 아직 못 받은 더 새로운 것이 있는지, 있으면 이어 받을 주소 (너무 많이 받았으면 없다) */
  hasNewer: boolean;
  newerHref: string | null;
  moreHref: string | null;
  /** 한 화면에 담을 만큼 다 받았는데 더 이전 것이 있으면, 지금 가장 오래된 항목 — 거기서부터 새로 이어 본다 */
  olderAt: number | null;
  folders: FolderItem[];
  /** 가진 항목의 종류들 — 없는 종류의 칩은 보여주지 않는다 */
  kinds: string[];
}) {
  const router = useRouter();
  const toast = useToast();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);

  const filtered = !!query || !!kind;

  // 방금 이 기기에서 보낸 항목 — 서버 목록에 들어올 때까지 바로 보여준다
  const [sent, setSent] = useState<FileItem[]>([]);
  const [searchOpen, setSearchOpen] = useState(!!query);
  const { focus, place: backTo, viewKey } = useJump(`${kind}|${query}`, at);
  useToday(); // 날짜 구분선의 "오늘"·"어제"
  // 옛 대화를 보다가 무언가 보내 최신 대화로 옮겨 가는 중 — 끊겨 있으면 오래 걸릴 수 있으니 보낸 것은 바로 보여준다
  const [leaving, setLeaving] = useState(false);
  const [leftAt, setLeftAt] = useState(at);
  if (leftAt !== at) {
    setLeftAt(at);
    setLeaving(false);
  }
  // 끝까지 내려와 최신에 닿았으면 그 뒤로 새 글이 쌓여도 계속 최신을 보는 것이다 (받는 개수를 넘으면 이어 받을 뿐)
  const [reached, setReached] = useState({ viewKey, yes: !hasNewer });
  if (reached.viewKey !== viewKey || (!hasNewer && !reached.yes)) setReached({ viewKey, yes: !hasNewer });
  // 옛 대화를 보는 중이라 맨 아래가 최신이 아니다
  const detached = hasNewer && !(reached.yes && newerHref);
  // `/` — 검색 열기 (글을 쓰는 중이 아닐 때, 파일 보기와 같게)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if ((e.target as Element).closest?.("input, textarea, [contenteditable], [role=dialog][data-state=open], [role=menu]")) return;
      if (e.key !== "/") {
        // 그냥 치기 시작하면 글 칸에 (한글 첫 자모는 "Process" 로 온다). Space 는 단추를 누르거나 화면을 내리는 것
        const typing = (e.key.length === 1 && e.key !== " ") || e.key === "Process";
        if (typing && !e.repeat && !document.querySelector("[role=dialog][data-state=open], [data-selecting]")) inputRef.current?.focus();
        return;
      }
      e.preventDefault();
      // 벌써 열려 있으면 autoFocus 가 듣지 않는다. 열린 것을 또 열면 그 갱신이 뒤에 오는 닫기(useSearchBox)를 덮기도 한다
      if (searchInput.current) searchInput.current.focus();
      else setSearchOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const refresh = useLiveRefresh(stamp);
  const itemState = useItemActions(refresh, items);
  const { actions, applyLocal } = itemState;

  const list = useMemo(() => {
    const known = new Set(items.map((i) => i.id));
    // 보낸 뒤에 읽은 목록에 없으면 지웠거나 필터에 안 맞는 것. 보내기 전에 읽기 시작한 목록이 늦게 온 거라면 아직 보여준다
    const notYet = (s: FileItem) => +new Date(s.createdAt) + SAVE_MS > asOf;
    if (detached && !leaving) return applyLocal(items);
    return applyLocal([...items, ...sent.filter((s) => !known.has(s.id) && notYet(s))]);
  }, [items, sent, asOf, applyLocal, detached, leaving]);
  const lastId = list.length ? list[list.length - 1].id : 0;

  // 처음 열 때 있던 항목은 애니메이션 없이, 그 뒤 도착한 것만 떠오르게
  const [openedAt] = useState(asOf);
  const isFresh = (item: FileItem) => +new Date(item.createdAt) > openedAt && !sentIds.has(item.id);
  const [atBottom, setAtBottom] = useState(true);
  const [seenId, setSeenId] = useState(lastId);
  const lastIdRef = useRef(lastId);
  // 맨 아래를 보고 있는지 — 그렇다면 새 항목을 따라 내려간다. 내가 보내면 항상 true 로.
  const stickRef = useRef(true);
  const lastYRef = useRef(0);
  // 지금 부드럽게 내려가는 중인지
  const goingDown = useRef(false);
  const follow = useCallback(() => {
    goingDown.current = true;
    requestAnimationFrame(() => scrollToBottom(true));
  }, []);

  const [switching, startSwitch] = useTransition();
  // "채팅에서 보기" 도 같은 이동으로 다룬다
  const showInChat = useCallback((id: number) => startSwitch(() => router.push(`/?at=${id}`)), [router, startSwitch]);

  const tellDuplicate = useDuplicateToast((item) => showInChat(item.id));
  const { uploads, add, addTo, cancel, retry } = useUploads(device, ({ item, duplicate, restored }) => {
    if (duplicate) {
      if (restored) refresh();
      return tellDuplicate(item, restored);
    }
    stickRef.current = isAtBottom() || stickRef.current;
    setSent((s) => [...s, item]);
    refresh();
  });

  // ─── 스크롤: 처음엔 맨 아래(최신). 새 항목이 오면 맨 아래에 있을 때만 따라 내려간다 ───
  useLayoutEffect(() => {
    const place = (flash = false) => (backTo ? scrollToPlace(backTo) : focus ? scrollToItem(focus, flash) : scrollToBottom());
    stickRef.current = !focus;
    place();
    // 다른 화면에서 넘어온 거면 Next 가 바로 뒤에 맨 위로 되돌린다 — 그다음, 그려지기 전에 한 번 더
    queueMicrotask(() => place(true));
  }, [viewKey, focus, backTo]);

  // 읽던 자리를 적어 둔다 — 스크롤이 멈췄을 때, 그리고 목록을 새로 받았을 때 (Next 가 기록을 새로 쓰면서 지운다)
  const resting = useRef<ReturnType<typeof setTimeout>>(undefined);
  const savedItems = useRef(items);
  const rememberPlace = useCallback(
    (wait = 200) => {
      const save = () => stillAt(viewKey) && savePlace(viewKey, isAtBottom());
      clearTimeout(resting.current);
      if (wait) resting.current = setTimeout(save, wait);
      else save();
    },
    [viewKey],
  );
  useEffect(() => {
    rememberPlace(savedItems.current === items ? undefined : 0);
    savedItems.current = items;
    return () => clearTimeout(resting.current);
  }, [items, rememberPlace]);

  // 어디를 보여줄지는 여기서 정한다 — 뒤로 가면 브라우저가 예전 스크롤 값을 얹어 자리가 어긋난다 (그때와 그린 개수가 다르다)
  useEffect(() => {
    history.scrollRestoration = "manual";
    return () => {
      history.scrollRestoration = "auto";
    };
  }, []);

  useEffect(() => {
    lastYRef.current = window.scrollY;
    const onScroll = () => {
      const bottom = isAtBottom();
      // 부드럽게 내려가는 도중에도 스크롤 이벤트가 온다 — 위로 올렸을 때만 그만 따라간다
      if (bottom) stickRef.current = true;
      else if (window.scrollY < lastYRef.current) stickRef.current = false;
      if (window.scrollY < lastYRef.current || distanceToBottom() < 4) goingDown.current = false;
      lastYRef.current = window.scrollY;
      setAtBottom(bottom);
      if (bottom) setSeenId(lastIdRef.current);
      rememberPlace();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [rememberPlace]);

  // 폰을 돌리거나 창·글자 크기가 바뀌면 대화 높이가 달라진다 — 최신을 보던 중이면 계속 최신이 보이게
  const probe = useRef<HTMLSpanElement>(null);
  // 옛 대화를 이어 받는 중이면 맨 아래는 최신이 아니라 아직 안 읽은 곳이다
  const detachedRef = useRef(detached);
  useEffect(() => {
    detachedRef.current = detached;
  }, [detached]);
  useEffect(() => {
    const keep = () => {
      if (!stickRef.current || detachedRef.current) return;
      if (goingDown.current) follow();
      else scrollToBottom();
    };
    // 글자 크기는 알려주는 이벤트가 없어서 1rem 짜리 요소의 크기로 안다
    const observer = new ResizeObserver(keep);
    if (probe.current) observer.observe(probe.current);
    // 여러 줄을 써서 작성 칸이 커지면 그만큼 마지막 말풍선을 가린다
    if (inputRef.current) observer.observe(inputRef.current);
    window.addEventListener("resize", keep);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", keep);
    };
  }, [follow]);

  // 보던 자리를 지키려고 스크롤을 옮긴 건 사용자가 올린 게 아니다. 내려가던 중이었다면 그게 취소됐으니 마저 내려간다
  const onPlaceKept = (moved: boolean) => {
    // 맨 아래를 보고 있었으면 맨 아래가 보던 자리다 — 앞에 사진이 붙으면 바둑판 줄이 다시 짜여 끝줄이 밀려난다.
    // (새 항목이 온 것은 여기서 튀지 않고 아래에서 부드럽게 따라간다)
    if (!goingDown.current && stickRef.current && !detached && lastIdRef.current === lastId) scrollToBottom();
    if (!moved) return;
    lastYRef.current = window.scrollY;
    if (goingDown.current) follow();
  };

  // ─── 다른 탭을 보는 사이 들어온 항목 수를 탭 제목에 — "(2) MKCloud" ───
  // hiddenSince: 탭이 가려진 순간의 마지막 항목 id 와 그 목록을 읽은 시각 (보고 있으면 null)
  const [hiddenSince, setHiddenSince] = useState<Seen | null>(null);
  const asOfRef = useRef(asOf);
  useEffect(() => {
    asOfRef.current = asOf;
  }, [asOf]);
  useEffect(() => {
    const onVisibility = () => setHiddenSince(document.hidden ? { id: lastIdRef.current, asOf: asOfRef.current } : null);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);
  const sentIds = new Set(sent.map((s) => s.id));
  const { root: pickRoot, ...pick } = usePick(list, viewKey);
  const clearPicked = pick.clear;
  useEffect(() => {
    if (!pick.selecting) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as Element).closest?.("input, textarea") || document.querySelector('[role="dialog"], [role="menu"]')) return;
      if (e.key === "Escape") pick.clear();
      else if (e.key === "Delete" || (e.key === "Backspace" && e.metaKey)) {
        e.preventDefault();
        pick.clear(actions.trash(pick.picked));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const unseen = hiddenSince === null ? 0 : list.filter((i) => arrivedAfter(i, hiddenSince) && !sentIds.has(i.id)).length;
  useEffect(() => showUnseen(unseen), [unseen]);

  // 가려진 사이 다른 기기에서 온 항목은 시스템 알림으로도 (설정에서 켰을 때만)
  const notifiedRef = useRef<Seen>({ id: lastId, asOf });
  useEffect(() => {
    const fresh = list.filter((i) => arrivedAfter(i, notifiedRef.current) && !sentIds.has(i.id));
    notifiedRef.current = { id: Math.max(notifiedRef.current.id, lastId), asOf };
    if (fresh.length === 0 || !document.hidden || !notifyEnabled()) return;
    const latest = fresh[fresh.length - 1];
    const body = (latest.text ?? latest.name).slice(0, 120);
    const n = new Notification(fresh.length > 1 ? `새 항목 ${fresh.length}개` : "MKCloud", { body, tag: "mkcloud-new" });
    n.onclick = () => {
      window.focus();
      n.close();
    };
  });

  const wasDetached = useRef(detached);
  useEffect(() => {
    // 옛 대화를 보다 이어 받은 것은 새로 온 게 아니다
    const grew = lastId > lastIdRef.current && !wasDetached.current;
    wasDetached.current = detached;
    lastIdRef.current = lastId;
    // 새 항목이 그려진 뒤에는 이미 문서가 길어져 있으므로, 그 전에 맨 아래였는지(stickRef)로 판단
    if (grew && stickRef.current) follow();
  }, [lastId, detached, follow]);

  // ─── 보내기 ───
  // 보낸 것이 보이게 맨 아래로. 옛 대화를 보던 중이면 최신 대화로 돌아가서
  // 필터·검색에 걸리지 않는 것을 보냈으면 필터를 풀고 — 보냈는데 안 보이면 사라진 것 같다
  const toLatest = useCallback((sending: string[]) => {
    stickRef.current = true;
    const visible = !query && (!kind || sending.every((k) => k === kind));
    if (detached) setLeaving(true);
    if (detached || !visible) {
      startSwitch(() => router.replace("/", { scroll: false }));
    }
    follow();
  }, [detached, query, kind, router, follow, startSwitch]);
  const addFiles = useCallback(
    (files: File[]) => {
      if (files.length === 0) return;
      add(nameClipboardFiles(files));
      toLatest(files.map((f) => fileKind(f.name)));
    },
    [add, toLatest],
  );
  useLaunchFiles(addFiles);

  // ─── 글: 누르는 즉시 말풍선으로 보이고 뒤에서 보낸다 (outbox.ts) ───
  const pendingNotes = useOutbox((item) => {
    stickRef.current = isAtBottom() || stickRef.current;
    setSent((s) => [...s, item]);
    refresh();
  });
  // ⌘C — 폰에서 방금 보낸 것을 맥에서 바로 붙여넣게, 아무것도 고르지 않았으면 마지막 글·사진을 복사한다
  const copyLatest = async () => {
    const done = (ok: boolean, item: { name: string; text: string | null }) => {
      const what = (item.text ?? item.name).replace(/\s+/g, " ").trim();
      if (!ok) return toast("복사하지 못했어", "error");
      toast(`마지막 ${item.text !== null ? "글을" : "사진을"} 복사했어 — ${what.length > 24 ? `${what.slice(0, 24)}…` : what}`);
    };
    // 아직 보내는 중인 글이 맨 아래에 있으면 그것
    const pending = pendingNotes.at(-1);
    if (pending) return done(await copyText(pending.text), { name: "", text: pending.text });
    const shown = list.at(-1);
    if (!shown) return;
    // 막 깨어난 맥은 방금 온 것을 아직 못 받았을 수 있다 — 서버의 마지막을 물어보고, 안 되면 보이는 것으로
    const latest: Promise<FileItem> = filtered
      ? Promise.resolve(shown)
      : fetch("/api/files?limit=1", { cache: "no-store", signal: AbortSignal.timeout(1500) })
          .then((r) => r.json())
          .then((r) => r.items[0] ?? shown)
          .catch(() => shown);
    const textOf = (item: FileItem) => item.text ?? Promise.reject(new Error("not_text"));
    const imageOf = (item: FileItem) => (item.kind === "image" ? imageSrc(item) : Promise.reject(new Error("not_image")));
    // 사파리는 키를 누른 바로 그때 불러야 받아 준다 — 보이는 것과 같은 종류라고 보고 먼저 부른다
    let ok = shown.text !== null ? await copyText(latest.then(textOf)) : shown.kind === "image" && (await copyImage(latest.then(imageOf)));
    const item = await latest;
    if (item.text === null && item.kind !== "image") return toast("마지막 항목은 글이나 사진이 아니라 복사할 수 없어", "error");
    if (!ok) ok = item.text !== null ? await copyText(item.text) : await copyImage(imageSrc(item));
    done(ok, item);
  };
  useEffect(() => {
    if (pick.selecting || detached) return; // 고른 게 있으면 SelectionBar 가 받는다
    const onKey = (e: KeyboardEvent) => {
      if (!isBareCopy(e)) return;
      e.preventDefault();
      void copyLatest();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const sendText = (text: string) => {
    enqueue(text, device);
    toLatest(["note"]);
  };

  // 화면 어디에든 붙여넣기: 파일·스크린샷은 바로 보내고, 글은 작성 칸에 넣는다
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []);
      // 엑셀·넘버스의 칸을 복사하면 글과 함께 그 모양의 그림도 온다 — 보내려는 것은 글이다
      const cells = !!e.clipboardData?.getData("text/html") && !!e.clipboardData.getData("text/plain").trim();
      if (files.length > 0 && !cells) {
        e.preventDefault();
        addFiles(files);
        return;
      }
      if ((e.target as HTMLElement | null)?.closest?.("input, textarea, [contenteditable]")) return;
      const text = e.clipboardData?.getData("text/plain");
      if (!text || !inputRef.current) return;
      e.preventDefault();
      flushSync(clearPicked); // 고르는 중에는 작성 칸이 숨어 있어 글을 받지 못한다
      inputRef.current.focus();
      document.execCommand("insertText", false, text);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [addFiles, clearPicked]);

  // 끌어 넣기 — 폴더째 넣으면 같은 구조의 폴더를 만들어 담는다
  const onDropped = useCallback(
    async (dropped: DroppedFile[]) => {
      if (dropped.length === 0) return;
      try {
        addTo(await placeDropped(dropped, null, (n) => toast(`폴더 ${n}개를 만드는 중…`)));
        toLatest(dropped.map((d) => fileKind(d.file.name)));
      } catch {
        toast("폴더를 만들지 못했어 — 연결을 확인해줘", "error");
      }
    },
    [addTo, toast, toLatest],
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
  const [activeKind, setActiveKind] = useOptimistic(kind);
  // 달력에서 고른 날로
  const toDay = async (day: string) => {
    const item = await fetch(`/api/items/day?d=${day}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((r) => r?.item ?? null, () => null);
    if (!stillAt(viewKey) || isLeaving()) return; // 기다리는 사이 다른 화면으로 갔다
    if (!item) return toast("그 날짜로 가지 못했어 — 연결을 확인해줘", "error");
    const found = dayKey(item.createdAt);
    if (found !== day) toast(`그날은 없어서 ${dayLabel(item.createdAt)}로 왔어`);
    if (item.id === at) scrollToItem(at, true);
    else showInChat(item.id);
  };
  const navigate = useFilterNav(filtered);
  const go = (href: string, nextKind?: string) =>
    startSwitch(() => {
      if (nextKind !== undefined) setActiveKind(nextKind);
      navigate(href, href !== "/");
    });
  // 켜진 칩이 화면 밖에 있으면 (설정에서 종류를 눌러 왔을 때) 걸러 보고 있는 줄 모른다
  const chips = useRef<HTMLElement>(null);
  useEffect(() => {
    const on = chips.current?.querySelector<HTMLElement>("[aria-current]");
    if (!on || !chips.current) return;
    const { left, right } = on.getBoundingClientRect();
    const box = chips.current.getBoundingClientRect();
    if (left < box.left || right > box.right - 24) chips.current.scrollLeft += (left + right - box.left - box.right) / 2;
  }, [kind, searchOpen]);
  const [loadingMore, startMore] = useTransition();
  const [loadingNewer, startNewer] = useTransition();
  // 화면을 옮겨 가는 중(switching)에 이어 받기를 하면 그 이동이 취소된다 — 그동안은 받지 않는다
  const gaveUp = useLeaving(items);
  const loadMore = useMemo(
    () => (moreHref && !switching ? () => stillAt(viewKey) && !isLeaving() && startMore(() => router.replace(moreHref, { scroll: false })) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- gaveUp: 건너뛴 이어 받기를 다시 하게
    [moreHref, switching, viewKey, router, gaveUp],
  );
  const loadNewer = useMemo(
    () => (newerHref && !switching && !loadingNewer ? () => stillAt(viewKey) && !isLeaving() && startNewer(() => router.replace(newerHref, { scroll: false })) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 위와 같다
    [newerHref, switching, loadingNewer, viewKey, router, gaveUp],
  );
  const { shown, sentinel } = useTimelineWindow(
    list,
    viewKey,
    loadingMore ? null : loadMore,
    // 바둑판은 한 줄에 여러 장이라 화면을 채우려면 더 많이 필요하다
    kind === "image" || kind === "video" ? 100 : 40,
    focus,
    itemState.previewing?.id,
  );
  // 옛 대화를 보며 내려가면 다음 것을 이어 받는다
  const newerSentinel = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (!loadNewer) return;
    if (!detached) return void loadNewer(); // 최신을 보고 있는데 받는 개수를 넘었다
    const el = newerSentinel.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && loadNewer(), { rootMargin: "0px 0px 1500px 0px" });
    observer.observe(el);
    return () => observer.disconnect();
  }, [loadNewer, detached]);
  const days = useMemo(() => groupByDay(shown).map((day) => ({ ...day, runs: groupRuns(day.items) })), [shown]);
  const [search, onSearch] = useSearchBox(query, String(at), (q) => go(hrefFor({ q })), (q) => setSearchOpen(!!q));

  const folderNames = new Map(folders.map((f) => [f.id, f.name]));
  const full = (usage.used + usage.trash) / usage.capacity;
  const showLatest = at !== 0 && !leaving && (detached || !atBottom);
  const showJump = !atBottom && lastId > seenId;

  return (
    // data-selecting: 여러 개 고르는 중 (globals.css .pick-mark)
    <div className="flex min-w-0 flex-1 flex-col" data-selecting={pick.selecting ? "" : undefined}>
      <span ref={probe} aria-hidden className="pointer-events-none invisible fixed left-0 top-0 h-[1rem] w-full" />
      {/* 필터 줄 */}
      <div
        className="bleed-x sticky z-20 border-b border-line backdrop-blur-md bg-[color-mix(in_oklab,var(--color-app)_85%,transparent)]"
        style={{ top: "var(--header-h)" }}
      >
        <div className="mx-auto flex min-h-11 w-full max-w-3xl items-center gap-1.5 px-3 pb-1.5">
          {searchOpen ? (
            <div className="flex flex-1 items-center gap-2 rounded-md border border-line bg-surface px-2.5 focus-within:border-accent">
              <Search className="w-4 h-4 shrink-0 text-text-3" aria-hidden />
              {/* 칩 줄이 검색 칸에 가려 있다 — 무엇 안에서 찾는지, 누르면 전체에서 */}
              {activeKind && (
                <button
                  type="button"
                  title="전체에서 찾기"
                  aria-label={`${FILTERS.find((f) => f.kind === activeKind)?.label}에서만 찾는 중 — 전체에서 찾기`}
                  className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-accent/15 px-2 py-0.5 text-caption font-medium text-accent"
                  onClick={() => {
                    go(hrefFor({ kind: "" }), "");
                    searchInput.current?.focus();
                  }}
                >
                  {FILTERS.find((f) => f.kind === activeKind)?.label}
                  <X className="h-3 w-3" aria-hidden />
                </button>
              )}
              <input
                ref={searchInput}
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
              <nav ref={chips} data-same-view aria-label="종류" className="scrollbar-hidden fade-end flex min-w-0 flex-1 items-center gap-1 overflow-x-auto pr-6">
                {FILTERS.filter((f) => !f.kind || f.kind === kind || kinds.includes(f.kind)).map((f) => (
                  <Link
                    key={f.kind}
                    href={hrefFor({ kind: f.kind })}
                    replace
                    prefetch={false}
                    onClick={(e) => {
                      if (e.metaKey || e.ctrlKey || e.shiftKey) return; // 새 탭으로 열기는 그대로
                      e.preventDefault();
                      // 이미 켜진 칩을 또 누르면 맨 아래(최신)로
                      if (kind === f.kind) return at ? go("/") : scrollToBottom(true);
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
                <Search className="w-4.5 h-4.5" aria-hidden />
              </button>
            </>
          )}
        </div>
      </div>

      {/* 타임라인 */}
      <main
        aria-busy={switching}
        ref={pickRoot}
        {...pick.handlers}
        className={cn(
          "mx-auto flex w-full max-w-3xl flex-1 flex-col justify-end gap-2.5 px-3 py-4 [overflow-anchor:none] transition-opacity duration-200",
          // 금방 오면 깜빡이지 않게 조금 기다렸다가 흐린다
          switching && "opacity-50 delay-150",
        )}
      >
        {/* 여기가 가까워지면 이전 항목을 이어서 그리거나 받아온다 */}
        {kind !== "image" && kind !== "video" && <FloatingDate onPick={toDay} />}
        <div ref={sentinel} aria-hidden className="h-px" />
        <KeepPlace first={shown[0]?.id} count={shown.length} viewKey={viewKey} onKept={onPlaceKept} />
        {olderAt && shown.length === list.length && (
          <Link href={`/?at=${olderAt}`} className="self-center rounded-full bg-elevated px-4 py-2 text-caption font-semibold text-text-2">
            더 이전 대화 보기
          </Link>
        )}
        {(moreHref || shown.length < list.length) && (
          <p role="status" className="py-2 text-center text-caption text-text-4">
            이전 항목 불러오는 중…
          </p>
        )}

        {list.length === 0 && uploads.length === 0 && pendingNotes.length === 0 && (
          filtered ? (
            <Empty
              icon={Search}
              title={query ? `${quoted(query, "을", "를")} 찾지 못했어` : "아직 없어"}
              action={
                query && kind ? (
                  <Button variant="tonal" onClick={() => go(hrefFor({ kind: "" }), "")}>
                    전체에서 찾기
                  </Button>
                ) : null
              }
            >
              {query && "이름과 글 내용에서 찾아. 휴지통에 있는 건 나오지 않아."}
            </Empty>
          ) : (
            <Empty icon={ArrowUpDown} title="여기로 보내면 다른 기기에서 바로 보여">
              {device === "mobile"
                ? "＋ 를 눌러 사진·파일을 보내거나, 아래에 글·링크를 써서 보내봐."
                : "파일을 이 창에 끌어다 놓거나 ⌘V 로 붙여넣고, 글·링크는 아래에 써서 보내봐."}
            </Empty>
          )
        )}

        {(kind === "image" || kind === "video") && <PhotoGrid items={shown} actions={actions} picked={pick.ids} />}

        {kind !== "image" && kind !== "video" &&
          days.map((day) => (
            // data-day-label: 스크롤하는 동안 떠 있는 날짜(FloatingDate)가 읽는다
            <section key={day.key} data-day={day.key} data-day-label={dayLabel(day.items[0].createdAt)} className="flex flex-col" suppressHydrationWarning>
              <p className="mt-6 flex items-center gap-1 text-micro font-medium text-text-4" suppressHydrationWarning>
                <span aria-hidden className="h-px flex-1 bg-line" />
                <span className="relative -my-1 rounded-full px-2 py-1 transition-colors has-focus-visible:text-text hover:text-text">
                  {dayLabel(day.items[0].createdAt)}
                  <DayPick day={day.key} onPick={toDay} />
                </span>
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
                    fresh={isFresh(item)}
                    actions={actions}
                    picked={pick.selecting ? run.items.filter((i) => pick.ids.has(i.id)).map((i) => i.id).join() : ""}
                    onPick={pick.toggle}
                  />
                ) : (
                  <Bubble
                    key={item.id}
                    item={item}
                    mine={item.device === device}
                    fresh={isFresh(item)}
                    actions={actions}
                    head={run.head}
                    tail={run.tail}
                    folderName={item.folderId === null ? undefined : folderNames.get(item.folderId)}
                    query={query}
                    onShowInChat={filtered ? showInChat : undefined}
                    selected={pick.ids.has(item.id)}
                    onPick={pick.toggle}
                  />
                );
              })}
            </section>
          ))}

        {detached && !leaving ? (
          newerHref && (
            <p ref={newerSentinel} role="status" className="py-2 text-center text-caption text-text-4">
              다음 항목 불러오는 중…
            </p>
          )
        ) : (
          <>
            {pendingNotes.map((note) => (
              <PendingBubble key={note.key} note={note} onRetry={() => retryNote(note.key)} onDiscard={() => discard(note.key)} />
            ))}
            <OutgoingUploads uploads={uploads} onRetry={retry} onCancel={cancel} />
          </>
        )}
      </main>

      {full >= 0.9 && (
        <p className="mx-auto w-full max-w-3xl px-4 pb-2 text-caption text-danger">
          저장 공간이 거의 찼어 ({formatBytes(usage.used + usage.trash)} / {formatBytes(usage.capacity)}).{" "}
          <Link href={usage.trash > 0 ? "/trash" : "/files?all=1&sort=size"} className="underline underline-offset-2">
            {usage.trash > 0 ? "휴지통 비우기" : "큰 파일부터 보기"}
          </Link>
        </p>
      )}

      <Composer
        above={
          (showJump || showLatest) && (
            <button
              type="button"
              onClick={() => (detached ? go("/") : scrollToBottom(true))}
              className="pressable visible absolute bottom-full left-1/2 mb-4 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-accent px-4 py-2 text-caption font-semibold text-accent-ink shadow-float"
            >
              <ArrowDown className="w-4 h-4" aria-hidden />
              {showLatest ? "최신 대화로" : "새 항목"}
            </button>
          )
        }
        device={device}
        onSendText={sendText}
        onFiles={addFiles}
        inputRef={inputRef}
        hidden={pick.selecting}
        onEditLast={() => {
          if (detached) return;
          const last = list.findLast((i) => i.text !== null && i.device === device);
          if (last) actions.edit(last);
        }}
      />

      {pick.selecting && (
        <SelectionBar
          picked={pick.picked}
          actions={actions}
          // 걸러 보는 중일 때만 — 대화 전체를 실수로 고르지 않게
          onAll={filtered && pick.picked.length < list.length ? () => pick.toggle(list.filter((i) => !pick.ids.has(i.id)).map((i) => i.id)) : undefined}
          onClear={pick.clear}
        />
      )}

      {dragging && <DropOverlay label="놓으면 바로 보내" />}

      <ItemDialogs state={itemState} folders={folders} items={list} onMoved={pick.clear} onNeedMore={loadMore} onNeedNewer={loadNewer} showInChat={filtered} onShowInChat={showInChat} />
    </div>
  );
}
