"use client";

import { Fragment, useState } from "react";
import { Copy, Share } from "lucide-react";
import { currentBase, draftSaved, dropEditDraft, readEditDraft, writeEditDraft } from "./edit-draft";
import { MoveDialog } from "./move-dialog";
import { NoteText } from "./note-text";
import { PreviewDialog } from "./preview";
import { isExpired, type SaveTextResult, type useItemActions } from "./use-item-actions";
import { folderPathLabel, type FolderItem } from "@/lib/folders";
import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useKeep } from "@/components/ui/use-keep";
import { useSaving } from "@/components/ui/use-saving";
import { Input } from "@/components/ui/input";
import { KIND_LABELS } from "@/lib/file-kind";
import { NOTE_MAX } from "@/lib/note";
import { missingExtension, withExtension } from "@/lib/names";
import type { FileItem } from "@/lib/files";
import { clock, formatBytes } from "@/lib/format";
import { useToast } from "@/components/ui/toast";
import { copyText } from "./clipboard";

const fullDate = (iso: string) =>
  new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "long", timeStyle: "short" });

// 항목 정보 — 종류·크기·올린 때·보낸 기기·위치·공유 상태
export function InfoDialog({ item, folders, onClose }: { item: FileItem | null; folders: FolderItem[]; onClose: () => void }) {
  const shown = useKeep(item);
  const rows: [string, string][] = shown
    ? [
        ["종류", KIND_LABELS[shown.kind] ?? "기타"],
        shown.text !== null ? ["길이", `${shown.text.length.toLocaleString("ko-KR")}자`] : ["크기", `${formatBytes(shown.size)} (${shown.size.toLocaleString("ko-KR")} 바이트)`],
        ...(shown.width && shown.height ? ([["해상도", `${shown.width} × ${shown.height}`]] as [string, string][]) : []),
        ...(shown.duration !== null ? ([["재생 시간", clock(shown.duration)]] as [string, string][]) : []),
        ["올린 때", fullDate(shown.createdAt)],
        ["보낸 기기", shown.device === "mobile" ? "폰" : "컴퓨터"],
        ["위치", folderPathLabel(folders, shown.folderId) || "내 파일"],
        [
          "공유",
          shown.shareToken
            ? [
                shown.shareExpiresAt ? `${fullDate(shown.shareExpiresAt)}까지` : "끌 때까지",
                shown.shareHasPassword ? "비밀번호 있음" : null,
              ]
                .filter(Boolean)
                .join(" · ")
            : "안 함",
        ],
      ]
    : [];
  return (
    <Dialog open={!!item} onOpenChange={(open) => !open && onClose()} title={shown?.text != null ? "메모" : "정보"}>
      {shown && (
        <>
          {shown.text !== null ? (
            <NoteText text={shown.text} className="max-h-[min(16rem,35dvh)]" />
          ) : (
            <p className="mt-1 break-all text-body-s font-medium text-text-2">{shown.name}</p>
          )}
          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-body-s">
            {rows.map(([label, value]) => (
              <Fragment key={label}>
                <dt className="text-text-3">{label}</dt>
                <dd className="min-w-0 break-words" suppressHydrationWarning>
                  {value}
                </dd>
              </Fragment>
            ))}
          </dl>
          <div className="mt-5 flex justify-end">
            <Button variant="ghost" onClick={onClose}>
              닫기
            </Button>
          </div>
        </>
      )}
    </Dialog>
  );
}

export function RenameDialog({
  item,
  onClose,
  onRename,
}: {
  item: FileItem | null;
  onClose: () => void;
  onRename: (item: FileItem, name: string) => Promise<boolean>;
}) {
  const shown = useKeep(item);
  return (
    <Dialog open={!!item} onOpenChange={(open) => !open && onClose()} title="이름 바꾸기">
      {shown && <RenameForm key={shown.id} item={shown} onClose={onClose} onRename={onRename} />}
    </Dialog>
  );
}

function RenameForm({ item, onClose, onRename }: { item: FileItem; onClose: () => void; onRename: (item: FileItem, name: string) => Promise<boolean> }) {
  const [name, setName] = useState(item.name);
  const { busy, run } = useSaving(onClose);
  // 이름을 통째로 새로 쓰면 확장자가 빠져 사진이 사진으로 안 열린다 — 확장자를 안 썼으면 원래 것을 붙인다
  const trimmed = name.trim();
  const added = item.text === null ? missingExtension(item.name, trimmed) : "";
  const next = withExtension(trimmed, added);
  return (
    <form
      className="mt-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (next) void run(async () => next === item.name || onRename(item, next));
      }}
    >
      <Input
        value={name}
        onChange={(e) => setName(e.target.value)}
        aria-label="파일 이름"
        maxLength={255}
        autoFocus
        data-autofocus
        // 확장자 앞까지만 선택 — 이름만 바로 고칠 수 있게
        onFocus={(e) => {
          const dot = item.name.lastIndexOf(".");
          e.target.setSelectionRange(0, dot > 0 ? dot : item.name.length);
        }}
      />
      {added && next && <p className="mt-2 text-caption text-text-3">확장자 {added} 는 그대로 붙여 둘게</p>}
      <div className="mt-4 flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          취소
        </Button>
        <Button type="submit" disabled={!next || busy}>
          바꾸기
        </Button>
      </div>
    </form>
  );
}

const EXPIRY = [
  { hours: null, label: "끌 때까지" },
  { hours: 1, label: "1시간" },
  { hours: 24, label: "1일" },
  { hours: 24 * 7, label: "7일" },
  { hours: 24 * 30, label: "30일" },
] as const;

type ShareBody = { shared: boolean; shareExpiresHours?: number | null; sharePassword?: string | null };

// 공유 설정: 만료 기한 · 비밀번호 · 끄기
export function ShareDialog({
  item,
  onClose,
  onSave,
}: {
  item: FileItem | null;
  onClose: () => void;
  onSave: (item: FileItem, body: ShareBody) => Promise<boolean>;
}) {
  const shown = useKeep(item);
  return (
    <Dialog open={!!item} onOpenChange={(open) => !open && onClose()} title="공유 설정">
      {shown && <ShareForm key={shown.id} item={shown} onClose={onClose} onSave={onSave} />}
    </Dialog>
  );
}

function ShareForm({ item, onClose, onSave }: { item: FileItem; onClose: () => void; onSave: (item: FileItem, body: ShareBody) => Promise<boolean> }) {
  // undefined = 기한을 건드리지 않음 (이미 걸린 만료 시각 유지)
  const [hours, setHours] = useState<number | null | undefined>(item.shareExpiresAt ? undefined : null);
  const [password, setPassword] = useState("");
  const [removePassword, setRemovePassword] = useState(false);
  const { busy, run } = useSaving(onClose);
  const shared = item.shareToken !== null;
  const link = shared ? `${window.location.origin}/s/${item.shareToken}` : null;
  // 폰에서는 시스템 공유 시트(카톡·메시지 등)로 바로 보낼 수 있다
  const canShare = "share" in navigator;
  const toast = useToast();

  return (
    <form
      className="mt-4 space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (hours === undefined && isExpired(item)) return toast("그사이 기한이 지났어 — 언제까지로 할지 골라줘", "error");
        const body: ShareBody = { shared: true };
        if (hours !== undefined) body.shareExpiresHours = hours;
        if (password) body.sharePassword = password;
        // 새로 여는 링크가 아니면 없애라고 할 때만 — 창을 띄운 사이 다른 기기에서 건 비밀번호를 지우지 않게
        else if (removePassword || !shared) body.sharePassword = null;
        void run(() => onSave(item, body));
      }}
    >
      <p className="text-body-s text-text-2">
        {shared ? "링크를 아는 사람은 로그인 없이 받을 수 있어." : "지금은 공유하고 있지 않아. 저장하면 공유가 켜져."}
      </p>
      {link && (
        <div className="flex items-center gap-1.5">
          <Input readOnly value={link} aria-label="공유 링크" onFocus={(e) => e.target.select()} className="min-h-9 min-w-0 py-1 font-mono text-caption" />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="링크 복사"
            title="링크 복사"
            onClick={async () => {
              const ok = await copyText(link);
              toast(ok ? "링크를 복사했어" : "복사하지 못했어", ok ? "ok" : "error");
            }}
          >
            <Copy className="w-4 h-4" aria-hidden />
          </Button>
          {canShare && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label="다른 앱으로 보내기"
              title="다른 앱으로 보내기"
              onClick={() => navigator.share({ title: item.name, url: link }).catch(() => {})}
            >
              <Share className="w-4 h-4" aria-hidden />
            </Button>
          )}
        </div>
      )}
      <fieldset>
        <legend className="mb-1.5 text-caption font-medium text-text-3">
          언제까지 {item.shareExpiresAt && <span className="text-text-2">(지금: {formatDate(item.shareExpiresAt)}까지)</span>}
        </legend>
        <div className="flex flex-wrap gap-1.5">
          {EXPIRY.map((option) => (
            <button
              key={option.label}
              type="button"
              aria-pressed={hours === option.hours}
              onClick={() => setHours(option.hours)}
              className={`pressable rounded-full border px-3 py-1.5 text-caption font-medium ${
                hours === option.hours ? "border-accent bg-accent/15 text-accent" : "border-line text-text-2 hover:border-line-2"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor="share-password" className="mb-1.5 block text-caption font-medium text-text-3">
          비밀번호 {item.shareHasPassword ? "(걸려 있음 — 바꾸려면 입력)" : "(선택)"}
        </label>
        <Input
          id="share-password"
          type="text"
          autoComplete="off"
          value={password}
          maxLength={100}
          disabled={removePassword}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={item.shareHasPassword ? "새 비밀번호" : "없으면 누구나 바로 받음"}
        />
        {item.shareHasPassword && (
          <label className="mt-2 flex items-center gap-2 text-caption text-text-2">
            <input type="checkbox" checked={removePassword} onChange={(e) => setRemovePassword(e.target.checked)} className="accent-[var(--color-accent)]" />
            비밀번호 없애기
          </label>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {shared && (
          <Button
            type="button"
            variant="danger"
            disabled={busy}
            onClick={() => void run(() => onSave(item, { shared: false }))}
          >
            공유 끄기
          </Button>
        )}
        <span className="flex-1" />
        <Button type="button" variant="ghost" onClick={onClose}>
          취소
        </Button>
        <Button type="submit" disabled={busy}>
          저장하고 링크 복사
        </Button>
      </div>
    </form>
  );
}

type SaveText = (item: FileItem, text: string, baseText: string) => Promise<SaveTextResult>;

// 보낸 메모 고치기
export function EditNoteDialog({
  item,
  onClose,
  onSave,
}: {
  item: FileItem | null;
  onClose: () => void;
  onSave: SaveText;
}) {
  const shown = useKeep(item);
  return (
    <Dialog open={!!item} onOpenChange={(open) => !open && onClose()} title="메모 고치기" className="max-w-md">
      {shown && <EditNoteForm key={shown.id} item={shown} onClose={onClose} onSave={onSave} />}
    </Dialog>
  );
}

function EditNoteForm({ item, onClose, onSave }: { item: FileItem; onClose: () => void; onSave: SaveText }) {
  // 방금 저장하고 바로 다시 열면 목록은 아직 옛 글이다 — 저장한 글에서 시작한다 (옛 글로 되돌려 버리지 않게)
  const [now] = useState(() => currentBase(item.id, item.text ?? ""));
  const [draft, setDraft] = useState(() => readEditDraft(item.id) ?? { id: item.id, base: now, text: now });
  // 다른 기기가 먼저 고친 본문 — 보여 주고, 덮을지는 사람이 정한다. 담아 둔 글의 base 는 바꾸지 않는다:
  // 바꿔 두면 닫았다 다시 열었을 때 알리지 않고 덮게 된다
  const [theirs, setTheirs] = useState<string | null>(() => (draft.base === now ? null : now));
  const { busy, run } = useSaving(onClose);
  const toast = useToast();

  const change = (text: string) => {
    const next = { id: item.id, base: currentBase(item.id, draft.base), text };
    setDraft(next);
    writeEditDraft(next);
  };
  const trimmed = draft.text.trim();
  const over = trimmed.length > NOTE_MAX; // 붙여 넣은 글이 말없이 잘리지 않게 막지 않고 알린다

  return (
    <form
      className="mt-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!trimmed || over) return;
        void run(async (isOpen) => {
          const base = theirs ?? currentBase(item.id, draft.base);
          if (trimmed !== base) {
            const result = await onSave(item, trimmed, base);
            if (!result.ok) {
              if (result.theirs === undefined) return false;
              if (isOpen()) setTheirs(result.theirs);
              else toast("다른 기기에서 먼저 고쳐서 저장하지 않았어 — 메모 고치기를 다시 열면 고를 수 있어", "error");
              return false;
            }
          }
          draftSaved(item.id, draft.base, trimmed);
          return true;
        });
      }}
    >
      <textarea
        autoFocus
        data-autofocus
        // 이어 쓰기 좋게 글 끝에
        onFocus={(e) => e.target.setSelectionRange(e.target.value.length, e.target.value.length)}
        value={draft.text}
        readOnly={busy}
        onChange={(e) => change(e.target.value)}
        aria-label="메모 내용"
        // 견줄 글이 같이 보일 때는 줄인다 — 큰 글자에서도 버튼이 화면 안에 들게
        rows={theirs !== null ? 4 : 7}
        className="w-full resize-y rounded-md border border-line bg-surface px-3 py-2.5 text-body-s leading-relaxed focus:border-accent"
      />
      {over && (
        <p role="status" className="mt-2 text-caption text-danger">
          메모는 {NOTE_MAX.toLocaleString("ko-KR")}자까지야 — {(trimmed.length - NOTE_MAX).toLocaleString("ko-KR")}자 넘었어
        </p>
      )}
      {theirs !== null && (
        <div role="alert" className="mt-3 rounded-md bg-elevated px-3 py-2.5">
          <p className="text-body-s font-semibold">그사이 다른 기기에서 이렇게 고쳤어</p>
          <p className="mt-1 max-h-[min(8rem,20dvh)] overflow-y-auto whitespace-pre-wrap text-body-s text-text-2 [overflow-wrap:anywhere]">{theirs}</p>
        </div>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            // 저장하는 중에 닫으면 결과를 모르니 남겨 둔다
            if (!busy) dropEditDraft(item.id);
            onClose();
          }}
        >
          {theirs !== null ? "내 것 버리기" : "취소"}
        </Button>
        <Button type="submit" disabled={!trimmed || over || busy}>
          {busy ? "저장 중…" : theirs !== null ? "덮어쓰기" : "저장"}
        </Button>
      </div>
    </form>
  );
}

// 항목 동작에 딸린 다이얼로그 한 묶음 — 채팅 보기와 파일 보기가 같이 쓴다
export function ItemDialogs({
  state,
  folders,
  items,
  onMoved,
  onNeedMore,
  onNeedNewer,
  showInChat,
  onShowInChat,
}: {
  state: ReturnType<typeof useItemActions>;
  folders: FolderItem[];
  /** 지금 화면의 항목 — 미리보기에서 앞뒤로 넘길 때 쓴다 */
  items?: FileItem[];
  /** 옮긴 뒤 할 일 (선택 해제 등) */
  onMoved?: () => void;
  /** 미리보기에서 앞쪽 끝까지 넘겼을 때 더 불러오기 (없으면 다 불러온 것) */
  onNeedMore?: (() => void) | null;
  /** 뒤쪽 끝까지 넘겼을 때 (옛 대화를 보는 중) */
  onNeedNewer?: (() => void) | null;
  /** 미리보기에 "채팅에서 보기" */
  showInChat?: boolean;
  onShowInChat?: (id: number) => void;
}) {
  return (
    <>
      <PreviewDialog
        item={state.previewing}
        items={items}
        onNavigate={state.actions.preview}
        actions={state.actions}
        onClose={state.closePreview}
        onNeedMore={onNeedMore}
        onNeedNewer={onNeedNewer}
        showInChat={showInChat}
        onShowInChat={onShowInChat}
      />
      <InfoDialog item={state.inspecting} folders={folders} onClose={state.closeInfo} />
      <RenameDialog item={state.renaming} onClose={state.closeRename} onRename={state.rename} />
      <ShareDialog item={state.sharing} onClose={state.closeShare} onSave={state.saveShare} />
      <EditNoteDialog item={state.editing} onClose={state.closeEdit} onSave={state.saveText} />
      <MoveDialog
        items={state.moving}
        folders={folders}
        onClose={state.closeMove}
        onMove={(items, target, name) => {
          void state.moveTo(items, target, name);
          onMoved?.();
        }}
      />
    </>
  );
}
