// 큰 파일을 받을 때 브라우저가 진행률과 남은 시간을 보여주려면 Content-Length 가 있어야 하는데, Next 는 라우트가 붙인
// Content-Length 를 늘 지운다 (next/dist/server/send-response.js). 그래서 다른 이름으로 넘기고 나가기 직전에 되돌린다.
import type { ServerResponse } from "node:http";

export const BODY_LENGTH = "x-body-length";

type WriteHead = ServerResponse["writeHead"];

/** 서버가 뜰 때 한 번 (instrumentation.ts) */
export function restoreContentLength(response: { prototype: ServerResponse }) {
  const original = response.prototype.writeHead as (this: ServerResponse, ...args: unknown[]) => ServerResponse;
  response.prototype.writeHead = function (this: ServerResponse, ...args: unknown[]) {
    const length = this.getHeader(BODY_LENGTH);
    if (length !== undefined) {
      this.removeHeader(BODY_LENGTH);
      // 도중에 압축되는 응답(글 파일 등)은 길이가 달라진다
      if (!this.hasHeader("content-encoding")) this.setHeader("Content-Length", length);
    }
    return original.apply(this, args);
  } as WriteHead;
}
