"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import type { PDFDocumentLoadingTask, PDFDocumentProxy, PDFPageProxy, RenderTask } from "pdfjs-dist";
import { LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { focusForKeys } from "./focus-for-keys";
import type { FileItem } from "@/lib/files";
import { downloadUrl } from "./api";

const ASSETS = `/api/pdf-assets/${pdfjs.version}`;
const MAX_ZOOM = 5;
// 아이폰은 캔버스가 이보다 크면 아예 못 그린다 — 넘으면 조금 흐리게라도
const MAX_PIXELS = 12_000_000;

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/**
 * 필요한 조각만 받아 주되, 연결이 끊기면 돌아올 때까지 다시 받는다. pdf.js 에 주소만 주면 조각 하나를 놓쳤을 때
 * 그 쪽이 끝까지 하얗게 남는다 (다시 청하지 않는다).
 */
class SteadyRange extends pdfjs.PDFDataRangeTransport {
  private readonly ctrl = new AbortController();
  constructor(
    private readonly url: string,
    size: number,
    /** 서버가 거절했다 (지워진 파일 등) — 다시 해도 안 된다 */
    private readonly onRefused: () => void,
  ) {
    super(size, null);
  }

  override requestDataRange(begin: number, end: number) {
    void this.load(begin, end);
  }

  private async load(begin: number, end: number) {
    const { signal } = this.ctrl;
    while (!signal.aborted) {
      try {
        const res = await fetch(this.url, { signal, headers: { Range: `bytes=${begin}-${end - 1}` } });
        if (res.status === 206) return this.onDataRange(begin, new Uint8Array(await res.arrayBuffer()));
        if (res.status < 500) return this.onRefused();
      } catch {
        // 끊겼다 — 조금 뒤에 다시
      }
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }

  override abort() {
    this.ctrl.abort();
  }
}

type Doc = { pdf: PDFDocumentProxy; /** 첫 쪽의 가로÷세로 — 나머지 쪽은 그려질 때까지 이만큼 자리를 잡아 둔다 */ ratio: number };
type Lock = { wrong: boolean; answer: (password: string) => void };

/**
 * PDF 를 앱 안에서 본다. 폰의 홈 화면 앱에서 새 탭으로 열면 앱 밖으로 나가 버려서.
 * 위아래로 넘겨 보고, 두 손가락·두 번 누르기로 키운다. 보이는 쪽만 그리고 지나간 쪽은 지운다 (폰 메모리).
 */
export default function PdfView({ item, onFailed }: { item: FileItem; onFailed: (code: boolean) => void }) {
  const [doc, setDoc] = useState<Doc | null>(null);
  const [lock, setLock] = useState<Lock | null>(null);
  const fail = useRef(onFailed);
  useEffect(() => {
    fail.current = onFailed;
  });

  useEffect(() => {
    let stopped = false;
    let task: PDFDocumentLoadingTask | undefined;
    let worker: Worker | undefined;
    let range: SteadyRange | undefined;
    const load = async () => {
      worker = new Worker(new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url), { type: "module" });
      // 이 조각을 못 받으면 pdf.js 는 알지 못하고 하염없이 기다린다
      worker.onerror = () => !stopped && fail.current(true);
      range = new SteadyRange(downloadUrl(item.id, true), item.size, () => !stopped && fail.current(false));
      const loading = pdfjs.getDocument({
        range,
        worker: pdfjs.PDFWorker.create({ port: worker }),
        // 큰 문서는 보는 쪽만 받는다
        disableAutoFetch: true,
        disableStream: true,
        verbosity: pdfjs.VerbosityLevel.ERRORS,
        cMapUrl: `${ASSETS}/cmaps/`,
        standardFontDataUrl: `${ASSETS}/standard_fonts/`,
        wasmUrl: `${ASSETS}/wasm/`,
        iccUrl: `${ASSETS}/iccs/`,
      });
      task = loading;
      loading.onPassword = (answer: (password: string) => void, reason: number) =>
        setLock({ answer, wrong: reason === pdfjs.PasswordResponses.INCORRECT_PASSWORD });
      const pdf = await loading.promise;
      const { width, height } = (await pdf.getPage(1)).getViewport({ scale: 1 });
      if (stopped) return;
      setLock(null);
      setDoc({ pdf, ratio: width / height });
    };
    load().catch(() => !stopped && fail.current(false));
    return () => {
      stopped = true;
      range?.abort();
      // 일꾼이 죽었으면 destroy 가 답을 영영 기다린다
      void Promise.race([Promise.resolve(task?.destroy()).catch(() => {}), new Promise((resolve) => setTimeout(resolve, 1000))])
        .then(() => worker?.terminate());
    };
  }, [item.id, item.size]);

  if (lock) return <PasswordForm lock={lock} />;
  if (!doc) return <p className="text-body-s text-white/60">불러오는 중…</p>;
  return <Pages doc={doc} />;
}

function PasswordForm({ lock }: { lock: Lock }) {
  const [password, setPassword] = useState("");
  return (
    <form
      className="flex w-full max-w-xs flex-col items-center gap-3 rounded-xl border border-line bg-surface p-5 text-text"
      onClick={(e) => e.stopPropagation()}
      // 크게 보기의 단축키(← → · Delete 로 휴지통)가 글자를 치는 동안 먹지 않게
      onKeyDown={(e) => e.key !== "Escape" && e.stopPropagation()}
      onSubmit={(e) => {
        e.preventDefault();
        if (password) lock.answer(password);
      }}
    >
      <LockKeyhole className="h-6 w-6 text-text-3" aria-hidden />
      <label htmlFor="pdf-password" className="text-center text-body-s">
        비밀번호가 걸린 문서야
      </label>
      <Input id="pdf-password" type="password" autoFocus autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} />
      {lock.wrong && (
        <p role="alert" className="text-caption text-danger">
          비밀번호가 맞지 않아
        </p>
      )}
      <Button type="submit" className="w-full" disabled={!password}>
        열기
      </Button>
    </form>
  );
}

function Pages({ doc: { pdf, ratio } }: { doc: Doc }) {
  const scroller = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [page, setPage] = useState(1);
  // 키우거나 줄인 뒤에도 손가락 밑에 있던 곳이 그대로 있게 — 다시 그려진 직후에 스크롤을 맞춘다
  const anchor = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const zoomRef = useRef(1);

  useEffect(() => focusForKeys(scroller.current), []);

  useLayoutEffect(() => {
    zoomRef.current = zoom;
    const box = scroller.current!;
    const to = anchor.current;
    anchor.current = null;
    if (!to) return;
    sheet.current!.style.transform = "";
    box.scrollLeft = to.x * box.scrollWidth - to.left;
    box.scrollTop = to.y * box.scrollHeight - to.top;
  }, [zoom]);

  // 두 손가락: 움직이는 동안은 화면만 늘려 보이고, 떼면 그 크기로 또렷하게 다시 그린다
  useEffect(() => {
    const box = scroller.current!;
    const inner = sheet.current!;
    let pinch: { distance: number; left: number; top: number } | null = null;
    // 두 손가락을 하나씩 떼도, 다 뗄 때까지는 확대 동작이다
    let pinching = false;
    let factor = 1;
    let down = { at: 0, x: 0, y: 0 };
    let tapped = { at: 0, x: 0, y: 0 };
    let wheel = 1;
    const zoomTo = (next: number, left: number, top: number) => {
      const target = clamp(next, 1, MAX_ZOOM);
      inner.style.transform = "";
      if (Math.abs(target - zoomRef.current) < 0.02) return;
      zoomRef.current = target;
      anchor.current = { x: (box.scrollLeft + left) / box.scrollWidth, y: (box.scrollTop + top) / box.scrollHeight, left, top };
      setZoom(target);
    };
    const between = (e: TouchEvent) => {
      const [a, b] = [e.touches[0], e.touches[1]];
      const rect = box.getBoundingClientRect();
      return {
        distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
        left: (a.clientX + b.clientX) / 2 - rect.left,
        top: (a.clientY + b.clientY) / 2 - rect.top,
      };
    };
    const onStart = (e: TouchEvent) => {
      down = { at: performance.now(), x: e.touches[0].clientX, y: e.touches[0].clientY };
      if (e.touches.length !== 2) return;
      pinching = true;
      pinch = between(e);
      factor = 1;
      inner.style.transformOrigin = `${box.scrollLeft + pinch.left}px ${box.scrollTop + pinch.top}px`;
    };
    const onMove = (e: TouchEvent) => {
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      factor = clamp(between(e).distance / pinch.distance, 0.8 / zoomRef.current, MAX_ZOOM / zoomRef.current);
      inner.style.transform = `scale(${factor})`;
    };
    const onEnd = (e: TouchEvent) => {
      if (pinching) {
        // 확대하던 손가락을 뗀 것이 "옆으로 밀기" 로 읽히지 않게
        e.stopPropagation();
        if (pinch) zoomTo(zoomRef.current * factor, pinch.left, pinch.top);
        pinch = null;
        if (e.touches.length === 0) pinching = false;
        return;
      }
      if (zoomRef.current > 1) e.stopPropagation();
      const t = e.changedTouches[0];
      const now = performance.now();
      // 연달아 휙휙 넘기는 것도 손을 뗀 자리만 보면 두 번 누른 것 같다 — 움직이지 않고 짧게 누른 것만
      const tap = e.type === "touchend" && now - down.at < 250 && Math.hypot(t.clientX - down.x, t.clientY - down.y) < 10;
      if (!tap) tapped = { at: 0, x: 0, y: 0 };
      else if (now - tapped.at < 300 && Math.hypot(t.clientX - tapped.x, t.clientY - tapped.y) < 30) {
        e.preventDefault();
        const rect = box.getBoundingClientRect();
        zoomTo(zoomRef.current > 1 ? 1 : 2.2, t.clientX - rect.left, t.clientY - rect.top);
        tapped = { at: 0, x: 0, y: 0 };
      } else tapped = { at: now, x: t.clientX, y: t.clientY };
    };
    // 맥 트랙패드로 벌리기
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const rect = box.getBoundingClientRect();
      // 천천히 벌리면 한 번에 아주 조금씩 온다 — 모아서
      wheel *= Math.exp(-e.deltaY / 100);
      if (Math.abs(wheel - 1) < 0.03) return;
      const next = zoomRef.current * wheel;
      wheel = 1;
      zoomTo(next, e.clientX - rect.left, e.clientY - rect.top);
    };
    box.addEventListener("touchstart", onStart, { passive: true });
    box.addEventListener("touchmove", onMove, { passive: false });
    box.addEventListener("touchend", onEnd);
    box.addEventListener("touchcancel", onEnd);
    box.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      box.removeEventListener("touchstart", onStart);
      box.removeEventListener("touchmove", onMove);
      box.removeEventListener("touchend", onEnd);
      box.removeEventListener("touchcancel", onEnd);
      box.removeEventListener("wheel", onWheel);
    };
  }, []);

  // 돌리거나 창을 바꾸면 쪽 높이가 달라진다 — 보던 곳을 지키고 새 너비로 또렷하게 다시 그린다
  const [width, setWidth] = useState(0);
  const middleAt = useRef(0); // 화면 가운데가 전체의 어디쯤인지
  const seenWidth = useRef(0);
  useEffect(() => {
    const box = scroller.current!;
    seenWidth.current = box.clientWidth;
    let timer: ReturnType<typeof setTimeout>;
    const observer = new ResizeObserver(() => {
      if (box.clientWidth === seenWidth.current) return;
      seenWidth.current = box.clientWidth;
      if (box.scrollTop > 0) box.scrollTop = middleAt.current * box.scrollHeight - box.clientHeight / 2;
      clearTimeout(timer);
      timer = setTimeout(() => setWidth(seenWidth.current), 200);
    });
    observer.observe(box);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, []);

  const onScroll = () => {
    const box = scroller.current!;
    // 짧아지면서 브라우저가 끌어올린 것은 보던 곳이 아니다 (곧 위에서 맞춘다)
    if (box.clientWidth === seenWidth.current) middleAt.current = (box.scrollTop + box.clientHeight / 2) / box.scrollHeight;
    const middle = box.getBoundingClientRect().top + box.clientHeight / 2;
    const pages = [...sheet.current!.children];
    const at = pages.findIndex((p) => p.getBoundingClientRect().bottom >= middle);
    setPage(at < 0 ? pages.length : at + 1);
  };

  return (
    <div className="relative h-full w-full" onClick={(e) => e.stopPropagation()}>
      <div
        ref={scroller}
        tabIndex={0}
        role="document"
        aria-label={`PDF ${pdf.numPages}쪽`}
        onScroll={onScroll}
        className="h-full w-full overflow-auto overscroll-contain rounded-md outline-none [touch-action:pan-x_pan-y]"
      >
        <div ref={sheet} className="mx-auto flex flex-col gap-2" style={{ width: `${zoom * 100}%`, maxWidth: `${zoom * 56}rem` }}>
          {Array.from({ length: pdf.numPages }, (_, i) => (
            <Page key={i} pdf={pdf} number={i + 1} ratio={ratio} zoom={zoom} width={width} root={scroller} />
          ))}
        </div>
      </div>
      {pdf.numPages > 1 && (
        <p className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-caption tabular-nums text-white">
          {page} / {pdf.numPages}
        </p>
      )}
    </div>
  );
}

function Page({
  pdf,
  number,
  ratio,
  zoom,
  width,
  root,
}: {
  pdf: PDFDocumentProxy;
  number: number;
  ratio: number;
  zoom: number;
  /** 바뀌면 다시 그린다 */
  width: number;
  root: React.RefObject<HTMLDivElement | null>;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [own, setOwn] = useState(ratio);
  const drawn = useRef<PDFPageProxy | null>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { root: root.current, rootMargin: "100% 0px" });
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, [root]);

  useEffect(() => {
    if (!near) return;
    const el = box.current!;
    let task: RenderTask | undefined;
    let canvas: HTMLCanvasElement | undefined;
    let stopped = false;
    const draw = async () => {
      const page = await pdf.getPage(number);
      drawn.current = page;
      if (stopped) return;
      const base = page.getViewport({ scale: 1 });
      setOwn(base.width / base.height);
      const sharp = (el.clientWidth / base.width) * Math.min(window.devicePixelRatio || 1, 3);
      const scale = Math.min(sharp, Math.sqrt(MAX_PIXELS / (base.width * base.height)));
      const viewport = page.getViewport({ scale });
      canvas = document.createElement("canvas");
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.className = "block h-full w-full";
      task = page.render({ canvas, viewport });
      await task.promise;
      // 다 그린 뒤에 갈아 끼운다 — 키운 직후에는 앞의 그림이 늘어난 채 보이다가 또렷해진다
      if (!stopped) clear(el, canvas);
    };
    draw().catch(() => {}); // 지나가서 그만둔 것
    return () => {
      stopped = true;
      task?.cancel();
      // 그리다 만 것은 화면에 붙은 적이 없어 clear 가 못 본다
      if (canvas && !canvas.isConnected) canvas.width = canvas.height = 0;
    };
  }, [near, pdf, number, zoom, width]);

  // 멀어지면 지운다. pdf.js 가 쥐고 있는 그 쪽의 그림도 놓게 한다 — 스캔한 문서는 한 쪽에 수십 MB 다
  useEffect(() => {
    if (!near) return;
    const el = box.current!;
    return () => {
      clear(el);
      drawn.current?.cleanup();
      drawn.current = null;
    };
  }, [near]);

  return <div ref={box} className="w-full shrink-0 overflow-hidden bg-white" style={{ aspectRatio: own }} />;
}

/** 사파리는 화면에서 떼도 캔버스 메모리를 바로 돌려주지 않는다 — 크기를 0 으로 줄여서 */
function clear(el: HTMLElement, next?: HTMLCanvasElement) {
  for (const old of el.querySelectorAll("canvas")) old.width = old.height = 0;
  el.replaceChildren(...(next ? [next] : []));
}
