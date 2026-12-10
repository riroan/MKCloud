"use client";

import { useState } from "react";
import * as RD from "@radix-ui/react-dialog";
import { Download, X } from "lucide-react";
import { Button, iconButtonClass } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { previewKind } from "@/lib/file-kind";
import type { FileItem } from "@/lib/files";
import { formatBytes } from "@/lib/format";
import { downloadUrl } from "./bubble";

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
                    src={downloadUrl(item.id, true)}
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
