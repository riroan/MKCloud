"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { FileItem } from "@/lib/files";
import { imageSrc, viewSrc } from "./api";
import { MediaFailed } from "./media-failed";

const MAX_SCALE = 6;
const DOUBLE_TAP_SCALE = 2.5;
const DOUBLE_TAP_MS = 280;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

type Start = { x: number; y: number; tx: number; ty: number; time: number; axis: "x" | "y" | null; moved: boolean };
type Pinch = { dist: number; mx: number; my: number; s: number; x: number; y: number };

/**
 * 사진 한 장을 손가락으로 다룬다 (사진 앱처럼):
 * - 좌우로 밀면 사진이 따라오고, 충분히 밀면 앞뒤 사진으로. 아래로 쓸어내리면 닫힌다.
 * - 두 손가락(맥은 트랙패드 핀치)·두 번 누르기로 확대, 확대한 채로는 끌어서 옮겨 본다.
 * - 한 번 누르면 위아래 버튼 줄을 숨기고 보인다. 맥에서는 사진 바깥을 누르면 닫힌다.
 * 움직이는 동안은 React 를 거치지 않고 style 만 바꾼다 — 60/120fps 로 따라오게.
 */
function shownThumb(id: number): string | undefined {
  if (typeof document === "undefined") return;
  const thumbs = document.querySelectorAll<HTMLImageElement>(`img[src^="/api/files/${id}/thumb"]`);
  return [...thumbs].find((img) => img.complete && img.naturalWidth > 0)?.getAttribute("src") ?? undefined;
}

export function ImageStage({
  item,
  hasPrev,
  hasNext,
  onStep,
  onClose,
  onToggleBars,
}: {
  item: FileItem;
  hasPrev: boolean;
  hasNext: boolean;
  onStep: (direction: -1 | 1) => void;
  onClose: () => void;
  onToggleBars: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const view = useRef({ s: 1, x: 0, y: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const start = useRef<Start | null>(null);
  const pinch = useRef<Pinch | null>(null);
  const lastTap = useRef(0);
  const tapTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const original = imageSrc(item);
  const [src, setSrc] = useState(viewSrc(item));
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  // 방금 누른 목록에 떠 있던 썸네일 — 새로 받지 않고 그 자리에서 바로 보인다
  const [shown] = useState(() => shownThumb(item.id));
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => () => clearTimeout(tapTimer.current), []);

  // 확대하면 원본을 뒤에서 받아 다 풀린 다음 바꿔 끼운다 — 바뀌는 순간이 보이지 않게
  useEffect(() => {
    if (!zoomed || src === original) return;
    let stale = false;
    const full = new Image();
    full.src = original;
    full.decode().then(
      () => !stale && setSrc(original),
      () => {},
    );
    return () => {
      stale = true;
    };
  }, [zoomed, src, original]);

  const paint = (animate = false) => {
    const el = layer.current;
    if (!el) return;
    const { s, x, y } = view.current;
    el.style.transition = animate ? "transform 240ms cubic-bezier(0.2, 0.8, 0.2, 1)" : "none";
    el.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${s})`;
  };
  // 확대한 사진이 화면 밖으로 달아나지 않게
  const bound = () => {
    const v = view.current;
    const w = (image.current?.offsetWidth ?? 0) * v.s;
    const h = (image.current?.offsetHeight ?? 0) * v.s;
    const mx = Math.max(0, (w - (box.current?.clientWidth ?? 0)) / 2);
    const my = Math.max(0, (h - (box.current?.clientHeight ?? 0)) / 2);
    v.x = clamp(v.x, -mx, mx);
    v.y = clamp(v.y, -my, my);
  };
  /** 화면의 한 점(clientX·Y)을 고정한 채 배율을 바꾼다 */
  const zoomAt = (s: number, clientX: number, clientY: number) => {
    const r = box.current!.getBoundingClientRect();
    const px = clientX - r.left - r.width / 2;
    const py = clientY - r.top - r.height / 2;
    const v = view.current;
    const k = s / v.s;
    view.current = { s, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
  };
  /** 아래로 끌어내린 만큼 뒤 막을 걷는다 */
  const dim = (down: number) => {
    const backdrop = document.querySelector<HTMLElement>(".preview-backdrop");
    if (!backdrop) return;
    backdrop.style.transition = down ? "none" : "opacity 200ms";
    backdrop.style.opacity = down ? String(1 - Math.min(0.7, down / 400)) : "";
  };
  const settle = () => {
    const v = view.current;
    if (v.s < 1.05) view.current = { s: 1, x: 0, y: 0 };
    else bound();
    dim(0);
    setZoomed(view.current.s > 1);
    paint(true);
  };
  // 긴 캡처·파노라마는 화면에 다 넣으면 실처럼 가늘다 — 짧은 변이 화면을 채우는 배율. 원본의 점보다 크게는 말고
  const fill = () => {
    const el = image.current;
    const b = box.current;
    if (!el?.offsetWidth || !b) return 1;
    const actual = (item.width ?? el.naturalWidth) / el.offsetWidth;
    return Math.min(Math.max(b.clientWidth / el.offsetWidth, b.clientHeight / el.offsetHeight), actual);
  };
  const maxScale = () => Math.max(MAX_SCALE, fill() * 2);
  const toggleZoom = (x: number, y: number) => {
    if (view.current.s > 1) view.current = { s: 1, x: 0, y: 0 };
    else zoomAt(Math.max(DOUBLE_TAP_SCALE, fill()), x, y);
    settle();
  };

  const beginSingle = (x: number, y: number, moved: boolean) => {
    start.current = { x, y, tx: view.current.x, ty: view.current.y, time: performance.now(), axis: null, moved };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (e.pointerType !== "mouse" || view.current.s > 1) box.current?.setPointerCapture(e.pointerId);
    const [a, b] = [...pointers.current.values()];
    if (b) {
      const r = box.current!.getBoundingClientRect();
      const { s, x, y } = view.current;
      pinch.current = {
        dist: Math.hypot(a.x - b.x, a.y - b.y),
        mx: (a.x + b.x) / 2 - r.left - r.width / 2,
        my: (a.y + b.y) / 2 - r.top - r.height / 2,
        s,
        x,
        y,
      };
      start.current = null;
    } else beginSingle(e.clientX, e.clientY, false);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const [a, b] = [...pointers.current.values()];
    const p = pinch.current;
    if (p && b) {
      const r = box.current!.getBoundingClientRect();
      const s = clamp((p.s * Math.hypot(a.x - b.x, a.y - b.y)) / p.dist, 0.8, maxScale());
      const mx = (a.x + b.x) / 2 - r.left - r.width / 2;
      const my = (a.y + b.y) / 2 - r.top - r.height / 2;
      const k = s / p.s;
      view.current = { s, x: mx - (p.mx - p.x) * k, y: my - (p.my - p.y) * k };
      return paint();
    }
    const st = start.current;
    if (!st) return;
    const dx = e.clientX - st.x;
    const dy = e.clientY - st.y;
    if (!st.moved && Math.hypot(dx, dy) < 8) return;
    st.moved = true;
    const v = view.current;
    if (v.s > 1) {
      view.current = { s: v.s, x: st.tx + dx, y: st.ty + dy };
      bound();
      return paint();
    }
    if (e.pointerType === "mouse") return;
    st.axis ??= Math.abs(dx) > Math.abs(dy) ? "x" : "y";
    if (st.axis === "x") {
      // 더 넘길 사진이 없는 쪽으로는 뻑뻑하게
      const blocked = dx > 0 ? !hasPrev : !hasNext;
      view.current = { s: 1, x: blocked ? dx * 0.25 : dx, y: 0 };
    } else {
      const down = Math.max(0, dy);
      // 사진은 조금 작아지고 뒤 막이 걷히며 아래 화면이 드러난다 — 놓으면 닫힌다는 걸 알 수 있게
      view.current = { s: 1 - Math.min(0.2, down / 1200), x: 0, y: down };
      dim(down);
    }
    paint();
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (!pointers.current.delete(e.pointerId)) return;
    if (pinch.current) {
      if (pointers.current.size > 0) {
        // 한 손가락만 남으면 이어서 끌기
        pinch.current = null;
        const [rest] = pointers.current.values();
        return beginSingle(rest.x, rest.y, true);
      }
      pinch.current = null;
      return settle();
    }
    const st = start.current;
    start.current = null;
    if (!st) return settle();
    const dx = e.clientX - st.x;
    const dy = e.clientY - st.y;
    const speed = (d: number) => Math.abs(d) / Math.max(1, performance.now() - st.time);
    if (!st.moved) {
      if (e.pointerType === "mouse") {
        if (e.target === box.current && view.current.s === 1) onClose();
        return;
      }
      const now = performance.now();
      if (now - lastTap.current < DOUBLE_TAP_MS) {
        lastTap.current = 0;
        clearTimeout(tapTimer.current);
        return toggleZoom(e.clientX, e.clientY);
      }
      lastTap.current = now;
      tapTimer.current = setTimeout(onToggleBars, DOUBLE_TAP_MS);
      return;
    }
    if (st.axis === "x") {
      const direction = dx < 0 ? 1 : -1;
      const enough = Math.abs(dx) > 90 || (Math.abs(dx) > 30 && speed(dx) > 0.45);
      if (enough && (direction === 1 ? hasNext : hasPrev)) {
        view.current = { s: 1, x: -direction * (box.current?.clientWidth ?? 400), y: 0 };
        paint(true);
        setTimeout(() => onStep(direction), 130);
        return;
      }
    } else if (st.axis === "y" && (dy > 110 || (dy > 40 && speed(dy) > 0.5))) return onClose();
    settle();
  };

  const onPointerCancel = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    pinch.current = null;
    start.current = null;
    settle();
  };

  // 트랙패드: 핀치(ctrl+휠로 온다)로 확대, 확대한 채 두 손가락으로 옮기기. 페이지 자체가 확대되지 않게 막아야 해서 직접 붙인다
  const wheel = useRef<(e: WheelEvent) => void>(() => {});
  useEffect(() => {
    wheel.current = (e) => {
      const v = view.current;
      if (e.ctrlKey) {
        e.preventDefault();
        zoomAt(clamp(v.s * Math.exp(-e.deltaY / 100), 1, maxScale()), e.clientX, e.clientY);
      } else if (v.s > 1) {
        e.preventDefault();
        view.current = { ...v, x: v.x - e.deltaX, y: v.y - e.deltaY };
      } else return;
      bound();
      paint();
      setZoomed(view.current.s > 1);
    };
  });
  useEffect(() => {
    const el = box.current;
    const onWheel = (e: WheelEvent) => wheel.current(e);
    el?.addEventListener("wheel", onWheel, { passive: false });
    return () => el?.removeEventListener("wheel", onWheel);
  }, []);

  // 키워 보다가 폰을 돌리면 — 새 화면에 맞게 다시 가둔다
  const refit = useEffectEvent(() => {
    if (view.current.s <= 1) return;
    bound();
    paint();
  });
  useEffect(() => {
    const onResize = () => refit();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // 못 열면 원본으로, 그것도 안 되면 서버가 그린 그림으로 — 이름은 .jpg 인데 속은 HEIC 인 사진을 맥의 크롬은 못 연다
  const tried = useRef(new Set<string>());
  const onError = () => {
    tried.current.add(src);
    const other = [original, `/api/files/${item.id}/thumb?size=lg`].find((u) => !tried.current.has(u));
    if (other) setSrc(other);
    else setFailed(true);
  };
  const retry = () => {
    tried.current.clear();
    view.current = { s: 1, x: 0, y: 0 };
    setZoomed(false);
    setLoaded(false);
    setSrc(viewSrc(item));
    setFailed(false);
  };

  return (
    <div
      ref={box}
      className="absolute inset-0 flex touch-none select-none items-center justify-center overflow-hidden"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onDoubleClick={(e) => (e.nativeEvent as PointerEvent).pointerType !== "touch" && matchMedia("(pointer: fine)").matches && toggleZoom(e.clientX, e.clientY)}
    >
      {failed ? (
        <MediaFailed id={item.id} message="사진을 열지 못했어 — 손상됐거나 연결이 끊겼을 수 있어" onRetry={retry} />
      ) : (
        <div ref={layer} className="pointer-events-none flex h-full w-full items-center justify-center will-change-transform sm:p-4">
          {/* 다 받을 때까지는 이미 받아 둔 썸네일을 같은 자리에 — 검은 화면에서 기다리지 않게 */}
          {!loaded && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/api/files/${item.id}/thumb`}
              alt=""
              aria-hidden
              style={{
                // 작은 그림은 제 크기까지만 — 다 받은 뒤와 크기가 같게
                ...(item.width && item.height && { maxWidth: item.width, maxHeight: item.height }),
                ...(shown && { backgroundImage: `url("${shown}")` }),
              }}
              className="absolute h-full w-full bg-contain bg-center bg-no-repeat object-contain bg-origin-content sm:p-4"
            />
          )}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={(el) => {
              image.current = el;
              // React 가 붙기 전에 이미 받은 경우
              if (el?.complete && el.naturalWidth > 0) setLoaded(true);
            }}
            src={src}
            alt={item.name}
            draggable={false}
            onLoad={() => setLoaded(true)}
            // 화면에 맞춘 이미지를 못 만들면 원본으로
            onError={onError}
            className={`pointer-events-auto max-h-full max-w-full object-contain sm:rounded-md ${zoomed ? "cursor-grab active:cursor-grabbing" : "sm:cursor-zoom-in"} ${loaded ? "" : "opacity-0"}`}
          />
        </div>
      )}
    </div>
  );
}
