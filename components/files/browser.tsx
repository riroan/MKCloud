"use client";

import { Fragment, memo, useCallback, useEffect, useMemo, useOptimistic, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as Menu from "@radix-ui/react-dropdown-menu";
import {
  ArrowDownUp,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Folder,
  FolderInput,
  FolderPlus,
  FolderUp,
  LayoutGrid,
  Link2,
  List,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  Search,
  SlidersHorizontal,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { api, downloadUrl, setDownloadDrag } from "@/components/items/api";
import { ItemDialogs } from "@/components/items/lazy-dialogs";
import { useFilterNav } from "@/components/items/use-filter-nav";
import { useSearchBox } from "@/components/items/use-search-box";
import { useLaunchFiles } from "@/components/items/use-launch";
import { UploadPanel } from "./upload-panel";
import { SelectionBar } from "@/components/items/selection-bar";
import { placeDropped } from "@/components/items/drop-upload";
import { ItemMenu, MenuContent, menuItemClass, useContextMenu } from "@/components/items/item-menu";
import { ItemOpen } from "@/components/items/item-open";
import { DropOverlay, isHiddenName, nameClipboardFiles, NOTHING_TO_UPLOAD, useFileDrop, useLiveRefresh, type DroppedFile } from "@/components/items/live";
import { FolderMoveDialog } from "@/components/items/move-dialog";
import { SHARE_LOST, useItemActions, type ItemActions } from "@/components/items/use-item-actions";
import { sweepFrom, useSweep } from "@/components/items/use-sweep";
import { useDuplicateToast, useUploads } from "@/components/items/use-uploads";
import { Highlight } from "@/components/highlight";
import { Thumb } from "@/components/items/thumb";
import { VideoFrame } from "@/components/items/video-frame";
import { KindIcon } from "@/components/kind-icon";
import { Button, iconButtonClass } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Empty } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { useKeep } from "@/components/ui/use-keep";
import { useSaving } from "@/components/ui/use-saving";
import { useToast } from "@/components/ui/toast";
import { opensInApp } from "@/lib/file-kind";
import type { FileItem } from "@/lib/files";
import { descendantIds, folderPathLabel, folderTrail, type FolderItem } from "@/lib/folders";
import { formatBytes, formatDate, itemTitle, quoted } from "@/lib/format";
import { excerpt, searchTerms } from "@/lib/search";
import { cn } from "@/lib/utils";

import { isLeaving, markLeaving, useLeaving } from "@/components/items/leaving";
import { useToday } from "@/components/items/use-today";
import { useGrow } from "@/components/items/use-grow";
import { sameItemProps } from "@/lib/same-item";

type View = "list" | "grid";
type FolderDialog =
  | { mode: "create" }
  | { mode: "rename"; folder: FolderItem }
  | { mode: "move"; folder: FolderItem }
  | { mode: "delete"; folder: FolderItem }
  | null;

// 앱 안에서 항목을 끌어 폴더에 놓을 때 쓰는 드래그 데이터 형식 (컴퓨터 파일 끌어 넣기와 구분)
const DRAG_TYPE = "application/x-mkcloud-items";
// 뒤에 폴더 번호를 붙인다 — 놓기 전에는 종류 이름만 읽을 수 있어서
const DRAG_FOLDER = "application/x-mkcloud-folder-";

// 다음에 열 때도 같은 보기로 — 서버가 첫 화면을 그 보기로 그리도록 쿠키에 적는다
// 뒤로 가면 Next 가 예전에 받은 화면을 그대로 쓴다 — 그 뒤에 바꾼 보기를 여기 적어 두지 않으면 되돌아간다
let chosenView: View | undefined;
function rememberView(view: View) {
  chosenView = view;
  document.cookie = `mkcloud-view=${view}; path=/; max-age=31536000; samesite=lax`;
}

// ? 를 누르면 보이는 단축키 목록
const SHORTCUTS: [string[], string][] = [
  [["/"], "검색"],
  [["↑", "↓", "←", "→"], "항목 사이 이동"],
  [["Enter"], "열기"],
  [["⌘", "↑"], "위 폴더로"],
  [["Shift", "클릭"], "범위 선택"],
  [["⌘", "A"], "전체 선택"],
  [["⌘", "C"], "고른 글·사진 복사"],
  [["Space"], "고른 항목 훑어보기"],
  [["F2"], "이름 바꾸기"],
  [["Delete"], "휴지통으로 · 폴더 지우기"],
  [["⌘", "Z"], "지우기·옮기기 되돌리기"],
  [["Esc"], "선택 해제"],
  [["?"], "이 목록"],
];


const SORT_LABELS = { date: "최신순", old: "오래된순", name: "이름순", size: "큰 순" } as const;

// 폴더 보기 — 폴더 트리 안의 항목을 리스트 또는 그리드로. 올리면 지금 폴더에 담긴다.
export function Browser({
  folders,
  folderId,
  files,
  counts,
  stamp,
  device,
  query,
  starred,
  shared,
  all,
  sort,
  initialView,
  hasMore,
}: {
  folders: FolderItem[];
  folderId: number | null;
  files: FileItem[];
  counts: Record<string, number>;
  stamp: string;
  device: string;
  query: string;
  starred: boolean;
  shared: boolean;
  /** 폴더 구분 없이 전부 */
  all: boolean;
  sort: keyof typeof SORT_LABELS;
  initialView: View;
  /** 이 화면에 다 싣지 못한 항목이 서버에 더 있는지 */
  hasMore: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const refresh = useLiveRefresh(stamp);
  const itemState = useItemActions(refresh, files);
  const { actions, applyLocal, moveTo } = itemState;
  const tellDuplicate = useDuplicateToast();
  const { uploads, add, addTo, cancel, retry } = useUploads(
    device,
    ({ item, duplicate, restored }) => {
      if (duplicate) tellDuplicate(item, restored);
      if (!duplicate || restored) refresh();
    },
    folderId,
  );

  const [view, setView] = useState<View>(() => chosenView ?? initialView);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  // 다른 폴더·검색으로 옮기면 처음부터 — 돌아왔을 때 잊고 있던 선택이 되살아나지 않게
  const place = [folderId, query, starred, shared, all].join("|");
  const [pickedIn, setPickedIn] = useState(place);
  if (pickedIn !== place) {
    setPickedIn(place);
    setSelected(new Set());
  }
  const [folderDialog, setFolderDialog] = useState<FolderDialog>(null);
  const shownDialog = useKeep(folderDialog); // 닫히는 동안 제목과 내용이 바뀌지 않게
  const [helpOpen, setHelpOpen] = useState(false);
  const [dropTarget, setDropTarget] = useState<number | "root" | null>(null);
  // 깊은 폴더에서는 지금 폴더(맨 끝)가 보이게
  const pathRef = useRef<HTMLElement>(null);
  useEffect(() => {
    pathRef.current?.scrollTo({ left: pathRef.current.scrollWidth });
  }, [folderId]);
  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  // Shift-클릭 범위 선택의 기준 (마지막으로 누른 항목)
  const anchor = useRef<number | null>(null);

  const everywhere = !!query || starred || shared || all;
  const trail = folderTrail(folders, folderId);
  const subfolders = everywhere
    ? query
      ? folders.filter((f) => searchTerms(query).every((t) => f.name.toLowerCase().includes(t.toLowerCase())))
      : []
    : folders.filter((f) => f.parentId === folderId);
  const list = useMemo(() => applyLocal(files), [files, applyLocal]);
  const picked = useMemo(() => (selected.size === 0 ? [] : list.filter((f) => selected.has(f.id))), [list, selected]);
  // 줄(memo)에 넘기는 함수들이 최신 값을 읽는 통로 — 값을 직접 넘기면 하나 고를 때마다 모든 줄이 다시 그려진다
  const latest = useRef({ list, picked, selected });
  useEffect(() => {
    latest.current = { list, picked, selected };
  });

  const addFiles = useCallback((picked: File[]) => add(nameClipboardFiles(picked)), [add]);
  useLaunchFiles(addFiles);
  // 끌어 넣기 — 폴더째 넣으면 지금 폴더 아래에 같은 구조의 폴더를 만들어 담는다
  // 폴더(줄·위치 경로) 위에 놓으면 그 폴더에 담는다 — data-drop-folder 가 붙은 곳
  const onDropped = useCallback(
    async (dropped: DroppedFile[], target?: EventTarget | null) => {
      setDropTarget(null);
      if (dropped.length === 0) return;
      const onFolder = (target as HTMLElement | null)?.closest?.("[data-drop-folder]")?.getAttribute("data-drop-folder");
      const base = onFolder ? (onFolder === "root" ? null : Number(onFolder)) : folderId;
      try {
        addTo(await placeDropped(dropped, base, folders, (n) => toast(`폴더 ${n}개를 만드는 중…`)));
        refresh();
      } catch {
        toast("폴더를 만들지 못했어 — 연결을 확인해줘", "error");
      }
    },
    [addTo, folderId, folders, refresh, toast],
  );
  const dragging = useFileDrop(onDropped);

  // 붙여넣은 파일·스크린샷도 지금 폴더로
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const pasted = Array.from(e.clipboardData?.files ?? []);
      if (pasted.length === 0) return;
      e.preventDefault();
      addFiles(pasted);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [addFiles]);

  // ─── 주소 (?folder= · ?q= · ?starred= · ?shared= · ?sort=) ───
  const hrefFor = (next: { folder?: number | null; q?: string; starred?: boolean; shared?: boolean; all?: boolean; sort?: string }) => {
    const params = new URLSearchParams();
    const folder = next.folder === undefined ? folderId : next.folder;
    const q = next.q ?? query;
    const star = next.starred ?? starred;
    const share = next.shared ?? shared;
    const s = next.sort ?? sort;
    if (folder !== null) params.set("folder", String(folder));
    if (q) params.set("q", q);
    if (star) params.set("starred", "1");
    if (share) params.set("shared", "1");
    if (next.all ?? all) params.set("all", "1");
    if (s !== "date") params.set("sort", s);
    const qs = params.toString();
    return qs ? `/files?${qs}` : "/files";
  };
  // 누른 즉시 반응하고, 목록은 새 결과가 올 때까지 흐려진다
  const [switching, startSwitch] = useTransition();
  const [active, setActive] = useOptimistic({ starred, shared, sort });
  // 아직 결과가 안 온 것에 이어 누르면 거기에 얹는다 — 검색하자마자 별을 눌러도 검색어가 사라지지 않게
  const wanted = useRef<Parameters<typeof hrefFor>[0]>({});
  useEffect(() => {
    if (!switching) wanted.current = {};
  }, [switching]);
  const navigate = useFilterNav(!!query || starred || shared);
  const go = (next: Parameters<typeof hrefFor>[0]) => {
    const all = (wanted.current = { ...wanted.current, ...next });
    startSwitch(() => {
      setActive({ starred: all.starred ?? starred, shared: all.shared ?? shared, sort: (all.sort as typeof sort) ?? sort });
      navigate(hrefFor(all), !!(all.q ?? query) || (all.starred ?? starred) || (all.shared ?? shared));
    });
  };
  const [loadingMore, startMore] = useTransition();
  const viewKey = [folderId, query, starred, shared, all, sort].join("|");
  const gaveUp = useLeaving(files);
  const moreHref = hasMore ? `${hrefFor({})}${hrefFor({}).includes("?") ? "&" : "?"}n=${files.length + 1000}` : null;
  const loadMore = useMemo(
    () => (moreHref && !loadingMore && !switching ? () => !isLeaving() && startMore(() => router.replace(moreHref, { scroll: false })) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- gaveUp: 건너뛴 이어 받기를 다시 하게
    [moreHref, loadingMore, switching, router, gaveUp],
  );
  const seenAt = itemState.previewing ? list.findIndex((f) => f.id === itemState.previewing!.id) + 1 : 0;
  const { count, sentinel } = useGrow(list.length, viewKey, loadMore, seenAt);
  const folderHref = (id: number | null) => hrefFor({ folder: id, q: "", starred: false, shared: false, all: false, ...(all && { sort: "date" }) }); // 전체 보기의 크기순은 거기서만

  const changeView = (next: View) => {
    setView(next);
    rememberView(next);
  };

  // ─── 선택 ───
  // Shift 를 누르고 고르면 마지막으로 고른 항목부터 여기까지 전부 선택 (파인더·드라이브처럼)
  const toggle = useCallback((id: number, range: boolean) => {
    const { list, picked } = latest.current;
    // 고른 게 없으면 예전 기준은 잊는다
    const from = range && picked.length > 0 && anchor.current !== null ? list.findIndex((f) => f.id === anchor.current) : -1;
    const to = list.findIndex((f) => f.id === id);
    anchor.current = id;
    setSelected((s) => {
      // 그새 다른 기기에서 지워 목록에 없는 것은 뺀다 — 되돌렸을 때 몰래 골라져 있지 않게
      const next = new Set(s.size ? list.filter((f) => s.has(f.id)).map((f) => f.id) : []);
      if (from >= 0 && to >= 0) {
        for (const f of list.slice(Math.min(from, to), Math.max(from, to) + 1)) next.add(f.id);
      } else if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  const sweepRoot = useSweep<HTMLElement>({
    order: () => latest.current.list.map((f) => f.id),
    selected: () => new Set(latest.current.picked.map((f) => f.id)),
    select: setSelected,
  });
  const isSelecting = useCallback(() => latest.current.picked.length > 0, []);
  const selectAll = () => setSelected(new Set(list.map((f) => f.id)));
  /** done 이 false 로 끝나면(휴지통·옮기기를 하지 못했으면) 다시 고른 채로 — 그사이 새로 고르지 않았으면 */
  const clearSelection = (done?: Promise<boolean>) => {
    const was = selected;
    setSelected(new Set());
    void done?.then((ok) => ok || setSelected((now) => (now.size === 0 ? was : now)));
  };

  // ─── 단축키: / 검색 · ⌘A 전체 선택 · 화살표 이동 · Space 훑어보기 · F2 이름 바꾸기 · Esc 선택 해제 · Delete 휴지통 ───
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      // 글 쓰는 칸에서는 키를 가로채지 않는다 (체크박스는 괜찮음 — 고른 직후 Esc·Delete 가 먹히게)
      if (target?.closest?.('input:not([type="checkbox"]), textarea, [contenteditable]')) return;
      // 다이얼로그·메뉴가 열려 있으면 그쪽 키가 먼저
      if (document.querySelector('[role="dialog"], [role="menu"]')) return;
      // 고른 게 없으면 화살표로 가 있는 것에 — 마우스로 누른 뒤 남은 포커스는 눈에 안 보이니 셈하지 않는다
      const focused = picked.length === 0 ? document.querySelector<HTMLElement>("main li:has(> .nav-item:focus-visible)") : null;
      const focusedFolder = subfolders.find((f) => String(f.id) === focused?.dataset.folder);
      const focusedItem = list.find((f) => String(f.id) === focused?.dataset.sweep);
      const targets = picked.length > 0 ? picked : focusedItem ? [focusedItem] : [];
      const isDelete = e.key === "Delete" || (e.key === "Backspace" && e.metaKey);
      if (e.key === "?") {
        setHelpOpen(true);
      } else if (e.key === "/") {
        e.preventDefault();
        searchInput.current?.focus();
      } else if (e.code === "KeyA" && (e.metaKey || e.ctrlKey)) {
        // e.code — 한글 입력 상태에서도 ⌘A 가 먹히게
        e.preventDefault();
        selectAll();
      } else if (e.key === " " && targets.length === 1 && (target?.matches?.("a.nav-item") || !target?.closest?.("button, a"))) {
        // 하나 고르거나 화살표로 가서 스페이스 — 맥 파인더의 훑어보기처럼 미리보기 (볼 수 없는 건 정보)
        e.preventDefault();
        if (targets[0].text === null && opensInApp(targets[0].name)) actions.preview(targets[0]);
        else actions.info(targets[0]);
      } else if (e.key === "F2" && focusedFolder && picked.length === 0) {
        e.preventDefault();
        setFolderDialog({ mode: "rename", folder: focusedFolder });
      } else if (e.key === "F2" && targets.length === 1) {
        e.preventDefault();
        if (targets[0].text === null) actions.rename(targets[0]);
        else actions.edit(targets[0]);
      } else if (e.key === "ArrowUp" && (e.metaKey || e.altKey) && trail.length > 0 && !everywhere) {
        // ⌘↑ — 위 폴더로 (파인더처럼)
        e.preventDefault();
        markLeaving();
        router.push(folderHref(trail.length > 1 ? trail[trail.length - 2].id : null));
      } else if (e.key.startsWith("Arrow") && !e.metaKey && !e.altKey) {
        // 화살표로 항목 사이를 옮겨 다니고 Enter 로 연다 (리스트·그리드 모두 화면 위치 기준)
        const next = nearestItem(e.key);
        if (next) {
          e.preventDefault();
          next.focus();
        }
      } else if (e.key === "Escape" && picked.length > 0) {
        clearSelection();
      } else if (isDelete && focusedFolder) {
        e.preventDefault();
        setFolderDialog({ mode: "delete", folder: focusedFolder });
      } else if (isDelete && targets.length > 0) {
        e.preventDefault();
        // 다음 항목으로 포커스를 옮겨 둔다 — 지운 줄과 함께 사라지면 화살표가 맨 위에서 다시 시작한다
        const gone = new Set(targets.map((f) => f.id));
        const last = list.findLastIndex((f) => gone.has(f.id));
        const after = list.slice(last + 1).find((f) => !gone.has(f.id)) ?? list.findLast((f) => !gone.has(f.id));
        if (after) document.querySelector<HTMLElement>(`main [data-sweep="${after.id}"] .nav-item`)?.focus();
        clearSelection(actions.trash(targets));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ─── 끌어서 폴더로 옮기기 ───
  const onDragItem = useCallback((e: React.DragEvent, item: FileItem) => {
    // 선택된 항목을 끌면 선택한 것 전부, 아니면 그 항목만
    const { selected, picked } = latest.current;
    const ids = selected.has(item.id) ? picked.map((p) => p.id) : [item.id];
    e.dataTransfer.setData(DRAG_TYPE, JSON.stringify(ids));
    // 파일 하나는 바탕화면·파인더로 끌어내면 내려받아진다 (크롬)
    if (ids.length === 1 && item.text === null) setDownloadDrag(e, item);
    e.dataTransfer.effectAllowed = "copyMove";
  }, []);
  const onDragFolder = (e: React.DragEvent, folder: FolderItem) => {
    e.dataTransfer.clearData(); // 폴더 링크의 주소가 딸려 가지 않게
    e.dataTransfer.setData(DRAG_FOLDER + folder.id, "1");
    e.dataTransfer.effectAllowed = "move";
  };
  const draggedFolder = (e: React.DragEvent) => {
    const type = e.dataTransfer.types.find((t) => t.startsWith(DRAG_FOLDER));
    return type ? folders.find((f) => String(f.id) === type.slice(DRAG_FOLDER.length)) : undefined;
  };
  // 제자리나 자기 안으로는 옮길 수 없다
  const canPut = (folder: FolderItem, target: number | null) =>
    folder.parentId !== target && (target === null || !descendantIds(folders, folder.id).includes(target));
  const dropProps = (target: number | null) => ({
    "data-drop-folder": target ?? "root",
    onDragOver: (e: React.DragEvent) => {
      // 컴퓨터에서 끌어온 파일 — 놓는 건 창 전체가 받고(useFileDrop), 여기서는 어느 폴더인지만 표시
      if (e.dataTransfer.types.includes("Files")) return setDropTarget(target ?? "root");
      const folder = draggedFolder(e);
      if (folder ? !canPut(folder, target) : !e.dataTransfer.types.includes(DRAG_TYPE)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      setDropTarget(target ?? "root");
    },
    onDragLeave: () => setDropTarget(null),
    onDrop: (e: React.DragEvent) => {
      const raw = e.dataTransfer.getData(DRAG_TYPE);
      setDropTarget(null);
      const folder = draggedFolder(e);
      if (folder && canPut(folder, target)) {
        e.preventDefault();
        return void moveFolder(folder, target);
      }
      if (!raw) return;
      e.preventDefault();
      const ids = new Set<number>(JSON.parse(raw));
      const items = list.filter((f) => ids.has(f.id) && f.folderId !== target);
      if (items.length === 0) return;
      clearSelection(moveTo(items, target, folders.find((f) => f.id === target)?.name ?? ""));
    },
  });
  // 보던 폴더가 다른 기기에서 지워지면 서버가 최상위로 돌려보낸다(?gone=1) — 왜 바뀌었는지 알리고 주소는 지운다
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("gone")) return;
    window.history.replaceState(null, "", "/files");
    toast("보던 폴더는 지워졌어 — 내 파일로 돌아왔어");
  }, [folderId, toast]);
  const isDropTarget = (target: number | null) => dropTarget === (target ?? "root");

  // ─── 폴더 만들기·이름 바꾸기·지우기 ───
  const folderFailed = (e: unknown) => {
    const why = e instanceof Error ? e.message : "";
    const gone = why === "not_found" || why === "folder_not_found";
    if (gone) refresh();
    toast(
      gone ? "다른 기기에서 지운 폴더야" : why === "invalid_parent" ? "그 폴더로는 옮길 수 없어" : "하지 못했어 — 연결을 확인해줘",
      "error",
    );
  };
  const submitFolder = async (name: string) => {
    const dialog = folderDialog;
    try {
      if (dialog?.mode === "create") await api("/api/folders", "POST", { name, parentId: folderId });
      else if (dialog?.mode === "rename") await api(`/api/folders/${dialog.folder.id}`, "PATCH", { name });
      refresh();
      return true;
    } catch (e) {
      folderFailed(e);
      return false;
    }
  };
  const moveFolder = async (folder: FolderItem, parentId: number | null) => {
    try {
      const put = async (to: number | null) => {
        await api(`/api/folders/${folder.id}`, "PATCH", { parentId: to });
        refresh();
      };
      await put(parentId);
      const name = folders.find((f) => f.id === parentId)?.name;
      toast(`"${name ?? "내 파일"}" 폴더로 옮겼어`, "ok", { label: "되돌리기", onClick: () => void put(folder.parentId).catch(folderFailed) });
    } catch (e) {
      folderFailed(e);
    }
  };
  const deleteFolder = async (folder: FolderItem) => {
    setFolderDialog(null);
    try {
      const { trashed, unshared, undo } = await api<{ trashed: number; unshared: number; undo: object }>(`/api/folders/${folder.id}`, "DELETE");
      toast(trashed > 0 ? `폴더를 지웠어 — 안에 있던 ${trashed}개는 휴지통으로` : "폴더를 지웠어", "ok", {
        label: "되돌리기",
        onClick: () =>
          void api("/api/folders/restore", "POST", undo).then(() => {
            refresh();
            if (unshared > 0) toast(SHARE_LOST);
          }, folderFailed),
      });
      refresh();
    } catch (e) {
      folderFailed(e);
    }
  };

  const today = useToday();
  const itemProps = (item: FileItem) => ({
    today,
    item,
    actions,
    selected: selected.has(item.id),
    onToggle: toggle,
    // 검색·즐겨찾기 결과는 여러 폴더에 걸쳐 있으니 어디 있는지 보여준다
    where: everywhere ? folderPathLabel(folders, item.folderId) || "최상위" : undefined,
    query,
    isSelecting,
    onDragItem,
  });

  const subCounts = useMemo(() => {
    const n = new Map<number, number>();
    for (const f of folders) if (f.parentId !== null) n.set(f.parentId, (n.get(f.parentId) ?? 0) + 1);
    return n;
  }, [folders]);
  const empty = subfolders.length === 0 && list.length === 0 && uploads.length === 0;

  const sortChoices = (
    <Menu.RadioGroup
      value={active.sort}
      onValueChange={(value) => {
        // 다음에 열 때도 같은 정렬로
        document.cookie = `mkcloud-sort=${value}; path=/; max-age=31536000; samesite=lax`;
        go({ sort: value });
      }}
    >
      {Object.entries(SORT_LABELS).map(([value, label]) => (
        <Menu.RadioItem key={value} value={value} className={cn(menuItemClass, "justify-between data-[state=checked]:text-text")}>
          {label}
          <Menu.ItemIndicator>
            <Check className="w-4 h-4 text-accent" aria-hidden />
          </Menu.ItemIndicator>
        </Menu.RadioItem>
      ))}
    </Menu.RadioGroup>
  );

  return (
    // data-selecting: 폰에서는 고르는 중일 때만 체크박스가 보인다 (globals.css .select-box)
    <div className="flex min-w-0 flex-1 flex-col" data-selecting={picked.length > 0 ? "" : undefined}>
      {/* 도구 줄 */}
      <div
        role="search"
        data-two-rows
        className="bleed-x sticky z-20 border-b border-line backdrop-blur-md bg-[color-mix(in_oklab,var(--color-app)_85%,transparent)]"
        style={{ top: "var(--header-h)" }}
      >
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-1.5 px-3 pb-2">
          <div className="flex items-center gap-2">
            <div className="flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-md border border-line bg-surface px-2.5 focus-within:border-accent">
              <Search className="w-4 h-4 shrink-0 text-text-3" aria-hidden />
              <SearchField inputRef={searchInput} query={query} place={String(folderId)} onSearch={(q) => go({ q })} />
            </div>
            <button
              type="button"
              aria-label="새 폴더"
              title="새 폴더"
              onClick={() => setFolderDialog({ mode: "create" })}
              className="pressable hidden min-h-9 shrink-0 items-center gap-1.5 rounded-md border border-line bg-elevated px-2.5 py-1 text-caption font-medium hover:border-line-2 sm:flex"
            >
              <FolderPlus className="w-4 h-4" aria-hidden />
              <span className="hidden sm:inline">새 폴더</span>
            </button>
            {/* 폴더 고르기 — 끌어 놓기와 같은 구조로 올린다 (끌어 놓을 수 없는 기기용) */}
            <input
              ref={folderInput}
              type="file"
              hidden
              {...{ webkitdirectory: "" }}
              onChange={(e) => {
                // 끌어 넣기와 같게 숨은 파일·폴더(.git 등)는 뺀다. 고른 폴더 자신은 숨은 것이어도 된다
                const files = Array.from(e.target.files ?? []).filter((f) => !f.webkitRelativePath.split("/").slice(1).some(isHiddenName));
                if (files.length === 0) toast(NOTHING_TO_UPLOAD, "error");
                void onDropped(files.map((file) => ({ file, dir: file.webkitRelativePath.split("/").slice(0, -1) })));
                e.target.value = "";
              }}
            />
            <button
              type="button"
              aria-label="폴더 올리기"
              title="폴더 올리기"
              onClick={() => folderInput.current?.click()}
              className="pressable hidden min-h-9 shrink-0 items-center gap-1.5 rounded-md border border-line bg-elevated px-2.5 py-1 text-caption font-medium hover:border-line-2 sm:flex"
            >
              <FolderUp className="w-4 h-4" aria-hidden />
              <span className="hidden lg:inline">폴더 올리기</span>
            </button>
            <input
              ref={fileInput}
              type="file"
              multiple
              hidden
              onChange={(e) => {
                addFiles(Array.from(e.target.files ?? []));
                e.target.value = "";
              }}
            />
            <button
              type="button"
              aria-label="파일 추가"
              title="파일 추가"
              onClick={() => fileInput.current?.click()}
              className="pressable hidden min-h-9 shrink-0 items-center gap-1.5 rounded-md bg-accent px-3 py-1 text-caption font-semibold text-accent-ink hover:brightness-110 sm:flex"
            >
              <Plus className="w-4 h-4" aria-hidden />
              파일 추가
            </button>
            {/* 폰에서는 세 가지를 ＋ 하나로 */}
            <Menu.Root>
              <Menu.Trigger
                aria-label="추가"
                className="pressable flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-accent text-accent-ink sm:hidden"
              >
                <Plus className="w-5 h-5" aria-hidden />
              </Menu.Trigger>
              <Menu.Portal>
                <MenuContent align="end" sideOffset={6}>
                  <Menu.Item className={menuItemClass} onSelect={() => fileInput.current?.click()}>
                    <Plus className="w-4 h-4" aria-hidden />
                    사진·파일 올리기
                  </Menu.Item>
                  <Menu.Item className={menuItemClass} onSelect={() => folderInput.current?.click()}>
                    <FolderUp className="w-4 h-4" aria-hidden />
                    폴더 올리기
                  </Menu.Item>
                  <Menu.Item className={menuItemClass} onSelect={() => setFolderDialog({ mode: "create" })}>
                    <FolderPlus className="w-4 h-4" aria-hidden />새 폴더
                  </Menu.Item>
                </MenuContent>
              </Menu.Portal>
            </Menu.Root>
          </div>

          {/* 자리가 모자라면 위치 줄과 보기 설정이 두 줄로 나뉜다 */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {/* 위치 */}
            <nav
              aria-label="위치"
              ref={pathRef}
              className="scrollbar-hidden flex min-w-[6rem] flex-1 items-center gap-0.5 overflow-x-auto text-body-s">
              <Link
                href={folderHref(null)}
                {...dropProps(null)}
                className={cn(
                  "shrink-0 whitespace-nowrap rounded-md px-1.5 py-1 font-medium",
                  trail.length === 0 && !everywhere ? "text-text" : "text-text-3 hover:text-text",
                  isDropTarget(null) && "bg-accent/20 text-accent",
                )}
              >
                내 파일
              </Link>
              {!everywhere &&
                trail.map((f, i) => (
                  <span key={f.id} className="flex shrink-0 items-center gap-0.5">
                    <ChevronRight className="w-3.5 h-3.5 text-text-4" aria-hidden />
                    <Link
                      href={folderHref(f.id)}
                      {...dropProps(f.id)}
                      aria-current={i === trail.length - 1 ? "page" : undefined}
                      className={cn(
                        "whitespace-nowrap rounded-md px-1.5 py-1 font-medium",
                        i === trail.length - 1 ? "text-text" : "text-text-3 hover:text-text",
                        isDropTarget(f.id) && "bg-accent/20 text-accent",
                      )}
                    >
                      {f.name}
                    </Link>
                  </span>
                ))}
              {everywhere && (
                <span className="flex shrink-0 items-center gap-0.5 text-text">
                  <ChevronRight className="w-3.5 h-3.5 text-text-4" aria-hidden />
                  <span className="whitespace-nowrap px-1.5 font-medium">{query ? `"${query}" 검색` : [starred && "즐겨찾기", shared && "공유 중"].filter(Boolean).join(" · ") || "모든 파일"}</span>
                </span>
              )}
            </nav>

            <div className="hidden sm:contents">
              <Link
                href={hrefFor({ starred: !starred })}
                replace
                prefetch={false}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                  e.preventDefault();
                  go({ starred: !active.starred });
                }}
                aria-label="즐겨찾기만 보기"
                aria-current={active.starred || undefined}
                title="즐겨찾기만 보기"
                className={cn(iconButtonClass, "shrink-0", active.starred && "bg-kind-doc/15 text-kind-doc hover:text-kind-doc")}
              >
                <Star className={cn("w-4 h-4", active.starred && "fill-current")} aria-hidden />
              </Link>
              <Link
                href={hrefFor({ shared: !shared })}
                replace
                prefetch={false}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                  e.preventDefault();
                  go({ shared: !active.shared });
                }}
                aria-label="공유 중인 것만 보기"
                aria-current={active.shared || undefined}
                title="공유 중인 것만 보기"
                className={cn(iconButtonClass, "shrink-0", active.shared && "bg-accent/15 text-accent hover:text-accent")}
              >
                <Link2 className="w-4 h-4" aria-hidden />
              </Link>
              <Menu.Root>
                <Menu.Trigger
                  aria-label={`정렬: ${SORT_LABELS[active.sort]}`}
                  className="pressable flex min-h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-caption font-medium text-text-2 hover:bg-elevated hover:text-text data-[state=open]:bg-elevated data-[state=open]:text-text"
                >
                  <ArrowDownUp className="w-3.5 h-3.5" aria-hidden />
                  <span className="hidden sm:inline">{SORT_LABELS[active.sort]}</span>
                  <ChevronDown className="hidden w-3.5 h-3.5 text-text-4 sm:block" aria-hidden />
                </Menu.Trigger>
                <Menu.Portal>
                  <MenuContent align="end" className="min-w-36">
                    {sortChoices}
                  </MenuContent>
                </Menu.Portal>
              </Menu.Root>
            </div>
            {/* 폰: 큰 글자에서도 한 줄에 들어가게 거르기와 정렬을 단추 하나에 */}
            <Menu.Root>
              <Menu.Trigger
                aria-label="거르기·정렬"
                className={cn(iconButtonClass, "shrink-0 sm:hidden", (active.starred || active.shared || active.sort !== "date") && "bg-accent/15 text-accent")}
              >
                <SlidersHorizontal className="w-4 h-4" aria-hidden />
              </Menu.Trigger>
              <Menu.Portal>
                <MenuContent align="end" className="min-w-48">
                  {(
                    [
                      ["starred", "즐겨찾기만", Star],
                      ["shared", "공유 중인 것만", Link2],
                    ] as const
                  ).map(([key, label, Icon]) => (
                    <Menu.CheckboxItem
                      key={key}
                      checked={active[key]}
                      onCheckedChange={(on) => go({ [key]: on })}
                      className={cn(menuItemClass, "data-[state=checked]:text-text")}
                    >
                      <Icon className="w-4 h-4" aria-hidden />
                      <span className="flex-1">{label}</span>
                      <Menu.ItemIndicator>
                        <Check className="w-4 h-4 text-accent" aria-hidden />
                      </Menu.ItemIndicator>
                    </Menu.CheckboxItem>
                  ))}
                  <Menu.Separator className="my-1.5 h-px bg-line" />
                  <Menu.Label className="px-2.5 pb-1 pt-0.5 text-caption text-text-3">정렬</Menu.Label>
                  {sortChoices}
                </MenuContent>
              </Menu.Portal>
            </Menu.Root>
            <div role="group" aria-label="보기 방식" className="flex shrink-0 rounded-md bg-elevated p-0.5">
              {(
                [
                  ["list", "리스트", List],
                  ["grid", "그리드", LayoutGrid],
                ] as const
              ).map(([key, label, Icon]) => (
                <button
                  key={key}
                  type="button"
                  aria-label={label}
                  title={label}
                  aria-pressed={view === key}
                  onClick={() => changeView(key)}
                  className={cn(
                    "pressable flex h-7 w-8 items-center justify-center rounded-[0.375rem]",
                    view === key ? "bg-surface text-text shadow-sm" : "text-text-3 hover:text-text",
                  )}
                >
                  <Icon className="w-4 h-4" aria-hidden />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <main
        ref={sweepRoot}
        aria-busy={switching}
        className={cn(
          "mx-auto w-full max-w-5xl flex-1 px-3 py-3 pb-28 transition-opacity duration-200",
          switching && "opacity-50 delay-150",
        )}
      >
        {empty ? (
          query || starred || shared ? (
            <Empty
              icon={query ? Search : starred ? Star : Link2}
              title={query ? `${quoted(query, "을", "를")} 찾지 못했어` : starred ? "즐겨찾기한 게 없어" : "공유 중인 게 없어"}
              action={
                query && (starred || shared) ? (
                  <Button variant="tonal" onClick={() => go({ starred: false, shared: false })}>
                    전체에서 찾기
                  </Button>
                ) : null
              }
            >
              {query
                ? "이름과 메모 내용에서 찾아. 휴지통에 있는 건 나오지 않아."
                : starred
                  ? "항목의 ⋯ 메뉴에서 별을 달면 여기 모여."
                  : "항목의 ⋯ 메뉴에서 공유 링크를 만들면 여기 모여."}
            </Empty>
          ) : (
            <Empty
              icon={FolderPlus}
              title="비어 있어"
              action={
                <>
                  <Button variant="ghost" onClick={() => setFolderDialog({ mode: "create" })}>
                    <FolderPlus className="w-4 h-4" aria-hidden />새 폴더
                  </Button>
                  <Button onClick={() => fileInput.current?.click()}>
                    <Plus className="w-4 h-4" aria-hidden />
                    파일 올리기
                  </Button>
                </>
              }
            >
              {device === "mobile" ? "＋ 로 파일을 올리면" : "파일을 끌어다 놓으면"} 이 폴더에 담겨. 채팅에서 보낸 것도 ⋯ 메뉴로 여기에 옮길 수 있어.
            </Empty>
          )
        ) : view === "list" ? (
          <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
            {subfolders.map((f) => (
              <FolderBox
                key={`d${f.id}`}
                folder={f}
                onAction={setFolderDialog}
                onDragStart={(e) => onDragFolder(e, f)}
                {...dropProps(f.id)}
                className={cn("flex items-center gap-3 py-2 pl-3 pr-2", isDropTarget(f.id) && "bg-accent/15")}
              >
                {/* 체크박스 자리 — 파일과 아이콘 줄을 맞춘다 */}
                <span aria-hidden className="select-box w-4.5 shrink-0" />
                <Link href={folderHref(f.id)} className="nav-item flex min-w-0 flex-1 items-center gap-3 rounded-md">
                  <FolderTile />
                  <span className="min-w-0">
                    <span className="block truncate text-body-s font-medium">
                      <Highlight text={f.name} query={query} />
                    </span>
                    <span className="block text-micro tabular-nums text-text-3">{folderSummary(subCounts.get(f.id) ?? 0, f.id, counts)}</span>
                  </span>
                </Link>
              </FolderBox>
            ))}
            {list.slice(0, count).map((item) => (
              <ListRow key={item.id} {...itemProps(item)} />
            ))}
          </ul>
        ) : (
          <div className="[container-type:inline-size]">
          <ul className="file-grid grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {subfolders.map((f) => (
              <FolderBox
                key={`d${f.id}`}
                folder={f}
                onAction={setFolderDialog}
                onDragStart={(e) => onDragFolder(e, f)}
                {...dropProps(f.id)}
                className={cn(
                  "flex items-center gap-1 rounded-lg border border-line bg-surface py-2 pl-2 pr-0.5 sm:gap-2 sm:pl-2.5 sm:pr-1",
                  isDropTarget(f.id) && "border-accent bg-accent/15",
                )}
              >
                <Link href={folderHref(f.id)} className="nav-item flex min-w-0 flex-1 items-center gap-2 rounded-md sm:gap-2.5">
                  <FolderTile small />
                  <span className="min-w-0">
                    <span className="line-clamp-2 text-caption font-medium">
                      <Highlight text={f.name} query={query} />
                    </span>
                    <span className="block truncate text-micro tabular-nums text-text-3">{folderSummary(subCounts.get(f.id) ?? 0, f.id, counts)}</span>
                  </span>
                </Link>
              </FolderBox>
            ))}
            {/* 폴더 줄이 끝나면 새 줄에서 파일 시작 */}
            {subfolders.length > 0 && list.length > 0 && <li className="col-span-full h-0" aria-hidden />}
            {list.slice(0, count).map((item) => (
              <GridCard key={item.id} {...itemProps(item)} />
            ))}
          </ul>
          </div>
        )}
        {/* 여기가 가까워지면 이어서 더 그린다 */}
        <div ref={sentinel} aria-hidden className="h-px" />
        {(hasMore || count < list.length) && (
          <p role="status" className="py-3 text-center text-caption text-text-4">
            더 불러오는 중…
          </p>
        )}
      </main>

      {uploads.length > 0 && <UploadPanel uploads={uploads} raised={picked.length > 0} onRetry={retry} onCancel={cancel} />}

      {/* 선택한 항목에 한 번에 */}
      {picked.length > 0 && <SelectionBar picked={picked} actions={actions} onAll={picked.length < list.length ? selectAll : undefined} onClear={clearSelection} />}

      {dragging && (
        <DropOverlay
          label={
            dropTarget !== null
              ? `놓으면 "${dropTarget === "root" ? "내 파일" : folders.find((f) => f.id === dropTarget)?.name}" 폴더에 올려`
              : trail.length
                ? `놓으면 "${trail[trail.length - 1].name}" 폴더에 올려`
                : "놓으면 바로 올려"
          }
        />
      )}

      <ItemDialogs state={itemState} folders={folders} items={list} onMoved={clearSelection} showInChat />
      <Dialog open={helpOpen} onOpenChange={setHelpOpen} title="단축키">
        <dl className="mt-4 grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-body-s">
          {SHORTCUTS.map(([keys, label]) => (
            <Fragment key={label}>
              <dt className="flex gap-1">
                {keys.map((k) => (
                  <kbd key={k} className="rounded border border-line-2 bg-elevated px-1.5 py-0.5 font-mono text-micro text-text-2">
                    {k}
                  </kbd>
                ))}
              </dt>
              <dd className="text-text-2">{label}</dd>
            </Fragment>
          ))}
        </dl>
        <div className="mt-5 flex justify-end">
          <Button variant="ghost" onClick={() => setHelpOpen(false)}>
            닫기
          </Button>
        </div>
      </Dialog>
      <FolderMoveDialog
        folder={folderDialog?.mode === "move" ? folderDialog.folder : null}
        folders={folders}
        onClose={() => setFolderDialog(null)}
        onMove={moveFolder}
      />

      <Dialog
        open={folderDialog?.mode === "create" || folderDialog?.mode === "rename"}
        onOpenChange={(open) => !open && setFolderDialog(null)}
        title={shownDialog?.mode === "rename" ? "폴더 이름 바꾸기" : "새 폴더"}
      >
        {shownDialog && (shownDialog.mode === "create" || shownDialog.mode === "rename") && (
          <FolderNameForm
            key={shownDialog.mode === "rename" ? shownDialog.folder.id : "new"}
            initial={shownDialog.mode === "rename" ? shownDialog.folder.name : ""}
            submitLabel={shownDialog.mode === "rename" ? "바꾸기" : "만들기"}
            taken={siblingNames(folders, shownDialog.mode === "rename" ? shownDialog.folder : { id: null, parentId: folderId })}
            onClose={() => setFolderDialog(null)}
            onSubmit={submitFolder}
          />
        )}
      </Dialog>
      <Dialog
        open={folderDialog?.mode === "delete"}
        onOpenChange={(open) => !open && setFolderDialog(null)}
        title="폴더를 지울까?"
        description={
          shownDialog?.mode === "delete"
            ? `"${shownDialog.folder.name}" 폴더와 그 안의 폴더가 지워지고, 담겨 있던 항목은 휴지통으로 가. 바로 되돌릴 수 있어.`
            : undefined
        }
      >
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setFolderDialog(null)}>
            취소
          </Button>
          <Button variant="danger" onClick={() => folderDialog?.mode === "delete" && deleteFolder(folderDialog.folder)}>
            지우기
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

// 화살표 방향으로 가장 가까운 항목. 아직 아무 항목에도 포커스가 없으면 첫 항목.
function nearestItem(key: string): HTMLElement | null {
  const items = Array.from(document.querySelectorAll<HTMLElement>("main .nav-item"));
  const current = items.find((el) => el === document.activeElement || el.closest("li")?.contains(document.activeElement));
  if (!current) return key === "ArrowDown" || key === "ArrowRight" ? (items[0] ?? null) : null;
  // 화면 밖 줄은 안을 그리지 않아서(content-visibility) 안쪽 크기를 재면 하나하나 그리게 된다 — 줄 자체를 잰다
  const box = (el: Element) => (el.closest("li") ?? el).getBoundingClientRect();
  const c = box(current);
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const el of items) {
    if (el === current) continue;
    const r = box(el);
    const dx = r.left - c.left;
    const dy = r.top - c.top;
    const sameRow = Math.abs(dy) < 4;
    const ok =
      key === "ArrowDown" ? dy > 4 : key === "ArrowUp" ? dy < -4 : key === "ArrowRight" ? sameRow && dx > 0 : sameRow && dx < 0;
    if (!ok) continue;
    // 위아래는 가까운 줄 먼저, 그 줄에서 가로로 가까운 것
    const score = key === "ArrowDown" || key === "ArrowUp" ? Math.abs(dy) * 10000 + Math.abs(dx) : Math.abs(dx);
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }
  return best;
}

/** "폴더 2 · 파일 13" · "비어 있음" */
function folderSummary(subs: number, id: number, counts: Record<string, number>): string {
  const files = counts[id] ?? 0;
  return [subs > 0 && `폴더 ${subs}`, files > 0 && `파일 ${files}`].filter(Boolean).join(" · ") || "비어 있음";
}

/** small: 폰의 두 칸 격자에서는 작게 — 이름 자리를 넓힌다 */
function FolderTile({ small }: { small?: boolean }) {
  return (
    <span className={cn("inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-accent/12 text-accent", small && "max-sm:h-8 max-sm:w-8")} aria-hidden>
      <Folder className="h-5 w-5 fill-current" />
    </span>
  );
}

/** 검색 칸. 글자는 여기서만 쥔다 — 한 글자 칠 때마다 목록 전체를 다시 그리지 않게 */
function SearchField({ inputRef, query, place, onSearch }: { inputRef: React.Ref<HTMLInputElement>; query: string; place: string; onSearch: (q: string) => void }) {
  const [text, setText] = useSearchBox(query, place, onSearch);
  return (
    <>
      <input
        ref={inputRef}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="이름·메모 검색 (모든 폴더)"
        onKeyDown={(e) => e.key === "Escape" && e.currentTarget.blur()}
        aria-label="검색"
        className="composer-input h-full min-w-0 flex-1 bg-transparent text-body-s outline-none placeholder:text-text-4"
      />
      {text && (
        <button type="button" aria-label="검색 지우기" className="text-text-3 hover:text-text" onClick={() => setText("")}>
          <X className="w-4 h-4" aria-hidden />
        </button>
      )}
    </>
  );
}

/** 폴더 하나의 줄·카드와 그 메뉴 — 파일처럼 오른쪽 클릭하거나 길게 눌러도 메뉴가 열린다 */
function FolderBox({
  folder,
  onAction,
  className,
  children,
  ...drag
}: { folder: FolderItem; onAction: (dialog: FolderDialog) => void } & React.ComponentProps<"li">) {
  const { menu, onContextMenu } = useContextMenu();
  const press = usePressSelect(never, () => menu.onOpenChange(true), onContextMenu, false);
  return (
    <li data-folder={folder.id} draggable {...drag} {...press} className={cn(pressClass, className)}>
      {children}
      <FolderMenu folder={folder} onAction={onAction} {...menu} />
    </li>
  );
}

function FolderMenu({ folder, onAction, ...menu }: { folder: FolderItem; onAction: (dialog: FolderDialog) => void; open: boolean; onOpenChange: (open: boolean) => void }) {
  // 처음 열기 전까지는 그냥 버튼만 (ItemMenu 와 같게) — 폴더가 수백 개면 화면을 옮길 때마다 느려진다
  const [mounted, setMounted] = useState(false);
  if (!mounted && !menu.open)
    return (
      <button
        type="button"
        aria-label={`${folder.name} 폴더 메뉴`}
        title="더 보기"
        aria-haspopup="menu"
        aria-expanded={false}
        className={iconButtonClass}
        onClick={() => {
          setMounted(true);
          menu.onOpenChange(true);
        }}
      >
        <MoreHorizontal className="w-4 h-4" aria-hidden />
      </button>
    );
  return (
    <Menu.Root {...menu}>
      <Menu.Trigger aria-label={`${folder.name} 폴더 메뉴`} title="더 보기" className={iconButtonClass}>
        <MoreHorizontal className="w-4 h-4" aria-hidden />
      </Menu.Trigger>
      <Menu.Portal>
        <MenuContent align="end">
          <Menu.Item className={menuItemClass} onSelect={() => onAction({ mode: "rename", folder })}>
            <Pencil className="w-4 h-4" aria-hidden />
            이름 바꾸기
          </Menu.Item>
          <Menu.Item className={menuItemClass} onSelect={() => onAction({ mode: "move", folder })}>
            <FolderInput className="w-4 h-4" aria-hidden />
            다른 폴더로 옮기기
          </Menu.Item>
          <Menu.Item asChild className={menuItemClass}>
            <a href={`/api/zip?folder=${folder.id}`} download>
              <Download className="w-4 h-4" aria-hidden />
              zip 으로 받기
            </a>
          </Menu.Item>
          <Menu.Separator className="my-1 h-px bg-line" />
          <Menu.Item
            className={cn(menuItemClass, "text-danger data-[highlighted]:text-danger")}
            onSelect={() => onAction({ mode: "delete", folder })}
          >
            <Trash2 className="w-4 h-4" aria-hidden />
            폴더 지우기
          </Menu.Item>
        </MenuContent>
      </Menu.Portal>
    </Menu.Root>
  );
}

/** 같은 자리의 다른 폴더 이름 */
const siblingNames = (folders: FolderItem[], self: { id: number | null; parentId: number | null }) =>
  new Set(folders.filter((f) => f.parentId === self.parentId && f.id !== self.id).map((f) => f.name));

function FolderNameForm({
  initial,
  submitLabel,
  taken,
  onClose,
  onSubmit,
}: {
  initial: string;
  submitLabel: string;
  /** 같은 자리에 이미 있는 폴더 이름 */
  taken: Set<string>;
  onClose: () => void;
  onSubmit: (name: string) => Promise<boolean>;
}) {
  const [name, setName] = useState(initial);
  const { busy, run } = useSaving(onClose);
  const trimmed = name.trim();
  // 맥에서 붙여 넣은 이름은 자모가 나뉘어 있을 수 있다
  const duplicate = taken.has(trimmed.normalize("NFC"));
  return (
    <form
      className="mt-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (trimmed && !duplicate) void run(() => onSubmit(trimmed));
      }}
    >
      <Input
        autoFocus
        data-autofocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onFocus={(e) => e.target.select()}
        placeholder="폴더 이름"
        aria-label="폴더 이름"
        maxLength={255}
        aria-describedby={duplicate ? "folder-taken" : undefined}
      />
      {duplicate && (
        <p id="folder-taken" role="status" className="mt-2 text-caption text-text-3">
          여기에 같은 이름의 폴더가 이미 있어
        </p>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          취소
        </Button>
        <Button type="submit" disabled={!trimmed || trimmed === initial || duplicate || busy}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

type ItemProps = {
  item: FileItem;
  actions: ItemActions;
  selected: boolean;
  /** range: Shift 를 누른 채 골랐는지 (범위 선택) */
  onToggle: (id: number, range: boolean) => void;
  where?: string;
  /** 검색어 — 이름에서 맞는 부분을 칠한다 */
  query?: string;
  /** 하나라도 골라 둔 상태 — 이때는 항목을 누르면 열지 않고 고르기만 */
  isSelecting: () => boolean;
  onDragItem: (e: React.DragEvent, item: FileItem) => void;
  /** 날짜가 바뀌면 다시 그리게 ("오늘 14:05" → "어제") */
  today: string;
};

function Checkbox({ item, selected, onToggle, className }: Pick<ItemProps, "item" | "selected" | "onToggle"> & { className?: string }) {
  return (
    <input
      type="checkbox"
      checked={selected}
      // 체크박스의 change 는 click 이벤트라 Shift 여부를 알 수 있다
      onChange={(e) => onToggle(item.id, (e.nativeEvent as MouseEvent).shiftKey)}
      aria-label={`${item.name} 선택`}
      className={cn("select-box check", className)}
    />
  );
}

// 터치에서 길게 누르면 iOS 의 사진 저장·글자 선택 메뉴 대신 고르기가 되게
const never = () => false;
const pressClass = "[-webkit-touch-callout:none] pointer-coarse:select-none";

/**
 * 항목 고르기 제스처 (드라이브·사진 앱처럼):
 * - 터치로 길게 누르면 고른다.
 * - 이미 고른 게 있으면 항목을 눌러도 열지 않고 고르기/풀기만 (Shift 누르면 범위).
 * 내려받기·복사·⋯ 메뉴·체크박스는 그대로 동작한다.
 */
function usePressSelect(isSelecting: () => boolean, onToggle: (range: boolean) => void, onContextMenu: (e: React.MouseEvent) => void, sweeps = true) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const start = useRef<{ x: number; y: number } | null>(null);
  // 길게 눌러 골랐는지 — 손을 뗄 때 오는 click 으로 항목이 열리지 않게 막는다
  const fired = useRef(false);
  const cancel = () => clearTimeout(timer.current);
  return {
    onTouchStart: (e: React.TouchEvent) => {
      // 열린 ⋯ 메뉴를 누른 것도 여기로 올라온다 (포털) — 메뉴를 오래 눌렀다고 뒤의 파일이 골라지지 않게
      if (!e.currentTarget.contains(e.target as Node)) return;
      fired.current = false;
      start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      cancel();
      const el = e.currentTarget as HTMLElement;
      // 아이폰은 draggable 인 것을 길게 누르면 끌어 옮기기를 시작한다 — 손가락으로는 고르기만
      el.draggable = false;
      timer.current = setTimeout(() => {
        fired.current = true;
        navigator.vibrate?.(10);
        if (sweeps) sweepFrom(el); // 떼지 않고 그으면 이어서 골라진다
        onToggle(false);
      }, 450);
    },
    onTouchMove: (e: React.TouchEvent) => {
      const s = start.current;
      if (s && Math.hypot(e.touches[0].clientX - s.x, e.touches[0].clientY - s.y) > 10) cancel();
    },
    onTouchEnd: cancel,
    onTouchCancel: cancel,
    // 안드로이드는 길게 누르면 contextmenu 도 온다 — 고르기를 했으면 메뉴는 띄우지 않는다
    onContextMenu: (e: React.MouseEvent) => {
      if (fired.current) e.preventDefault();
      else onContextMenu(e);
    },
    onClickCapture: (e: React.MouseEvent) => {
      // ⋯ 메뉴는 포털이라 DOM 밖에서 React 이벤트만 거슬러 올라온다 — 그건 건드리지 않는다
      const outside = !e.currentTarget.contains(e.target as Node);
      const keep = outside || (e.target as HTMLElement).closest("input, [aria-haspopup], [data-keep-click]");
      const wasLongPress = fired.current;
      fired.current = false;
      if (keep || (!wasLongPress && !isSelecting())) return;
      e.preventDefault();
      e.stopPropagation();
      if (!wasLongPress) onToggle(e.shiftKey);
    },
  };
}

// 폰에서는 줄을 누르면 바로 열리거나 복사되므로 따로 두지 않는다 — 이름이 더 길게 보이게
function QuickAction({ item, actions, className }: Pick<ItemProps, "item" | "actions"> & { className?: string }) {
  return item.text !== null ? (
    <button type="button" data-keep-click aria-label="복사" title="복사" className={cn(iconButtonClass, "max-sm:hidden", className)} onClick={() => actions.copy(item)}>
      <Copy className="w-4 h-4" aria-hidden />
    </button>
  ) : (
    <a
      href={downloadUrl(item.id)}
      download={item.name}
      data-keep-click
      aria-label="내려받기"
      title="내려받기"
      className={cn(iconButtonClass, "max-sm:hidden", className)}
      draggable={false}
    >
      <Download className="w-4 h-4" aria-hidden />
    </a>
  );
}

/** 메모의 뒤쪽 내용이 검색에 맞았으면 제목 대신 그 언저리를 */
const foundTitle = (item: FileItem, query?: string) => {
  const title = itemTitle(item);
  if (!query || item.text === null) return title;
  // 링크는 https://www. 를 뗀 주소가 제목이라 그대로 두는 편이 낫다
  if (title !== item.name && searchTerms(query).every((t) => title.toLowerCase().includes(t.toLowerCase()))) return title;
  return excerpt(item.text.replace(/\s+/g, " "), query, 20, 8) ?? title;
};

const ListRow = memo(function ListRow({ item, actions, selected, onToggle, where, query, isSelecting, onDragItem }: ItemProps) {
  const { menu, onContextMenu } = useContextMenu();
  const press = usePressSelect(isSelecting, (range) => onToggle(item.id, range), onContextMenu);
  return (
    <li
      data-sweep={item.id}
      draggable
      onDragStart={(e) => onDragItem(e, item)}
      {...press}
      // 화면 밖 줄은 그리지 않는다 — 수천 줄을 펼쳐 두고 고르기 시작할 때 몇 배 빠르다. 줄 높이는 글자 크기만 따른다
      className={cn(
        // 안 그린 줄의 높이 = 아이콘 높이. 글 두 줄이 그보다 조금이라도 크면 (사파리는 줄 높이를 내림해 크롬과도 다르다)
        // 뒤로 돌아온 자리가 몇 줄씩 밀린다 — 그래서 아랫줄의 높이를 줄여 둔다
        "flex items-center gap-3 py-2 pl-3 pr-2 [contain-intrinsic-size:auto_2.5rem] [content-visibility:auto]",
        pressClass,
        selected && "bg-accent/10",
      )}
    >
      <Checkbox item={item} selected={selected} onToggle={onToggle} />
      <ItemOpen item={item} actions={actions} className="nav-item flex min-w-0 flex-1 items-center gap-3 rounded-md text-left">
        <Thumb item={item} className="h-10 w-10" />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-body-s font-medium">
              <Highlight text={foundTitle(item, query)} query={query} />
            </span>
            {item.starred && <Star className="h-3 w-3 shrink-0 fill-current text-kind-doc" aria-label="즐겨찾기" />}
          </span>
          <span className="block truncate text-micro leading-[1.0625rem] tabular-nums text-text-3" suppressHydrationWarning>
            {/* 넓은 화면에서는 크기·날짜가 오른쪽 열로 간다 */}
            <span className="md:hidden">
              {formatBytes(item.size)} · {formatDate(item.createdAt)}
              {(where || item.shareToken) && " · "}
            </span>
            {[where, item.shareToken && "공유 중"].filter(Boolean).join(" · ")}
          </span>
        </span>
        <span className="hidden w-20 shrink-0 text-right text-caption tabular-nums text-text-3 md:block">{formatBytes(item.size)}</span>
        <span className="hidden w-28 shrink-0 text-right text-caption tabular-nums text-text-3 md:block" suppressHydrationWarning>
          {formatDate(item.createdAt)}
        </span>
      </ItemOpen>
      <QuickAction item={item} actions={actions} />
      <ItemMenu item={item} actions={actions} showLocation={!!where} showInChat onPick={() => onToggle(item.id, false)} {...menu} />
    </li>
  );
}, sameItemProps);

const GridCard = memo(function GridCard({ item, actions, selected, onToggle, where, query, isSelecting, onDragItem }: ItemProps) {
  const { menu, onContextMenu } = useContextMenu();
  const [frameFailed, setFrameFailed] = useState(false);
  const press = usePressSelect(isSelecting, (range) => onToggle(item.id, range), onContextMenu);
  return (
    <li
      data-sweep={item.id}
      draggable
      onDragStart={(e) => onDragItem(e, item)}
      {...press}
      className={cn("file-card group relative overflow-hidden rounded-lg border bg-surface", pressClass, selected ? "border-accent ring-1 ring-accent" : "border-line")}
    >
      <ItemOpen item={item} actions={actions} className="nav-item block w-full text-left">
        <span className="flex aspect-square w-full items-center justify-center bg-elevated">
          {item.kind === "image" ? (
            <Thumb item={item} size="md" className="h-full w-full rounded-none" />
          ) : item.text !== null ? (
            // 짧은 글은 크게 가운데에 — 구석에 작게 두면 빈 상자처럼 보인다
            <span className={cn("p-3 text-text-2", item.text.length <= 40 ? "text-center text-body font-medium" : "h-full w-full text-caption")}>
              <span className={cn("whitespace-pre-wrap leading-snug [overflow-wrap:anywhere]", item.text.length <= 40 ? "line-clamp-4" : "line-clamp-6")}>
                <Highlight text={excerpt(item.text, query, 60) ?? itemTitle({ name: item.text, text: item.text })} query={query} />
              </span>
            </span>
          ) : item.kind === "video" && opensInApp(item.name) && !frameFailed ? (
            <span className="relative h-full w-full">
              <VideoFrame item={item} className="h-full w-full" onError={() => setFrameFailed(true)} />
              <span className="absolute bottom-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white">
                <Play className="h-3 w-3 fill-current" aria-hidden />
              </span>
            </span>
          ) : (
            <KindIcon kind={item.kind} className="h-14 w-14" />
          )}
        </span>
        <span className="block py-2 pl-2.5 pr-10">
          <span className="flex items-center gap-1">
            <span className="truncate text-caption font-medium leading-[1.25rem]">
              <Highlight text={foundTitle(item, query)} query={query} />
            </span>
            {item.starred && <Star className="h-3 w-3 shrink-0 fill-current text-kind-doc" aria-label="즐겨찾기" />}
          </span>
          <span className="block truncate text-micro leading-[1rem] tabular-nums text-text-3" suppressHydrationWarning>
            {/* 좁은 칸에서는 뒤가 잘린다 — 더 찾게 되는 쪽을 앞에 */}
            {where || formatDate(item.createdAt)} · {formatBytes(item.size)}
          </span>
        </span>
      </ItemOpen>
      <span className="absolute bottom-1.5 right-1">
        <ItemMenu item={item} actions={actions} showLocation={!!where} showInChat onPick={() => onToggle(item.id, false)} {...menu} />
      </span>
      <span className="card-tool absolute right-2 top-2">
        <QuickAction item={item} actions={actions} className="bg-overlay/90 text-text" />
      </span>
      <span className="card-tool select-tool absolute left-2 top-2 flex rounded-md bg-overlay/90 p-1.5">
        <Checkbox item={item} selected={selected} onToggle={onToggle} />
      </span>
    </li>
  );
}, sameItemProps);
