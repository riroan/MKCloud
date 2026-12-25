"use client";

import { useState } from "react";
import { FolderPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useKeep } from "@/components/ui/use-keep";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import type { FileItem } from "@/lib/files";
import { descendantIds, type FolderItem } from "@/lib/folders";
import { api } from "./api";
import { FolderPicker } from "./folder-picker";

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
  const [chosen, setSelected] = useState<number | null>(current);
  // 고른 폴더가 그새 다른 기기에서 지워졌으면 최상위로
  const selected = all.some((f) => f.id === chosen) ? chosen : null;
  const [newName, setNewName] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState(true);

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
      setFound(true);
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

  const nameOf = (id: number | null) => all.find((f) => f.id === id)?.name ?? "";

  const confirm = async (to: number | null) => {
    if (busy) return;
    // 새 폴더 이름을 적어 놓고 바로 눌렀으면 만들어서 거기로
    if (newName?.trim()) {
      const folder = await createFolder();
      if (!folder) return;
      onMove(items, folder.id, folder.name);
    } else if (items.length === 1 && to === current) return;
    else onMove(items, to, nameOf(to));
    onClose();
  };

  return (
    <div className="mt-4">
      <FolderPicker key={created.length} label="폴더" rootLabel="폴더 없음 (최상위)" folders={all} selected={selected} onSelect={setSelected} onConfirm={(id) => void confirm(id)} onFound={setFound} />

      {newName === null ? (
        <button
          type="button"
          disabled={!found}
          onClick={() => setNewName("")}
          className="mt-2 flex disabled:opacity-50 items-center gap-2 rounded-md px-2.5 py-2 text-body-s text-accent hover:bg-elevated"
        >
          <FolderPlus className="w-4 h-4" aria-hidden />
          {selected === null ? "새 폴더" : `"${nameOf(selected)}" 안에 새 폴더`}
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
          <Button type="submit" variant="tonal" disabled={busy || !found} className="min-h-11 shrink-0">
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
          disabled={busy || !found || (items.length === 1 && selected === current && !newName?.trim())}
          onClick={() => void confirm(selected)}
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
  const [found, setFound] = useState(true);
  const blocked = new Set(descendantIds(folders, folder.id));
  const confirm = (to: number | null) => {
    if (to === folder.parentId) return;
    onMove(folder, to);
    onClose();
  };
  return (
    <div className="mt-4">
      <FolderPicker label="옮길 곳" rootLabel="최상위" folders={folders} hidden={blocked} selected={selected} onSelect={setSelected} onConfirm={confirm} onFound={setFound} />
      <div className="mt-4 flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          취소
        </Button>
        <Button
          type="button"
          disabled={!found || selected === folder.parentId}
          onClick={() => confirm(selected)}
        >
          옮기기
        </Button>
      </div>
    </div>
  );
}
