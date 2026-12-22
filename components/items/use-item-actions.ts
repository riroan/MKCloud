"use client";

import { useMemo, useState } from "react";
import { useToast } from "@/components/ui/toast";
import type { FileItem } from "@/lib/files";
import { api, imageSrc } from "./api";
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

// 항목에 할 수 있는 동작 (복사·공유·즐겨찾기·휴지통·이름·이동) — 채팅 보기와 폴더 보기가 같이 쓴다.
// 다이얼로그가 필요한 동작(미리보기·이름 바꾸기·이동)은 대상만 상태로 들고, 화면이 다이얼로그를 그린다.
export function useItemActions(refresh: () => void) {
  const toast = useToast();
  // 휴지통으로 보낸 항목 — 서버 응답을 기다리지 않고 바로 숨긴다
  const [hidden, setHidden] = useState<Set<number>>(new Set());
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
        try {
          await patch(item.id, { starred: !item.starred });
          refresh();
        } catch {
          failed();
        }
      },
      trash: async (items) => {
        const ids = items.map((i) => i.id);
        if (ids.length === 0) return;
        setVisible(ids, false);
        try {
          await api("/api/files/bulk", "POST", { action: "trash", ids });
          refresh();
          toast(ids.length > 1 ? `${ids.length}개를 휴지통으로 옮겼어` : "휴지통으로 옮겼어", "ok", {
            label: "되돌리기",
            onClick: async () => {
              try {
                await api("/api/files/bulk", "POST", { action: "restore", ids });
                setVisible(ids, true);
                refresh();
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
    } catch {
      failed();
    }
  };

  const saveShare = async (item: FileItem, body: object, done: string) => {
    try {
      await patch(item.id, body);
      toast(done);
      refresh();
    } catch {
      failed();
    }
  };

  const saveText = async (item: FileItem, text: string) => {
    try {
      await patch(item.id, { text });
      refresh();
    } catch {
      failed();
    }
  };

  const moveTo = async (items: FileItem[], folderId: number | null, folderName: string) => {
    try {
      await api("/api/files/bulk", "POST", { action: "move", ids: items.map((i) => i.id), folderId });
      refresh();
      toast(folderId === null ? "폴더에서 꺼냈어" : `"${folderName}" 폴더로 옮겼어`, "ok", {
        label: "되돌리기",
        // 원래 있던 폴더별로 나눠 되돌린다
        onClick: async () => {
          try {
            for (const from of new Set(items.map((i) => i.folderId))) {
              const ids = items.filter((i) => i.folderId === from).map((i) => i.id);
              await api("/api/files/bulk", "POST", { action: "move", ids, folderId: from });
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

  return {
    actions,
    hidden,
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
