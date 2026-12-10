"use client";

import { useState } from "react";
import * as RD from "@radix-ui/react-dialog";
import { Download, X } from "lucide-react";
import { MoveDialog } from "./move-dialog";
import type { useItemActions } from "./use-item-actions";
import type { FolderItem } from "@/lib/folders";
import { formatDate } from "@/lib/format";
import { Button, iconButtonClass } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { isHeic, previewKind } from "@/lib/file-kind";
import type { FileItem } from "@/lib/files";
import { formatBytes } from "@/lib/format";
import { downloadUrl } from "./api";

// 사진·영상·음악을 화면 가득 보기. 아래에 이름과 내려받기.
export function PreviewDialog({ item, onClose }: { item: FileItem | null; onClose: () => void }) {
  const kind = item ? previewKind(item.name) : null;
  return (
    <RD.Root open={!!item} onOpenChange={(open) => !open && onClose()}>
      <RD.Portal>
        <RD.Overlay className="dialog-overlay fixed inset-0 z-50 bg-black/85" />
        <RD.Content className="fixed inset-0 z-50 flex flex-col pt-safe focus:outline-none" aria-describedby={undefined}>
          {item && (
            <>
              <div className="flex items-center gap-3 px-4 py-3 text-white">
                <div className="min-w-0 flex-1">
                  <RD.Title className="truncate text-body-s font-medium">{item.name}</RD.Title>
                  <p className="font-mono text-micro text-white/60">{formatBytes(item.size)}</p>
                </div>
                <a
                  href={downloadUrl(item.id)}
                  download={item.name}
                  className="pressable inline-flex h-9 items-center gap-1.5 rounded-md bg-white px-3 text-caption font-semibold text-black"
                >
                  <Download className="w-4 h-4" aria-hidden />
                  내려받기
                </a>
                <RD.Close aria-label="닫기" className={`${iconButtonClass} text-white/80 hover:bg-white/10 hover:text-white`}>
                  <X className="w-5 h-5" aria-hidden />
                </RD.Close>
              </div>
              {/* 빈 곳을 누르면 닫힘 */}
              <div className="flex min-h-0 flex-1 items-center justify-center p-4 pb-safe" onClick={onClose}>
                {kind === "video" ? (
                  <video
                    src={downloadUrl(item.id, true)}
                    controls
                    autoPlay
                    playsInline
                    className="max-h-full max-w-full rounded-md"
                    onClick={(e) => e.stopPropagation()}
                  />
                ) : kind === "audio" ? (
                  <audio src={downloadUrl(item.id, true)} controls autoPlay onClick={(e) => e.stopPropagation()} className="w-full max-w-md" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    // 아이폰 원본(HEIC)은 브라우저가 못 열어서 서버가 풀어준 이미지로
                    src={isHeic(item.name) ? `/api/files/${item.id}/thumb?size=lg` : downloadUrl(item.id, true)}
                    alt={item.name}
                    className="max-h-full max-w-full rounded-md object-contain"
                    onClick={(e) => e.stopPropagation()}
                  />
                )}
              </div>
            </>
          )}
        </RD.Content>
      </RD.Portal>
    </RD.Root>
  );
}

export function RenameDialog({
  item,
  onClose,
  onRename,
}: {
  item: FileItem | null;
  onClose: () => void;
  onRename: (item: FileItem, name: string) => void;
}) {
  return (
    <Dialog open={!!item} onOpenChange={(open) => !open && onClose()} title="이름 바꾸기">
      {item && <RenameForm key={item.id} item={item} onClose={onClose} onRename={onRename} />}
    </Dialog>
  );
}

function RenameForm({ item, onClose, onRename }: { item: FileItem; onClose: () => void; onRename: (item: FileItem, name: string) => void }) {
  const [name, setName] = useState(item.name);
  const trimmed = name.trim();
  return (
    <form
      className="mt-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (trimmed && trimmed !== item.name) onRename(item, trimmed);
        onClose();
      }}
    >
      <Input
        value={name}
        onChange={(e) => setName(e.target.value)}
        aria-label="파일 이름"
        maxLength={255}
        autoFocus
        // 확장자 앞까지만 선택 — 이름만 바로 고칠 수 있게
        onFocus={(e) => {
          const dot = item.name.lastIndexOf(".");
          e.target.setSelectionRange(0, dot > 0 ? dot : item.name.length);
        }}
      />
      <div className="mt-4 flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          취소
        </Button>
        <Button type="submit" disabled={!trimmed}>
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
  onSave: (item: FileItem, body: ShareBody, done: string) => void;
}) {
  return (
    <Dialog open={!!item} onOpenChange={(open) => !open && onClose()} title="공유 설정">
      {item && <ShareForm key={item.id} item={item} onClose={onClose} onSave={onSave} />}
    </Dialog>
  );
}

function ShareForm({ item, onClose, onSave }: { item: FileItem; onClose: () => void; onSave: (item: FileItem, body: ShareBody, done: string) => void }) {
  // undefined = 기한을 건드리지 않음 (이미 걸린 만료 시각 유지)
  const [hours, setHours] = useState<number | null | undefined>(item.shareExpiresAt ? undefined : null);
  const [password, setPassword] = useState("");
  const [removePassword, setRemovePassword] = useState(false);
  const shared = item.shareToken !== null;

  return (
    <form
      className="mt-4 space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const body: ShareBody = { shared: true };
        if (hours !== undefined) body.shareExpiresHours = hours;
        if (password) body.sharePassword = password;
        else if (removePassword) body.sharePassword = null;
        onSave(item, body, shared ? "공유 설정을 바꿨어" : "공유를 켰어 — ⋯ 메뉴에서 링크를 복사해");
        onClose();
      }}
    >
      <p className="text-body-s text-text-2">
        {shared ? "링크를 아는 사람은 로그인 없이 받을 수 있어." : "지금은 공유하고 있지 않아. 저장하면 공유가 켜져."}
      </p>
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
      <div className="flex items-center gap-2">
        {shared && (
          <Button
            type="button"
            variant="danger"
            onClick={() => {
              onSave(item, { shared: false }, "공유를 껐어 — 이전 링크는 더 이상 열리지 않아");
              onClose();
            }}
          >
            공유 끄기
          </Button>
        )}
        <span className="flex-1" />
        <Button type="button" variant="ghost" onClick={onClose}>
          취소
        </Button>
        <Button type="submit">저장</Button>
      </div>
    </form>
  );
}

// 보낸 메모 고치기
export function EditNoteDialog({
  item,
  onClose,
  onSave,
}: {
  item: FileItem | null;
  onClose: () => void;
  onSave: (item: FileItem, text: string) => void;
}) {
  return (
    <Dialog open={!!item} onOpenChange={(open) => !open && onClose()} title="메모 고치기" className="max-w-md">
      {item && <EditNoteForm key={item.id} item={item} onClose={onClose} onSave={onSave} />}
    </Dialog>
  );
}

function EditNoteForm({ item, onClose, onSave }: { item: FileItem; onClose: () => void; onSave: (item: FileItem, text: string) => void }) {
  const [text, setText] = useState(item.text ?? "");
  const trimmed = text.trim();
  return (
    <form
      className="mt-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (trimmed && trimmed !== item.text) onSave(item, trimmed);
        onClose();
      }}
    >
      <textarea
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label="메모 내용"
        maxLength={20000}
        rows={7}
        className="w-full resize-y rounded-md border border-line bg-surface px-3 py-2.5 text-body-s leading-relaxed focus:border-accent"
      />
      <div className="mt-4 flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          취소
        </Button>
        <Button type="submit" disabled={!trimmed}>
          저장
        </Button>
      </div>
    </form>
  );
}

// 항목 동작에 딸린 다이얼로그 한 묶음 — 채팅 보기와 파일 보기가 같이 쓴다
export function ItemDialogs({
  state,
  folders,
  onMoved,
}: {
  state: ReturnType<typeof useItemActions>;
  folders: FolderItem[];
  /** 옮긴 뒤 할 일 (선택 해제 등) */
  onMoved?: () => void;
}) {
  return (
    <>
      <PreviewDialog item={state.previewing} onClose={state.closePreview} />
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
