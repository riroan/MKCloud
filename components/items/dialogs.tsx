"use client";

import { Fragment, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { preload } from "react-dom";
import * as RD from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, Copy, Download, Link2, Share, Star, Trash2, X } from "lucide-react";
import { MoveDialog } from "./move-dialog";
import type { ItemActions, useItemActions } from "./use-item-actions";
import { folderPathLabel, type FolderItem } from "@/lib/folders";
import { formatDate } from "@/lib/format";
import { Button, iconButtonClass } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { inlineType, KIND_LABELS, opensInApp, previewKind } from "@/lib/file-kind";
import type { FileItem } from "@/lib/files";
import { formatBytes } from "@/lib/format";
import { useToast } from "@/components/ui/toast";
import { downloadUrl, imageSrc } from "./api";
import { copyText } from "./clipboard";

const viewable = (i: FileItem) => i.text === null && opensInApp(i.name);

// 사진·영상·음악·글·코드를 화면 가득 보기. 위에 이름과 내려받기.
// 지금 화면의 볼 수 있는 항목끼리 ← → 키, 양옆 버튼, 좌우로 밀기로 넘겨 본다.
export function PreviewDialog({
  item,
  items = [],
  onNavigate,
  actions,
  onClose,
}: {
  item: FileItem | null;
  /** 지금 화면에 보이는 항목 (보이는 순서대로) — 이 중 미리 볼 수 있는 것끼리 넘긴다 */
  items?: FileItem[];
  onNavigate?: (item: FileItem) => void;
  /** 보면서 바로 즐겨찾기·휴지통 (사진 앱처럼) */
  actions?: ItemActions;
  onClose: () => void;
}) {
  const kind = item ? previewKind(item.name) : null;
  const gallery = items.filter(viewable);
  const index = item ? gallery.findIndex((i) => i.id === item.id) : -1;
  const prev = index > 0 ? gallery[index - 1] : null;
  const next = index >= 0 && index < gallery.length - 1 ? gallery[index + 1] : null;
  const go = (target: FileItem | null) => target && onNavigate?.(target);
  // 옆 사진을 미리 받아 둬서 넘길 때 바로 뜨게
  for (const near of [prev, next]) if (near && previewKind(near.name) === "image") preload(imageSrc(near), { as: "image" });
  // 미리보기를 연 뒤 즐겨찾기 등이 바뀌었으면 목록의 새 값으로
  const current = item ? (items.find((i) => i.id === item.id) ?? item) : null;
  const toast = useToast();
  const trash = () => {
    if (!current || !actions) return;
    // 지우고 다음 것으로 (마지막이면 앞 것, 하나뿐이면 닫기)
    const after = next ?? prev;
    actions.trash([current]);
    if (after) go(after);
    else onClose();
  };
  const touch = useRef<{ x: number; y: number } | null>(null);
  // 영상·음악 조작 중에는 키·밀기를 그쪽에 양보한다 (탐색·볼륨)
  const fromMedia = (target: EventTarget) => target instanceof HTMLMediaElement;

  return (
    <RD.Root open={!!item} onOpenChange={(open) => !open && onClose()}>
      <RD.Portal>
        <RD.Overlay className="dialog-overlay fixed inset-0 z-50 bg-black/85" />
        <RD.Content
          className="fixed inset-0 z-50 flex flex-col pt-safe focus:outline-none"
          aria-describedby={undefined}
          // ← → 로 넘길 때 닫기 버튼에 포커스 링이 생기지 않게 화면 자체에 포커스
          tabIndex={-1}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            (e.currentTarget as HTMLElement).focus();
          }}
          // 알림의 "되돌리기" 를 눌러도 미리보기가 닫히지 않게. 눌린 알림은 이 이벤트가 오기 전에
          // 이미 사라졌을 수 있다 (화면에서 떨어진 요소) — 그때도 닫지 않는다.
          onInteractOutside={(e) => {
            const target = e.target as HTMLElement;
            if (!target.isConnected || target.closest("[aria-live]")) e.preventDefault();
          }}
          onKeyDown={(e) => {
            if (fromMedia(e.target)) return;
            if (e.key === "ArrowLeft") go(prev);
            else if (e.key === "ArrowRight") go(next);
            // Delete · ⌘⌫ — 휴지통으로 (되돌리기 알림이 뜬다)
            else if (e.key === "Delete" || (e.key === "Backspace" && e.metaKey)) trash();
          }}
        >
          {item && (
            <>
              <div className="flex items-center gap-3 px-4 py-3 text-white">
                <div className="min-w-0 flex-1">
                  <RD.Title className="truncate text-body-s font-medium">{item.name}</RD.Title>
                  <p className="font-mono text-micro text-white/60">
                    {formatBytes(item.size)}
                    {gallery.length > 1 && index >= 0 && ` · ${index + 1} / ${gallery.length}`}
                  </p>
                </div>
                {actions && current && (
                  <>
                    {/* 다 보여주는 크기까지만 — 아주 큰 글을 통째로 클립보드에 넣지 않게 */}
                    {kind === "image" && (
                      <button
                        type="button"
                        aria-label="이미지 복사"
                        title="이미지 복사"
                        className={`${iconButtonClass} text-white/80 hover:bg-white/10 hover:text-white`}
                        onClick={() => actions.copyImage(current)}
                      >
                        <Copy className="w-[18px] h-[18px]" aria-hidden />
                      </button>
                    )}
                    {kind === "text" && current.size <= TEXT_LIMIT && (
                      <button
                        type="button"
                        aria-label="내용 복사"
                        title="내용 복사"
                        className={`${iconButtonClass} text-white/80 hover:bg-white/10 hover:text-white`}
                        onClick={async () => {
                          const ok = await copyText(fetch(downloadUrl(current.id)).then((r) => r.text()));
                          toast(ok ? "내용을 복사했어" : "복사하지 못했어", ok ? "ok" : "error");
                        }}
                      >
                        <Copy className="w-[18px] h-[18px]" aria-hidden />
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={current.starred ? "즐겨찾기 해제" : "즐겨찾기"}
                      aria-pressed={current.starred}
                      title={current.starred ? "즐겨찾기 해제" : "즐겨찾기"}
                      className={`${iconButtonClass} hover:bg-white/10 ${current.starred ? "text-kind-doc hover:text-kind-doc" : "text-white/80 hover:text-white"}`}
                      onClick={() => actions.star(current)}
                    >
                      <Star className={`w-[18px] h-[18px] ${current.starred ? "fill-current" : ""}`} aria-hidden />
                    </button>
                    <button
                      type="button"
                      aria-label="공유 링크 복사"
                      title="공유 링크 복사"
                      className={`${iconButtonClass} text-white/80 hover:bg-white/10 hover:text-white`}
                      onClick={() => actions.share(current)}
                    >
                      <Link2 className="w-[18px] h-[18px]" aria-hidden />
                    </button>
                    <button
                      type="button"
                      aria-label="휴지통으로"
                      title="휴지통으로"
                      className={`${iconButtonClass} text-white/80 hover:bg-white/10 hover:text-white`}
                      onClick={trash}
                    >
                      <Trash2 className="w-[18px] h-[18px]" aria-hidden />
                    </button>
                  </>
                )}
                {(kind === "image" || kind === "video") && (
                  <SaveToPhone items={[item]} className="text-white/80 hover:bg-white/10 hover:text-white" />
                )}
                <a
                  href={downloadUrl(item.id)}
                  download={item.name}
                  aria-label="내려받기"
                  title="내려받기"
                  className="pressable inline-flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-white px-3 py-1 text-caption font-semibold text-black"
                >
                  <Download className="w-4 h-4" aria-hidden />
                  <span className="hidden sm:inline">내려받기</span>
                </a>
                <RD.Close aria-label="닫기" className={`${iconButtonClass} text-white/80 hover:bg-white/10 hover:text-white`}>
                  <X className="w-5 h-5" aria-hidden />
                </RD.Close>
              </div>
              {/* 빈 곳을 누르면 닫힘 */}
              <div
                className="relative flex min-h-0 flex-1 items-center justify-center p-4"
                // 아래 여백은 홈 인디케이터(safe area)와 1rem 중 큰 쪽 — pb-safe 를 쓰면 p-4 의 아래 여백이 0 이 된다
                style={{ paddingBottom: "max(env(safe-area-inset-bottom), 1rem)" }}
                onClick={onClose}
                onTouchStart={(e) => {
                  touch.current = fromMedia(e.target) ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY };
                }}
                onTouchEnd={(e) => {
                  const start = touch.current;
                  touch.current = null;
                  if (!start) return;
                  const dx = e.changedTouches[0].clientX - start.x;
                  const dy = e.changedTouches[0].clientY - start.y;
                  // 아래로 쓸어내리면 닫기 (사진 앱처럼), 좌우로 밀면 앞뒤로
                  if (dy > 80 && dy > Math.abs(dx) * 1.5 && kind !== "text") return onClose();
                  if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
                  go(dx > 0 ? prev : next);
                }}
              >
                {kind === "video" ? (
                  <video
                    key={item.id}
                    src={downloadUrl(item.id, true)}
                    controls
                    autoPlay
                    playsInline
                    className="max-h-full max-w-full rounded-md"
                    onClick={(e) => e.stopPropagation()}
                  />
                ) : kind === "text" ? (
                  <TextPreview key={item.id} item={item} />
                ) : kind === "audio" ? (
                  <audio
                    key={item.id}
                    src={downloadUrl(item.id, true)}
                    controls
                    autoPlay
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-md"
                  />
                ) : (
                  <ZoomImage key={item.id} src={imageSrc(item)} alt={item.name} />
                )}
                {prev && <NavButton side="left" onClick={() => go(prev)} />}
                {next && <NavButton side="right" onClick={() => go(next)} />}
              </div>
            </>
          )}
        </RD.Content>
      </RD.Portal>
    </RD.Root>
  );
}

// 아이폰 원본(HEIC)은 브라우저가 못 열어서 서버가 풀어준 이미지로

const noopSubscribe = () => () => {};
// ponytail: 폰 메모리에 통째로 올리는 방식이라 상한을 둔다 — 넘으면 내려받기
const SHARE_LIMIT = 300 * 1024 * 1024;
// 폰(터치)이고 파일 공유가 되는 브라우저인지 — 맥에서는 그냥 내려받기가 낫다
const canShareFiles = () =>
  !!navigator.canShare &&
  matchMedia("(pointer: coarse)").matches &&
  navigator.canShare({ files: [new File([""], "x.jpg", { type: "image/jpeg" })] });

// 폰에서 사진·영상을 사진 앱에 저장 — 공유 시트의 "이미지 저장"·"비디오 저장" (내려받기는 '파일' 앱으로 간다)
export function SaveToPhone({ items, className }: { items: FileItem[]; className?: string }) {
  const supported = useSyncExternalStore(noopSubscribe, canShareFiles, () => false);
  const ready = useRef<{ key: string; files: File[] } | null>(null);
  const toast = useToast();
  // 공유하려면 통째로 메모리에 받아야 해서, 아주 큰 영상은 내려받기로
  if (!supported || items.reduce((n, i) => n + i.size, 0) > SHARE_LIMIT) return null;
  const key = items.map((i) => i.id).join(",");
  const share = async () => {
    try {
      if (ready.current?.key !== key) {
        const files = await Promise.all(
          items.map(async (item) => {
            const res = await fetch(downloadUrl(item.id));
            if (!res.ok) throw new Error(String(res.status));
            const blob = await res.blob();
            return new File([blob], item.name, { type: inlineType(item.name) ?? blob.type });
          }),
        );
        ready.current = { key, files };
      }
      await navigator.share({ files: ready.current.files });
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return; // 공유 시트를 그냥 닫음
      // 받는 사이 '누른 직후' 가 지나 사파리가 막았다 — 받아 둔 걸로 다시 누르면 된다
      if (e instanceof DOMException && e.name === "NotAllowedError" && ready.current?.key === key) toast("준비됐어 — 한 번 더 눌러줘");
      else toast("공유하지 못했어", "error");
    }
  };
  return (
    <button
      type="button"
      aria-label={items.length > 1 ? `사진 ${items.length}장 사진 앱에 저장·공유` : "사진 앱에 저장·공유"}
      title="사진 앱에 저장·공유"
      className={`${iconButtonClass} ${className ?? ""}`}
      onClick={share}
    >
      <Share className="w-[18px] h-[18px]" aria-hidden />
    </button>
  );
}

// 사진. 두 번 누르면 원래 크기로 키워 이리저리 옮겨 보고, 다시 두 번 누르면 화면에 맞춤.
function ZoomImage({ src, alt }: { src: string; alt: string }) {
  const [zoomed, setZoomed] = useState(false);
  // 두 번 누른 곳이 가운데 오도록 (이미지 안에서의 비율)
  const focus = useRef<{ x: number; y: number } | null>(null);
  const image = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      draggable={false}
      title={zoomed ? "두 번 눌러 화면에 맞추기" : "두 번 눌러 크게 보기"}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        focus.current = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
        setZoomed((z) => !z);
      }}
      className={zoomed ? "max-w-none cursor-zoom-out" : "max-h-full max-w-full cursor-zoom-in rounded-md object-contain"}
    />
  );
  if (!zoomed) return image;
  return (
    // 크게 볼 때는 이 칸 안에서 스크롤로 옮겨 본다 — 좌우로 밀어도 다음 사진으로 넘어가지 않게 터치를 막는다
    <div
      className="absolute inset-0 overflow-auto"
      onClick={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
      ref={(el) => {
        const f = focus.current;
        if (!el || !f) return;
        focus.current = null;
        requestAnimationFrame(() => {
          el.scrollLeft = f.x * el.scrollWidth - el.clientWidth / 2;
          el.scrollTop = f.y * el.scrollHeight - el.clientHeight / 2;
        });
      }}
    >
      <div className="flex min-h-full w-max min-w-full items-center justify-center p-4">{image}</div>
    </div>
  );
}

// 글·코드 파일 내용. 아주 큰 파일은 앞부분만 받아 보여준다.
const TEXT_LIMIT = 512 * 1024;

function TextPreview({ item }: { item: FileItem }) {
  const [text, setText] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const cut = item.size > TEXT_LIMIT;
  useEffect(() => {
    const ctrl = new AbortController();
    fetch(downloadUrl(item.id), { signal: ctrl.signal, headers: cut ? { Range: `bytes=0-${TEXT_LIMIT - 1}` } : undefined })
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then(setText, () => !ctrl.signal.aborted && setFailed(true));
    return () => ctrl.abort();
  }, [item.id, cut]);

  return (
    <div
      className="flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-md border border-line bg-surface"
      onClick={(e) => e.stopPropagation()}
    >
      {cut && <p className="border-b border-line px-4 py-2 text-caption text-text-3">앞부분 {formatBytes(TEXT_LIMIT)}만 보여줘 — 전부 보려면 내려받기</p>}
      <pre className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-words p-4 font-mono text-caption leading-relaxed text-text [overflow-wrap:anywhere]">
        {failed ? "불러오지 못했어" : text === null ? "불러오는 중…" : text || "(비어 있음)"}
      </pre>
    </div>
  );
}

function NavButton({ side, onClick }: { side: "left" | "right"; onClick: () => void }) {
  const Icon = side === "left" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      aria-label={side === "left" ? "이전" : "다음"}
      title={side === "left" ? "이전 (←)" : "다음 (→)"}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={`pressable absolute top-1/2 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white/90 hover:bg-black/70 hover:text-white sm:flex ${
        side === "left" ? "left-3" : "right-3"
      }`}
    >
      <Icon className="w-6 h-6" aria-hidden />
    </button>
  );
}

const fullDate = (iso: string) =>
  new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "long", timeStyle: "short" });

// 항목 정보 — 종류·크기·올린 때·보낸 기기·위치·공유 상태
export function InfoDialog({ item, folders, onClose }: { item: FileItem | null; folders: FolderItem[]; onClose: () => void }) {
  const rows: [string, string][] = item
    ? [
        ["종류", KIND_LABELS[item.kind] ?? "기타"],
        item.text !== null ? ["길이", `${item.text.length.toLocaleString("ko-KR")}자`] : ["크기", `${formatBytes(item.size)} (${item.size.toLocaleString("ko-KR")} 바이트)`],
        ["올린 때", fullDate(item.createdAt)],
        ["보낸 기기", item.device === "mobile" ? "폰" : "컴퓨터"],
        ["위치", folderPathLabel(folders, item.folderId) || "내 파일"],
        [
          "공유",
          item.shareToken
            ? [
                item.shareExpiresAt ? `${fullDate(item.shareExpiresAt)}까지` : "끌 때까지",
                item.shareHasPassword ? "비밀번호 있음" : null,
              ]
                .filter(Boolean)
                .join(" · ")
            : "안 함",
        ],
      ]
    : [];
  return (
    <Dialog open={!!item} onOpenChange={(open) => !open && onClose()} title="정보">
      {item && (
        <>
          <p className="mt-1 break-all text-body-s font-medium text-text-2">{item.name}</p>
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
  const link = shared ? `${window.location.origin}/s/${item.shareToken}` : null;
  // 폰에서는 시스템 공유 시트(카톡·메시지 등)로 바로 보낼 수 있다
  const canShare = "share" in navigator;
  const toast = useToast();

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
  items,
  onMoved,
}: {
  state: ReturnType<typeof useItemActions>;
  folders: FolderItem[];
  /** 지금 화면의 항목 — 미리보기에서 앞뒤로 넘길 때 쓴다 */
  items?: FileItem[];
  /** 옮긴 뒤 할 일 (선택 해제 등) */
  onMoved?: () => void;
}) {
  return (
    <>
      <PreviewDialog
        item={state.previewing}
        items={items}
        onNavigate={state.actions.preview}
        actions={state.actions}
        onClose={state.closePreview}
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
