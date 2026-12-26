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
  /** 하지 못했으면 false */
  trash: (items: FileItem[]) => Promise<boolean>;
};

const HIDE_MS = 10_000;

/** 공유 기한이 지났는지 — 지나도 목록이 바뀌는 건 아니라서 화면은 옛 값을 들고 있다 */
export const isExpired = (item: FileItem) => !!item.shareExpiresAt && new Date(item.shareExpiresAt) <= new Date();

type Patched = { item: FileItem };

export type SaveTextResult = { ok: true } | { ok: false; /** 다른 기기가 먼저 고친 본문 */ theirs?: string };

/** 휴지통에 들어가면 공유가 풀린다 — 되돌려도 그 주소는 살아나지 않는다 */
export const SHARE_LOST = "되돌렸어 — 공유 링크는 끊겼으니 다시 만들어줘";

// 항목에 할 수 있는 동작 (복사·공유·즐겨찾기·휴지통·이름·이동) — 채팅 보기와 폴더 보기가 같이 쓴다.
// 다이얼로그가 필요한 동작(미리보기·이름 바꾸기·이동)은 대상만 상태로 들고, 화면이 다이얼로그를 그린다.
// items: 서버가 준 지금 목록
export function useItemActions(refresh: () => void, items: FileItem[]) {
  const toast = useToast();
  // 휴지통으로 보낸 항목 — 서버 응답을 기다리지 않고 바로 숨긴다. 값은 서버가 옮겼다고 답했는지, 답한 뒤에는 그때의 목록
  const [hidden, setHidden] = useState<Map<number, boolean | FileItem[]>>(new Map());
  // 옮겨진 뒤 새로 온 목록에서도 빠졌으면 더 숨길 것이 없다 — 계속 숨기면 복원하거나 같은 파일을 다시 올려도 안 보인다.
  // 답한 때의 목록에 없는 것으로는 모른다: 방금 보낸 것은 아직 목록에 오르지 않았고, 채팅은 그것도 보여주고 있다
  if (hidden.size > 0) {
    const listed = new Set(items.map((i) => i.id));
    const over = ([id, at]: [number, boolean | FileItem[]]) => Array.isArray(at) && at !== items && !listed.has(id);
    if ([...hidden].some((e) => e[1] === true || over(e)))
      setHidden(new Map([...hidden].filter((e) => !over(e)).map(([id, at]) => [id, at === true ? items : at])));
  }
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
    const failed = (e?: unknown) => {
      const gone = e instanceof Error && ((e.message === "not_found" || e.message === "in_trash") ? "항목이야" : e.message === "folder_not_found" ? "폴더야" : null);
      if (gone) refresh();
      toast(gone ? `다른 기기에서 지운 ${gone}` : "하지 못했어 — 연결을 확인해줘", "error");
    };
    const patch = (id: number, body: object) => api<Patched>(`/api/files/${id}`, "PATCH", body);
    const setVisible = (ids: number[], visible: boolean, done = false) =>
      setHidden((h) => {
        const next = new Map(h);
        for (const id of ids) {
          if (visible) next.delete(id);
          else next.set(id, done);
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
        const now = item.shareToken && !isExpired(item) ? Promise.resolve(item) : patch(item.id, { shared: true }).then((r) => r.item);
        const link = now.then((i) => `${window.location.origin}/s/${i.shareToken}`);
        if (await copyText(link)) {
          const locked = (await now).shareHasPassword;
          toast(`공유 링크를 복사했어 — ${locked ? "비밀번호를 알아야 받을 수 있어" : "링크를 아는 사람은 누구나 받을 수 있어"}`);
        }
        // 링크를 못 만든 것인지(지운 항목·끊긴 연결) 만들고 복사만 못 한 것인지
        else now.then(() => toast("링크를 복사하지 못했어 — 공유 설정에서 복사해줘", "error"), failed);
        refresh();
      },
      shareSettings: (item) => setSharing(isExpired(item) ? { ...item, shareToken: null, shareExpiresAt: null, shareHasPassword: false } : item),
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
        } catch (e) {
          setStarred((m) => {
            const rest = new Map(m);
            rest.delete(item.id);
            return rest;
          });
          failed(e);
        }
      },
      trash: async (items) => {
        const ids = items.map((i) => i.id);
        if (ids.length === 0) return true;
        setVisible(ids, false);
        try {
          const done = await bulk("trash", ids);
          const rest = ids.slice(done.length); // 중간에 끊겨 못 옮긴 것
          setVisible(done, false, true);
          // 빠진 목록이 한 번도 안 온 채 다른 기기에서 복원하면 위에서 걸러지지 않는다 — 새 목록이 오고도 남을 때까지만 숨긴다
          setTimeout(() => setVisible(done, true), HIDE_MS);
          if (rest.length) setVisible(rest, true);
          refresh();
          const unshared = items.some((i) => i.shareToken);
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
                else if (unshared) toast(SHARE_LOST);
              } catch (e) {
                failed(e);
              }
            },
          });
          return rest.length === 0;
        } catch {
          setVisible(ids, true);
          failed();
          return false;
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
    } catch (e) {
      failed(e);
      return false;
    }
  };

  /** 저장하고 바로 링크를 복사한다 — 누른 그 자리에서 불러야 클립보드에 쓸 수 있어 저장이 끝나기 전에 부른다 */
  const saveShare = async (item: FileItem, body: { shared: boolean } & object) => {
    try {
      const saving = patch(item.id, body);
      if (!body.shared) {
        await saving;
        toast("공유를 껐어 — 이전 링크는 더 이상 열리지 않아");
      } else {
        const copied = await copyText(saving.then((r) => `${window.location.origin}/s/${r.item.shareToken}`));
        await saving;
        toast(copied ? "저장하고 공유 링크를 복사했어" : "저장했어 — 링크는 ⋯ 메뉴에서 복사해줘");
      }
      refresh();
      return true;
    } catch (e) {
      failed(e);
      return false;
    }
  };

  /** 메모 고치기. 그사이 다른 기기에서 고쳤으면 덮지 않고 지금 본문을 돌려준다 */
  const saveText = async (item: FileItem, text: string, baseText: string): Promise<SaveTextResult> => {
    try {
      const saved = await patch(item.id, { text, baseText });
      refresh();
      if (saved.item.deletedAt) {
        // 고치는 사이 다른 기기에서 지웠다 — 말없이 휴지통에만 남으면 고친 글이 사라진 것 같다
        toast("그사이 휴지통에 들어간 메모야 — 고친 글은 저장했어", "error", {
          label: "복원",
          onClick: () => void patch(item.id, { deleted: false }).then(refresh, failed),
        });
      }
      return { ok: true };
    } catch (e) {
      if (e instanceof Error && e.message === "changed") {
        const now = await api<Patched>(`/api/files/${item.id}`).catch(() => null);
        if (now?.item.text != null) return { ok: false, theirs: now.item.text };
      }
      failed(e);
      return { ok: false };
    }
  };

  /** 하지 못했으면 false */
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
          } catch (e) {
            failed(e);
          }
        },
      });
      return left === 0;
    } catch (e) {
      failed(e);
      return false;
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
