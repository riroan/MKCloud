import { withUser } from "@/lib/api";
import { onShutdown, subscribe } from "@/lib/bus";

export const dynamic = "force-dynamic";

// GET /api/events — Server-Sent Events. 목록이 바뀌면 (다른 기기에서 보냈거나 지웠거나) 바로 "change" 를 보낸다.
// 화면은 이걸 받으면 목록을 새로 받아온다. 내용은 싣지 않는다 (신호만).
export const GET = withUser(async (req, userId) => {
  if (req.method === "HEAD") return new Response(null);
  const encoder = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (text: string) => {
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          cleanup(); // 이미 닫힌 연결
        }
      };
      send("retry: 3000\n\n");
      const unsubscribe = subscribe(userId, () => send("event: change\ndata: 1\n\n"));
      // 중간의 프록시가 조용한 연결을 끊지 않게 주기적으로 주석 줄
      const beat = setInterval(() => send(": ping\n\n"), 25_000);
      const forget = onShutdown(() => cleanup());
      cleanup = () => {
        clearInterval(beat);
        unsubscribe();
        forget();
        cleanup = () => {};
        try {
          controller.close();
        } catch {
          // 이미 닫힘
        }
      };
      req.signal.addEventListener("abort", () => cleanup());
      if (req.signal.aborted) cleanup(); // 로그인을 확인하는 사이 끊겼다
    },
    cancel() {
      cleanup();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      // nginx 계열 프록시가 응답을 모아 두지 않게
      "X-Accel-Buffering": "no",
    },
  });
});
