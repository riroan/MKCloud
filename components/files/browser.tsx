"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
  LayoutGrid,
  List,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCw,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { api, brokenImageRef, downloadUrl } from "@/components/items/api";
import { ItemDialogs } from "@/components/items/dialogs";
import { placeDropped } from "@/components/items/drop-upload";
import { ItemMenu, menuContentClass, menuItemClass } from "@/components/items/item-menu";
import { ItemOpen } from "@/components/items/item-open";
import { DropOverlay, nameClipboardFiles, useFileDrop, useLiveRefresh, type DroppedFile } from "@/components/items/live";
import { FolderMoveDialog } from "@/components/items/move-dialog";
import { useItemActions, type ItemActions } from "@/components/items/use-item-actions";
import { useUploads } from "@/components/items/use-uploads";
import { KindIcon } from "@/components/kind-icon";
import { Button, iconButtonClass } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import type { FileItem } from "@/lib/files";
import { folderPathLabel, folderTrail, type FolderItem } from "@/lib/folders";
import { formatBytes, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

type View = "list" | "grid";
type FolderDialog =
  | { mode: "create" }
  | { mode: "rename"; folder: FolderItem }
  | { mode: "move"; folder: FolderItem }
  | { mode: "delete"; folder: FolderItem }
  | null;

// 앱 안에서 항목을 끌어 폴더에 놓을 때 쓰는 드래그 데이터 형식 (컴퓨터 파일 끌어 넣기와 구분)
const DRAG_TYPE = "application/x-mkcloud-items";

// 다음에 열 때도 같은 보기로 — 서버가 첫 화면을 그 보기로 그리도록 쿠키에 적는다
function rememberView(view: View) {
  document.cookie = `mkcloud-view=${view}; path=/; max-age=31536000; samesite=lax`;
}

const SORT_LABELS = { date: "최신순", name: "이름순", size: "큰 순" } as const;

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
  sort,
  initialView,
}: {
  folders: FolderItem[];
  folderId: number | null;
  files: FileItem[];
  counts: Record<string, number>;
  stamp: string;
  device: string;
  query: string;
  starred: boolean;
  sort: keyof typeof SORT_LABELS;
  initialView: View;
}) {
  const router = useRouter();
  const toast = useToast();
  const { refresh } = useLiveRefresh(stamp);
  const itemState = useItemActions(refresh);
  const { actions, hidden, moveTo } = itemState;
  const { uploads, add, addTo, cancel, retry } = useUploads(
    device,
    ({ item, duplicate }) => {
      if (duplicate) toast(`"${item.name}" 은 이미 있는 파일이야 — 새로 올리지 않았어`);
      else refresh();
    },
    folderId,
  );

  const [view, setView] = useState<View>(initialView);
  const [search, setSearch] = useState(query);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [folderDialog, setFolderDialog] = useState<FolderDialog>(null);
  const [dropTarget, setDropTarget] = useState<number | "root" | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const everywhere = !!query || starred;
  const trail = folderTrail(folders, folderId);
  const subfolders = everywhere
    ? query
      ? folders.filter((f) => f.name.toLowerCase().includes(query.toLowerCase()))
      : []
    : folders.filter((f) => f.parentId === folderId);
  const list = files.filter((f) => !hidden.has(f.id));
  const picked = list.filter((f) => selected.has(f.id));

  const addFiles = useCallback((picked: File[]) => add(nameClipboardFiles(picked)), [add]);
  // 끌어 넣기 — 폴더째 넣으면 지금 폴더 아래에 같은 구조의 폴더를 만들어 담는다
  const onDropped = useCallback(
    async (dropped: DroppedFile[]) => {
      if (dropped.length === 0) return;
      try {
        addTo(await placeDropped(dropped, folderId, folders));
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

  // ─── 주소 (?folder= · ?q= · ?starred= · ?sort=) ───
  const hrefFor = (next: { folder?: number | null; q?: string; starred?: boolean; sort?: string }) => {
    const params = new URLSearchParams();
    const folder = next.folder === undefined ? folderId : next.folder;
    const q = next.q ?? query;
    const star = next.starred ?? starred;
    const s = next.sort ?? sort;
    if (folder !== null) params.set("folder", String(folder));
    if (q) params.set("q", q);
    if (star) params.set("starred", "1");
    if (s !== "date") params.set("sort", s);
    const qs = params.toString();
    return qs ? `/files?${qs}` : "/files";
  };
  const folderHref = (id: number | null) => hrefFor({ folder: id, q: "", starred: false });

  const searchTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const onSearch = (value: string) => {
    setSearch(value);
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => router.replace(hrefFor({ q: value.trim() })), 300);
  };

  const changeView = (next: View) => {
    setView(next);
    rememberView(next);
  };

  // ─── 선택 ───
  const toggle = (id: number) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const clearSelection = () => setSelected(new Set());

  // ─── 끌어서 폴더로 옮기기 ───
  const dragProps = (item: FileItem) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      // 선택된 항목을 끌면 선택한 것 전부, 아니면 그 항목만
      const ids = selected.has(item.id) ? picked.map((p) => p.id) : [item.id];
      e.dataTransfer.setData(DRAG_TYPE, JSON.stringify(ids));
      e.dataTransfer.effectAllowed = "move";
    },
  });
  const dropProps = (target: number | null) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
      e.preventDefault();
      setDropTarget(target ?? "root");
    },
    onDragLeave: () => setDropTarget(null),
    onDrop: (e: React.DragEvent) => {
      const raw = e.dataTransfer.getData(DRAG_TYPE);
      setDropTarget(null);
      if (!raw) return;
      e.preventDefault();
      const ids = new Set<number>(JSON.parse(raw));
      const items = list.filter((f) => ids.has(f.id) && f.folderId !== target);
      if (items.length === 0) return;
      void moveTo(items, target, folders.find((f) => f.id === target)?.name ?? "");
      clearSelection();
    },
  });
  const isDropTarget = (target: number | null) => dropTarget === (target ?? "root");

  // ─── 폴더 만들기·이름 바꾸기·지우기 ───
  const submitFolder = async (name: string) => {
    const dialog = folderDialog;
    setFolderDialog(null);
    try {
      if (dialog?.mode === "create") await api("/api/folders", "POST", { name, parentId: folderId });
      else if (dialog?.mode === "rename") await api(`/api/folders/${dialog.folder.id}`, "PATCH", { name });
      refresh();
    } catch {
      toast("하지 못했어 — 연결을 확인해줘", "error");
    }
  };
  const moveFolder = async (folder: FolderItem, parentId: number | null) => {
    try {
      await api(`/api/folders/${folder.id}`, "PATCH", { parentId });
      toast("폴더를 옮겼어");
      refresh();
    } catch {
      toast("하지 못했어 — 연결을 확인해줘", "error");
    }
  };
  const deleteFolder = async (folder: FolderItem) => {
    setFolderDialog(null);
    try {
      const { trashed } = await api<{ trashed: number }>(`/api/folders/${folder.id}`, "DELETE");
      toast(trashed > 0 ? `폴더를 지웠어 — 안에 있던 ${trashed}개는 휴지통으로` : "폴더를 지웠어");
      refresh();
    } catch {
      toast("하지 못했어 — 연결을 확인해줘", "error");
    }
  };

  const itemProps = (item: FileItem) => ({
    item,
    actions,
    selected: selected.has(item.id),
    onToggle: () => toggle(item.id),
    // 검색·즐겨찾기 결과는 여러 폴더에 걸쳐 있으니 어디 있는지 보여준다
    where: everywhere ? folderPathLabel(folders, item.folderId) || "최상위" : undefined,
    drag: dragProps(item),
  });

  const empty = subfolders.length === 0 && list.length === 0 && uploads.length === 0;

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      {/* 도구 줄 */}
      <div
        className="sticky z-20 border-b border-line backdrop-blur-md bg-[color-mix(in_oklab,var(--color-app)_85%,transparent)]"
        style={{ top: "var(--header-h)" }}
      >
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-2 px-3 py-2">
          <div className="flex items-center gap-2">
            <div className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-md border border-line bg-surface px-2.5 focus-within:border-accent">
              <Search className="w-4 h-4 shrink-0 text-text-3" aria-hidden />
              <input
                value={search}
                onChange={(e) => onSearch(e.target.value)}
                placeholder="파일 이름 검색 (모든 폴더)"
                aria-label="파일 이름 검색"
                className="composer-input h-full min-w-0 flex-1 bg-transparent text-body-s outline-none placeholder:text-text-4"
              />
              {search && (
                <button type="button" aria-label="검색 지우기" className="text-text-3 hover:text-text" onClick={() => onSearch("")}>
                  <X className="w-4 h-4" aria-hidden />
                </button>
              )}
            </div>
            <button
              type="button"
              aria-label="새 폴더"
              title="새 폴더"
              onClick={() => setFolderDialog({ mode: "create" })}
              className="pressable flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-line bg-elevated px-2.5 text-caption font-medium hover:border-line-2"
            >
              <FolderPlus className="w-4 h-4" aria-hidden />
              <span className="hidden sm:inline">새 폴더</span>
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
              className="pressable flex h-9 shrink-0 items-center gap-1.5 rounded-md bg-accent px-2.5 text-caption font-semibold text-accent-ink hover:brightness-110"
            >
              <Plus className="w-4 h-4" aria-hidden />
              <span className="hidden sm:inline">파일 추가</span>
            </button>
          </div>

          {/* 자리가 모자라면 위치 줄과 보기 설정이 두 줄로 나뉜다 */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {/* 위치 */}
            <nav aria-label="위치" className="scrollbar-hidden flex min-w-[9rem] flex-1 items-center gap-0.5 overflow-x-auto text-body-s">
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
                  <span className="whitespace-nowrap px-1.5 font-medium">{query ? `"${query}" 검색` : "즐겨찾기"}</span>
                </span>
              )}
            </nav>

            <Link
              href={hrefFor({ starred: !starred })}
              replace
              aria-label="즐겨찾기만 보기"
              aria-pressed={starred}
              title="즐겨찾기만 보기"
              className={cn(iconButtonClass, "shrink-0", starred && "bg-kind-doc/15 text-kind-doc hover:text-kind-doc")}
            >
              <Star className={cn("w-4 h-4", starred && "fill-current")} aria-hidden />
            </Link>
            <Menu.Root>
              <Menu.Trigger
                aria-label={`정렬: ${SORT_LABELS[sort]}`}
                className="pressable flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 text-caption font-medium text-text-2 hover:bg-elevated hover:text-text data-[state=open]:bg-elevated data-[state=open]:text-text"
              >
                <ArrowDownUp className="w-3.5 h-3.5" aria-hidden />
                {SORT_LABELS[sort]}
                <ChevronDown className="w-3.5 h-3.5 text-text-4" aria-hidden />
              </Menu.Trigger>
              <Menu.Portal>
                <Menu.Content align="end" sideOffset={4} className={cn(menuContentClass, "min-w-36")}>
                  <Menu.RadioGroup value={sort} onValueChange={(value) => router.replace(hrefFor({ sort: value }))}>
                    {Object.entries(SORT_LABELS).map(([value, label]) => (
                      <Menu.RadioItem key={value} value={value} className={cn(menuItemClass, "justify-between data-[state=checked]:text-text")}>
                        {label}
                        <Menu.ItemIndicator>
                          <Check className="w-4 h-4 text-accent" aria-hidden />
                        </Menu.ItemIndicator>
                      </Menu.RadioItem>
                    ))}
                  </Menu.RadioGroup>
                </Menu.Content>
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

      <main className="mx-auto w-full max-w-5xl flex-1 px-3 py-3 pb-28">
        {empty ? (
          <div className="flex flex-col items-center justify-center gap-2 py-20 text-center">
            <p className="text-title font-semibold">{query ? "찾는 게 없어" : starred ? "즐겨찾기한 게 없어" : "비어 있어"}</p>
            {!everywhere && (
              <p className="max-w-xs text-body-s text-text-3">
                {device === "mobile"
                  ? "＋ 로 파일을 올리면 이 폴더에 담겨. 채팅에서 보낸 것도 ⋯ 메뉴로 여기에 옮길 수 있어."
                  : "파일을 끌어다 놓으면 이 폴더에 담겨. 채팅에서 보낸 것도 ⋯ 메뉴로 여기에 옮길 수 있어."}
              </p>
            )}
          </div>
        ) : view === "list" ? (
          <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
            {subfolders.map((f) => (
              <li
                key={`d${f.id}`}
                {...dropProps(f.id)}
                className={cn("flex items-center gap-3 py-2 pl-3 pr-2", isDropTarget(f.id) && "bg-accent/15")}
              >
                <Link href={folderHref(f.id)} className="flex min-w-0 flex-1 items-center gap-3">
                  <FolderTile />
                  <span className="min-w-0">
                    <span className="block truncate text-body-s font-medium">{f.name}</span>
                    <span className="block font-mono text-micro text-text-3">{counts[f.id] ?? 0}개</span>
                  </span>
                </Link>
                <FolderMenu folder={f} onAction={setFolderDialog} />
              </li>
            ))}
            {list.map((item) => (
              <ListRow key={item.id} {...itemProps(item)} />
            ))}
          </ul>
        ) : (
          <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {subfolders.map((f) => (
              <li
                key={`d${f.id}`}
                {...dropProps(f.id)}
                className={cn(
                  "flex items-center gap-2 rounded-lg border border-line bg-surface py-2 pl-2.5 pr-1",
                  isDropTarget(f.id) && "border-accent bg-accent/15",
                )}
              >
                <Link href={folderHref(f.id)} className="flex min-w-0 flex-1 items-center gap-2.5">
                  <FolderTile />
                  <span className="min-w-0">
                    <span className="block truncate text-caption font-medium">{f.name}</span>
                    <span className="block font-mono text-micro text-text-3">{counts[f.id] ?? 0}개</span>
                  </span>
                </Link>
                <FolderMenu folder={f} onAction={setFolderDialog} />
              </li>
            ))}
            {/* 폴더 줄이 끝나면 새 줄에서 파일 시작 */}
            {subfolders.length > 0 && list.length > 0 && <li className="col-span-full h-0" aria-hidden />}
            {list.map((item) => (
              <GridCard key={item.id} {...itemProps(item)} />
            ))}
          </ul>
        )}
      </main>

      {/* 올리는 중 */}
      {uploads.length > 0 && (
        <div className="fixed bottom-4 right-4 z-30 w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-lg border border-line-2 bg-overlay shadow-float pb-safe">
          <p className="border-b border-line px-3 py-2 text-caption font-semibold">올리는 중 {uploads.length}개</p>
          <ul className="max-h-48 overflow-y-auto">
            {uploads.map((u) => (
              <li key={u.key} className="relative flex items-center gap-2 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-caption">{u.name}</p>
                  <p className={cn("font-mono text-micro", u.status === "error" ? "text-danger" : "text-text-3")}>
                    {u.status === "error"
                      ? u.error
                      : u.status === "queued"
                        ? "대기 중"
                        : u.status === "waiting"
                          ? `연결을 기다리는 중 ${Math.round(u.progress * 100)}%`
                          : `${Math.round(u.progress * 100)}%`}{" "}
                    ·{" "}
                    {formatBytes(u.size)}
                  </p>
                </div>
                {u.status === "error" && (
                  <button type="button" aria-label="다시 올리기" className={iconButtonClass} onClick={() => retry(u.key)}>
                    <RotateCw className="w-4 h-4" aria-hidden />
                  </button>
                )}
                <button type="button" aria-label="취소" className={iconButtonClass} onClick={() => cancel(u.key)}>
                  <X className="w-4 h-4" aria-hidden />
                </button>
                <div
                  role="progressbar"
                  aria-label={`${u.name} 올리는 중`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(u.progress * 100)}
                  className="absolute inset-x-0 bottom-0 h-0.5 bg-black/20"
                >
                  <div className={cn("h-full", u.status === "error" ? "bg-danger" : "bg-accent")} style={{ width: `${u.progress * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* 선택한 항목에 한 번에 */}
      {picked.length > 0 && (
        <div
          role="toolbar"
          aria-label="선택한 항목"
          className="fixed bottom-4 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-full border border-line-2 bg-overlay py-1.5 pl-4 pr-1.5 shadow-float"
          style={{ marginBottom: "env(safe-area-inset-bottom)" }}
        >
          <span className="mr-1 whitespace-nowrap text-caption font-semibold">{picked.length}개 선택</span>
          {/* 하나면 그 파일을, 여러 개면 zip 하나로 */}
          <a
            href={picked.length === 1 && picked[0].text === null ? downloadUrl(picked[0].id) : `/api/zip?ids=${picked.map((p) => p.id).join(",")}`}
            download
            className="pressable tap-target inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-caption font-semibold text-text-2 hover:bg-elevated hover:text-text"
          >
            <Download className="w-4 h-4" aria-hidden />
            받기
          </a>
          <Button variant="ghost" size="sm" onClick={() => actions.move(picked)}>
            <FolderInput className="w-4 h-4" aria-hidden />
            옮기기
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-danger hover:text-danger"
            onClick={() => {
              actions.trash(picked);
              clearSelection();
            }}
          >
            <Trash2 className="w-4 h-4" aria-hidden />
            휴지통
          </Button>
          <button type="button" aria-label="선택 해제" className={iconButtonClass} onClick={clearSelection}>
            <X className="w-4 h-4" aria-hidden />
          </button>
        </div>
      )}

      {dragging && <DropOverlay label={trail.length ? `놓으면 "${trail[trail.length - 1].name}" 폴더에 올려` : "놓으면 바로 올려"} />}

      <ItemDialogs state={itemState} folders={folders} onMoved={clearSelection} />
      <FolderMoveDialog
        folder={folderDialog?.mode === "move" ? folderDialog.folder : null}
        folders={folders}
        onClose={() => setFolderDialog(null)}
        onMove={moveFolder}
      />

      <Dialog
        open={folderDialog?.mode === "create" || folderDialog?.mode === "rename"}
        onOpenChange={(open) => !open && setFolderDialog(null)}
        title={folderDialog?.mode === "rename" ? "폴더 이름 바꾸기" : "새 폴더"}
      >
        {folderDialog && (folderDialog.mode === "create" || folderDialog.mode === "rename") && (
          <FolderNameForm
            key={folderDialog.mode === "rename" ? folderDialog.folder.id : "new"}
            initial={folderDialog.mode === "rename" ? folderDialog.folder.name : ""}
            submitLabel={folderDialog.mode === "rename" ? "바꾸기" : "만들기"}
            onCancel={() => setFolderDialog(null)}
            onSubmit={submitFolder}
          />
        )}
      </Dialog>
      <Dialog
        open={folderDialog?.mode === "delete"}
        onOpenChange={(open) => !open && setFolderDialog(null)}
        title="폴더를 지울까?"
        description={
          folderDialog?.mode === "delete"
            ? `"${folderDialog.folder.name}" 과 그 안의 폴더가 지워지고, 담겨 있던 항목은 휴지통으로 가.`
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

function FolderTile() {
  return (
    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-accent/12 text-accent" aria-hidden>
      <Folder className="h-5 w-5 fill-current" />
    </span>
  );
}

function FolderMenu({ folder, onAction }: { folder: FolderItem; onAction: (dialog: FolderDialog) => void }) {
  return (
    <Menu.Root>
      <Menu.Trigger aria-label={`${folder.name} 폴더 메뉴`} title="더 보기" className={iconButtonClass}>
        <MoreHorizontal className="w-4 h-4" aria-hidden />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align="end" sideOffset={4} className={menuContentClass}>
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
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

function FolderNameForm({
  initial,
  submitLabel,
  onCancel,
  onSubmit,
}: {
  initial: string;
  submitLabel: string;
  onCancel: () => void;
  onSubmit: (name: string) => void;
}) {
  const [name, setName] = useState(initial);
  const trimmed = name.trim();
  return (
    <form
      className="mt-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (trimmed) onSubmit(trimmed);
      }}
    >
      <Input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onFocus={(e) => e.target.select()}
        placeholder="폴더 이름"
        aria-label="폴더 이름"
        maxLength={255}
      />
      <div className="mt-4 flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>
          취소
        </Button>
        <Button type="submit" disabled={!trimmed || trimmed === initial}>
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
  onToggle: () => void;
  where?: string;
  drag: { draggable: boolean; onDragStart: (e: React.DragEvent) => void };
};

function Thumb({ item, className }: { item: FileItem; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (item.kind === "image" && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`/api/files/${item.id}/thumb`}
        alt=""
        loading="lazy"
        draggable={false}
        ref={brokenImageRef(() => setFailed(true))}
        onError={() => setFailed(true)}
        className={cn("shrink-0 rounded-md object-cover", className)}
      />
    );
  }
  return <KindIcon kind={item.kind} className={className} />;
}

function Checkbox({ item, selected, onToggle, className }: Pick<ItemProps, "item" | "selected" | "onToggle"> & { className?: string }) {
  return (
    <input
      type="checkbox"
      checked={selected}
      onChange={onToggle}
      aria-label={`${item.name} 선택`}
      className={cn("h-4 w-4 shrink-0 cursor-pointer accent-[var(--color-accent)]", className)}
    />
  );
}

function QuickAction({ item, actions }: Pick<ItemProps, "item" | "actions">) {
  return item.text !== null ? (
    <button type="button" aria-label="복사" title="복사" className={iconButtonClass} onClick={() => actions.copy(item)}>
      <Copy className="w-4 h-4" aria-hidden />
    </button>
  ) : (
    <a href={downloadUrl(item.id)} download={item.name} aria-label="내려받기" title="내려받기" className={iconButtonClass} draggable={false}>
      <Download className="w-4 h-4" aria-hidden />
    </a>
  );
}

function ListRow({ item, actions, selected, onToggle, where, drag }: ItemProps) {
  return (
    <li {...drag} className={cn("flex items-center gap-3 py-2 pl-3 pr-2", selected && "bg-accent/10")}>
      <Checkbox item={item} selected={selected} onToggle={onToggle} />
      <ItemOpen item={item} actions={actions} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <Thumb item={item} className="h-10 w-10" />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-body-s font-medium">{item.name}</span>
            {item.starred && <Star className="h-3 w-3 shrink-0 fill-current text-kind-doc" aria-label="즐겨찾기" />}
          </span>
          <span className="block truncate font-mono text-micro text-text-3" suppressHydrationWarning>
            {formatBytes(item.size)} · {formatDate(item.createdAt)}
            {where && ` · ${where}`}
            {item.shareToken && " · 공유 중"}
          </span>
        </span>
      </ItemOpen>
      <QuickAction item={item} actions={actions} />
      <ItemMenu item={item} actions={actions} />
    </li>
  );
}

function GridCard({ item, actions, selected, onToggle, where, drag }: ItemProps) {
  return (
    <li
      {...drag}
      className={cn("group relative overflow-hidden rounded-lg border bg-surface", selected ? "border-accent" : "border-line")}
    >
      <ItemOpen item={item} actions={actions} className="block w-full text-left">
        <span className="flex aspect-square w-full items-center justify-center bg-elevated">
          {item.kind === "image" ? (
            <Thumb item={item} className="h-full w-full rounded-none" />
          ) : item.text !== null ? (
            <span className="line-clamp-6 h-full w-full overflow-hidden whitespace-pre-wrap break-words p-3 text-caption leading-snug text-text-2">
              {item.text}
            </span>
          ) : (
            <KindIcon kind={item.kind} className="h-14 w-14" />
          )}
        </span>
        <span className="block px-2.5 pt-2">
          <span className="flex items-center gap-1">
            <span className="truncate text-caption font-medium">{item.name}</span>
            {item.starred && <Star className="h-3 w-3 shrink-0 fill-current text-kind-doc" aria-label="즐겨찾기" />}
          </span>
          <span className="block truncate font-mono text-micro text-text-3" suppressHydrationWarning>
            {formatBytes(item.size)}
            {where ? ` · ${where}` : ` · ${formatDate(item.createdAt)}`}
          </span>
        </span>
      </ItemOpen>
      <div className="flex items-center justify-end px-1 pb-1">
        <QuickAction item={item} actions={actions} />
        <ItemMenu item={item} actions={actions} />
      </div>
      <span className="absolute left-2 top-2 flex rounded-sm bg-overlay/80 p-1">
        <Checkbox item={item} selected={selected} onToggle={onToggle} />
      </span>
    </li>
  );
}
