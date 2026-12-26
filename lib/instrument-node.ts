import { subscribe } from "node:diagnostics_channel";
import { ServerResponse, type IncomingMessage, type Server, type ServerResponse as Response } from "node:http";
import { restoreContentLength } from "@/lib/body-length";
import { closeAll } from "@/lib/bus";

restoreContentLength(ServerResponse);

const IDLE_MS = 10 * 60_000;

let server: Server | undefined;

// Node 는 요청 하나를 5분까지만 받는다 — curl·단축어로 큰 파일을 보내면 도중에 끊긴다 (화면에서는 조각으로 보내 괜찮다).
// 머리말을 천천히 보내는 것은 headersTimeout(1분)이 여전히 막는다
subscribe("http.server.request.start", (message) => {
  const { server: from, request, response } = message as { server: Server; request: IncomingMessage; response: Response };
  server = from;
  server.requestTimeout = 0;
  // 대신 한참 아무것도 오가지 않으면 끊는다 — 보내다 와이파이를 벗어난 폰은 끊겼다는 말도 없이 사라진다 (다음 요청 때 Node 가 되돌린다)
  if (request.method === "GET" || request.method === "HEAD") return;
  request.socket.setTimeout(IDLE_MS);
  // 다 받은 뒤에는 기다린다 — 몇십 GB 의 해시를 재거나, 받는 쪽이 내려받기를 멈춰 둔 것일 수 있다
  request.once("end", () => {
    if (!response.writableEnded) request.socket.setTimeout(0);
  });
});

// 내려갈 때 Next 는 모든 연결이 끝나기를 기다린다. 열린 탭의 실시간 연결은 끝나지 않고, 끊어도 그 연결로 곧 다른 요청이 온다
// — 배포할 때마다 강제로 꺼질 때까지(30초) 기다리지 않게, 받던 것·주던 것만 마저 하고 쉬는 연결은 바로 닫는다
process.once("SIGTERM", () => {
  closeAll();
  setInterval(() => server?.closeIdleConnections(), 200);
});
