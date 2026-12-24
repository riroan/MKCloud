import { isHeic } from "@/lib/file-kind";
import type { FileItem } from "@/lib/files";
import { goLogin } from "@/lib/go-login";

// JSON API 호출. 세션이 끊겼으면(401) 로그인 화면으로 보낸다.
export async function api<T = unknown>(url: string, method = "GET", body?: object): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) {
    goLogin();
    throw new Error("unauthenticated");
  }
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "failed");
  return res.json();
}

const BULK_MAX = 500; // /api/files/bulk 이 한 번에 받는 개수

/**
 * 여러 항목 한 번에 (휴지통·복원·완전 삭제·옮기기). 많으면 나눠서 보낸다.
 * 처리된 id 를 돌려준다 — 중간에 끊기면 앞부분만. 하나도 못 했으면 던진다.
 */
export async function bulk(action: "trash" | "restore" | "purge" | "move", ids: number[], extra?: object): Promise<number[]> {
  const done: number[] = [];
  for (let i = 0; i < ids.length; i += BULK_MAX) {
    const part = ids.slice(i, i + BULK_MAX);
    try {
      await api("/api/files/bulk", "POST", { action, ids: part, ...extra });
    } catch (e) {
      if (done.length === 0) throw e;
      break;
    }
    done.push(...part);
  }
  return done;
}

export const downloadUrl = (id: number, inline = false) => `/api/files/${id}/download${inline ? "?inline=1" : ""}`;

/**
 * PDF 링크: 맥에서는 새 탭(브라우저의 PDF 화면이 찾기·인쇄까지 된다), 폰에서는 앱 안에서 — 홈 화면 앱에서 새 탭은
 * 앱 밖으로 나가 버린다.
 */
export function pdfLinkProps(item: FileItem, preview: (item: FileItem) => void) {
  return {
    href: downloadUrl(item.id, true),
    target: "_blank",
    rel: "noopener",
    onClick: (e: React.MouseEvent) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || !matchMedia("(pointer: coarse)").matches) return;
      e.preventDefault();
      preview(item);
    },
  };
}

/** 사진 원본 주소. HEIC 는 브라우저가 못 그리므로 서버가 푼 큰 썸네일로 */
export const imageSrc = (item: { id: number; name: string }) =>
  isHeic(item.name) ? `/api/files/${item.id}/thumb?size=lg` : downloadUrl(item.id, true);

// 이보다 큰 사진은 크게 볼 때 원본 대신 화면에 맞춘 것(lg, 긴 변 2400px)을 받는다 — 폰 사진 한 장이 수 MB 라서
const VIEW_ORIGINAL_UNDER = 1024 * 1024;
const RESIZABLE = /\.(jpe?g|png|webp|avif)$/i;

/** 크게 보기에 쓸 사진 주소. 두 번 눌러 키우면 그때 원본(imageSrc)을 받는다. 움직이는 GIF 는 늘 원본. */
export const viewSrc = (item: { id: number; name: string; size: number }) =>
  item.size > VIEW_ORIGINAL_UNDER && RESIZABLE.test(item.name) ? `/api/files/${item.id}/thumb?size=lg` : imageSrc(item);

/** 끌어서 바탕화면·파인더에 놓으면 원본이 내려받아지게 (크롬) */
export function setDownloadDrag(e: React.DragEvent, item: { id: number; name: string }) {
  e.dataTransfer.setData("DownloadURL", `application/octet-stream:${item.name}:${window.location.origin}${downloadUrl(item.id)}`);
}

// 서버가 그린 <img> 는 React 가 붙기 전에 이미 로딩에 실패했을 수 있다 (그러면 onError 가 안 온다).
// 붙는 순간 실패한 상태인지 한 번 확인한다.
export function brokenImageRef(onBroken: () => void) {
  return (el: HTMLImageElement | null) => {
    if (el && el.complete && el.naturalWidth === 0) onBroken();
  };
}
