"use client";

import { useState } from "react";
import { Check, Folder, FolderPlus, Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useKeep } from "@/components/ui/use-keep";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import type { FileItem } from "@/lib/files";
import { descendantIds, flattenTree, type FolderItem } from "@/lib/folders";
import { cn } from "@/lib/utils";
import { api } from "./api";

// 항목을 담을 폴더 고르기. 여기서 바로 새 폴더를 만들 수도 있다 (고른 폴더 안에).
export function MoveDialog({
  items,
  folders,
  onClose,
  onMove,
}: {
  items: FileItem[] | null;
  folders: FolderItem[];
  onClose: () => void;
  onMove: (items: FileItem[], folderId: number | null, folderName: string) => void;
}) {
  const shown = useKeep(items);
  return (
    <Dialog
      open={!!items}
      onOpenChange={(open) => !open && onClose()}
      title={shown && shown.length > 1 ? `${shown.length}개 옮기기` : "폴더로 옮기기"}
    >
      {shown && <MoveForm key={shown.map((i) => i.id).join()} items={shown} folders={folders} onClose={onClose} onMove={onMove} />}
    </Dialog>
  );
}

function MoveForm({
  items,
  folders,
  onClose,
  onMove,
}: {
  items: FileItem[];
  folders: FolderItem[];
  onClose: () => void;
  onMove: (items: FileItem[], folderId: number | null, folderName: string) => void;
}) {
  const toast = useToast();
  // 방금 만든 폴더 — 서버 목록이 새로 오기 전에도 고를 수 있게
  const [created, setCreated] = useState<FolderItem[]>([]);
  const all = [...folders, ...created.filter((c) => !folders.some((f) => f.id === c.id))];
  const current = items.length === 1 ? items[0].folderId : null;
  const [selected, setSelected] = useState<number | null>(current);
  const [newName, setNewName] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);

  /** 적어 둔 이름의 폴더. 고른 폴더 안에 같은 이름이 있으면 그것을, 없으면 만든다 */
  const createFolder = async (): Promise<FolderItem | null> => {
    const name = newName?.trim().normalize("NFC");
    if (!name) {
      setNewName(null);
      return null;
    }
    const same = all.find((f) => f.parentId === selected && f.name.normalize("NFC") === name);
    setBusy(true);
    try {
      const folder = same ?? (await api<{ folder: FolderItem }>("/api/folders", "POST", { name, parentId: selected })).folder;
      if (!same) setCreated((c) => [...c, folder]);
      setSelected(folder.id);
      setNewName(null);
      return folder;
    } catch {
      toast("폴더를 만들지 못했어", "error");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const row = "pressable flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-body-s";
  const selectedName = all.find((f) => f.id === selected)?.name ?? "";

  return (
    <div className="mt-4">
      <ul className="max-h-64 overflow-y-auto rounded-md border border-line bg-surface p-1" role="listbox" aria-label="폴더">
        <li>
          <button
            type="button"
            role="option"
            aria-selected={selected === null}
            onClick={() => setSelected(null)}
            className={cn(row, selected === null ? "bg-accent/15 text-accent" : "text-text-2 hover:bg-elevated")}
          >
            <Home className="w-4 h-4 shrink-0" aria-hidden />
            <span className="flex-1">폴더 없음 (최상위)</span>
            {selected === null && <Check className="w-4 h-4" aria-hidden />}
          </button>
        </li>
        {flattenTree(all).map((f) => (
          <li key={f.id}>
            <button
              type="button"
              role="option"
              aria-selected={selected === f.id}
              onClick={() => setSelected(f.id)}
              style={{ paddingLeft: `${0.625 + f.depth * 1.125}rem` }}
              className={cn(row, selected === f.id ? "bg-accent/15 text-accent" : "text-text-2 hover:bg-elevated")}
            >
              <Folder className="w-4 h-4 shrink-0" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{f.name}</span>
              {selected === f.id && <Check className="w-4 h-4 shrink-0" aria-hidden />}
            </button>
          </li>
        ))}
      </ul>

      {newName === null ? (
        <button
          type="button"
          onClick={() => setNewName("")}
          className="mt-2 flex items-center gap-2 rounded-md px-2.5 py-2 text-body-s text-accent hover:bg-elevated"
        >
          <FolderPlus className="w-4 h-4" aria-hidden />
          {selected === null ? "새 폴더" : `"${selectedName}" 안에 새 폴더`}
        </button>
      ) : (
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) void createFolder();
          }}
        >
          <Input autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="폴더 이름" aria-label="새 폴더 이름" maxLength={255} />
          <Button type="submit" variant="tonal" disabled={busy} className="min-h-11 shrink-0">
            만들기
          </Button>
        </form>
      )}

      <div className="mt-4 flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          취소
        </Button>
        <Button
          type="button"
          disabled={busy || (items.length === 1 && selected === current && !newName?.trim())}
          onClick={async () => {
            // 새 폴더 이름을 적어 놓고 바로 눌렀으면 만들어서 거기로
            if (newName?.trim()) {
              const folder = await createFolder();
              if (!folder) return;
              onMove(items, folder.id, folder.name);
            } else onMove(items, selected, selectedName);
            onClose();
          }}
        >
          옮기기
        </Button>
      </div>
    </div>
  );
}

// 폴더를 다른 폴더 안으로 옮기기. 자기 자신과 자기 아래 폴더는 고를 수 없다.
export function FolderMoveDialog({
  folder,
  folders,
  onClose,
  onMove,
}: {
  folder: FolderItem | null;
  folders: FolderItem[];
  onClose: () => void;
  onMove: (folder: FolderItem, parentId: number | null) => void;
}) {
  const shown = useKeep(folder);
  return (
    <Dialog open={!!folder} onOpenChange={(open) => !open && onClose()} title={shown ? `"${shown.name}" 폴더 옮기기` : "폴더 옮기기"}>
      {shown && <FolderMoveForm key={shown.id} folder={shown} folders={folders} onClose={onClose} onMove={onMove} />}
    </Dialog>
  );
}

function FolderMoveForm({
  folder,
  folders,
  onClose,
  onMove,
}: {
  folder: FolderItem;
  folders: FolderItem[];
  onClose: () => void;
  onMove: (folder: FolderItem, parentId: number | null) => void;
}) {
  const [selected, setSelected] = useState<number | null>(folder.parentId);
  const blocked = new Set(descendantIds(folders, folder.id));
  const row = "pressable flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-body-s";
  return (
    <div className="mt-4">
      <ul className="max-h-64 overflow-y-auto rounded-md border border-line bg-surface p-1" role="listbox" aria-label="옮길 곳">
        <li>
          <button
            type="button"
            role="option"
            aria-selected={selected === null}
            onClick={() => setSelected(null)}
            className={cn(row, selected === null ? "bg-accent/15 text-accent" : "text-text-2 hover:bg-elevated")}
          >
            <Home className="w-4 h-4 shrink-0" aria-hidden />
            <span className="flex-1">최상위</span>
            {selected === null && <Check className="w-4 h-4" aria-hidden />}
          </button>
        </li>
        {flattenTree(folders)
          .filter((f) => !blocked.has(f.id))
          .map((f) => (
            <li key={f.id}>
              <button
                type="button"
                role="option"
                aria-selected={selected === f.id}
                onClick={() => setSelected(f.id)}
                style={{ paddingLeft: `${0.625 + f.depth * 1.125}rem` }}
                className={cn(row, selected === f.id ? "bg-accent/15 text-accent" : "text-text-2 hover:bg-elevated")}
              >
                <Folder className="w-4 h-4 shrink-0" aria-hidden />
                <span className="min-w-0 flex-1 truncate">{f.name}</span>
                {selected === f.id && <Check className="w-4 h-4 shrink-0" aria-hidden />}
              </button>
            </li>
          ))}
      </ul>
      <div className="mt-4 flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          취소
        </Button>
        <Button
          type="button"
          disabled={selected === folder.parentId}
          onClick={() => {
            onMove(folder, selected);
            onClose();
          }}
        >
          옮기기
        </Button>
      </div>
    </div>
  );
}
