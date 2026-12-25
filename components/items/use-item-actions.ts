"use client";

import { useCallback, useMemo, useState } from "react";
import { useToast } from "@/components/ui/toast";
import type { FileItem } from "@/lib/files";
import { api, bulk, imageSrc } from "./api";
import { copyImage, copyText } from "./clipboard";

export type ItemActions = {
  copy: (item: FileItem) => void;
  /** 사진을 클립보드에 (다른 앱에 바로 붙여넣게) */
  copyImage: (item: FileItem) => void;
  preview: (item: FileItem) => void;
  rename: (item: FileItem) => void;
  move: (items: FileItem[]) => void;
  share: (item: FileItem) => void;
  /** 공유 설정(만료·비밀번호·끄기) 열기 */
  shareSettings: (item: FileItem) => void;
  /** 메모 고치기 열기 */
  edit: (item: FileItem) => void;
  star: (item: FileItem) => void;
  /** 정보(종류·크기·날짜·위치·공유) 보기 */
  info: (item: FileItem) => void;
  trash: (items: FileItem[]) => void;
};

type Patched = { item: FileItem };

export type SaveTextResult = { ok: true } | { ok: false; /** 다른 기기가 먼저 고친 본문 */ theirs?: string };

// 항목에 할 수 있는 동작 (복사·공유·즐겨찾기·휴지통·이름·이동) — 채팅 보기와 폴더 보기가 같이 쓴다.
// 다이얼로그가 필요한 동작(미리보기·이름 바꾸기·이동)은 대상만 상태로 들고, 화면이 다이얼로그를 그린다.
export function useItemActions(refresh: () => void) {
  const toast = useToast();
  // 휴지통으로 보낸 항목 — 서버 응답을 기다리지 않고 바로 숨긴다
  const [hidden, setHidden] = useState<Set<number>>(new Set());
  // 방금 누른 즐겨찾기 — 서버 응답을 기다리지 않고 별을 먼저 바꾼다 (실패하면 되돌린다)
  const [starred, setStarred] = useState<Map<number, boolean>>(new Map());
  const [previewing, setPreviewing] = useState<FileItem | null>(null);
  const [renaming, setRenaming] = useState<FileItem | null>(null);
  const [moving, setMoving] = useState<FileItem[] | null>(null);
  const [sharing, setSharing] = useState<FileItem | null>(null);
  const [editing, setEditing] = useState<FileItem | null>(null);
  const [inspecting, setInspecting] = useState<FileItem | null>(null);

  // 목록의 줄들이 이 값을 그대로 받는다 — 매번 새로 만들면 무엇 하나 바뀔 때마다 모든 줄이 다시 그려진다
  const { actions, patch, failed } = useMemo(() => {
    const failed = () => toast("하지 못했어 — 연결을 확인해줘", "error");
    const patch = (id: number, body: object) => api<Patched>(`/api/files/${id}`, "PATCH", body);
    const setVisible = (ids: number[], visible: boolean) =>
      setHidden((h) => {
        const next = new Set(h);
        for (const id of ids) {
          if (visible) next.delete(id);
          else next.add(id);
        }
        return next;
      });

    const actions: ItemActions = {
      copy: async (item) => {
        const ok = await copyText(item.text ?? "");
        toast(ok ? "복사했어" : "복사하지 못했어", ok ? "ok" : "error");
      },
      copyImage: async (item) => {
        const ok = await copyImage(imageSrc(item));
        toast(ok ? "사진을 복사했어" : "사진을 복사하지 못했어", ok ? "ok" : "error");
      },
      preview: setPreviewing,
      rename: setRenaming,
      move: setMoving,
      share: async (item) => {
        const link = (
          item.shareToken ? Promise.resolve(item.shareToken) : patch(item.id, { shared: true }).then((r) => r.item.shareToken!)
        ).then((token) => `${window.location.origin}/s/${token}`);
        if (await copyText(link)) toast("공유 링크를 복사했어 — 링크를 아는 사람은 누구나 받을 수 있어");
        else toast("링크를 복사하지 못했어", "error");
        refresh();
      },
      shareSettings: setSharing,
      edit: setEditing,
      info: setInspecting,
      star: async (item) => {
        const next = !item.starred;
        setStarred((m) => new Map(m).set(item.id, next));
        try {
          await patch(item.id, { starred: next });
          refresh();
          // 새 목록이 온 뒤에는 서버 값을 따른다 (다른 기기에서 또 바꿀 수 있으니)
          setTimeout(
            () =>
              setStarred((m) => {
                const rest = new Map(m);
                rest.delete(item.id);
                return rest;
              }),
            3000,
          );
        } catch {
          setStarred((m) => {
            const rest = new Map(m);
            rest.delete(item.id);
            return rest;
          });
          failed();
        }
      },
      trash: async (items) => {
        const ids = items.map((i) => i.id);
        if (ids.length === 0) return;
        setVisible(ids, false);
        try {
          const done = await bulk("trash", ids);
          const rest = ids.slice(done.length); // 중간에 끊겨 못 옮긴 것
          if (rest.length) setVisible(rest, true);
          refresh();
          const text = rest.length
            ? `${done.length}개만 휴지통으로 옮겼어 — ${rest.length}개는 못 옮겼어`
            : done.length > 1
              ? `${done.length}개를 휴지통으로 옮겼어`
              : "휴지통으로 옮겼어";
          toast(text, rest.length ? "error" : "ok", {
            label: "되돌리기",
            onClick: async () => {
              try {
                const back = await bulk("restore", done);
                setVisible(back, true);
                refresh();
                if (back.length < done.length) failed();
              } catch {
                failed();
              }
            },
          });
        } catch {
          setVisible(ids, true);
          failed();
        }
      },
    };

    return { actions, patch, failed };
  }, [refresh, toast]);

  const rename = async (item: FileItem, name: string) => {
    try {
      await patch(item.id, { name });
      refresh();
      return true;
    } catch {
      failed();
      return false;
    }
  };

  const saveShare = async (item: FileItem, body: object, done: string) => {
    try {
      await patch(item.id, body);
      toast(done);
      refresh();
      return true;
    } catch {
      failed();
      return false;
    }
  };

  /** 메모 고치기. 그사이 다른 기기에서 고쳤으면 덮지 않고 지금 본문을 돌려준다 */
  const saveText = async (item: FileItem, text: string, baseText: string): Promise<SaveTextResult> => {
    try {
      await patch(item.id, { text, baseText });
      refresh();
      return { ok: true };
    } catch (e) {
      if (e instanceof Error && e.message === "changed") {
        const now = await api<Patched>(`/api/files/${item.id}`).catch(() => null);
        if (now?.item.text != null) return { ok: false, theirs: now.item.text };
      }
      failed();
      return { ok: false };
    }
  };

  const moveTo = async (items: FileItem[], folderId: number | null, folderName: string) => {
    try {
      const done = await bulk("move", items.map((i) => i.id), { folderId });
      const moved = items.slice(0, done.length);
      const left = items.length - moved.length;
      refresh();
      const text = left ? `${moved.length}개만 옮겼어 — ${left}개는 못 옮겼어` : folderId === null ? "폴더에서 꺼냈어" : `"${folderName}" 폴더로 옮겼어`;
      toast(text, left ? "error" : "ok", {
        label: "되돌리기",
        // 원래 있던 폴더별로 나눠 되돌린다
        onClick: async () => {
          try {
            for (const from of new Set(moved.map((i) => i.folderId))) {
              const ids = moved.filter((i) => i.folderId === from).map((i) => i.id);
              if ((await bulk("move", ids, { folderId: from })).length < ids.length) failed();
            }
            refresh();
          } catch {
            failed();
          }
        },
      });
    } catch {
      failed();
    }
  };

  /** 화면에 보일 목록 — 휴지통으로 보낸 것은 빼고, 방금 누른 별을 얹는다 */
  const applyLocal = useCallback(
    (items: FileItem[]) =>
      hidden.size === 0 && starred.size === 0
        ? items
        : items
            .filter((i) => !hidden.has(i.id))
            .map((i) => (starred.has(i.id) && starred.get(i.id) !== i.starred ? { ...i, starred: starred.get(i.id)! } : i)),
    [hidden, starred],
  );

  return {
    actions,
    applyLocal,
    rename,
    moveTo,
    saveShare,
    saveText,
    sharing,
    editing,
    closeShare: () => setSharing(null),
    closeEdit: () => setEditing(null),
    inspecting,
    closeInfo: () => setInspecting(null),
    previewing,
    renaming,
    moving,
    closePreview: () => setPreviewing(null),
    closeRename: () => setRenaming(null),
    closeMove: () => setMoving(null),
  };
}
