import { createServer, get, ServerResponse, type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { BODY_LENGTH, restoreContentLength } from "../lib/body-length";
import { expect } from "./expect";

class Patched extends ServerResponse {}
restoreContentLength(Patched as unknown as { prototype: ServerResponse });

async function headersOf(extra: Record<string, string>): Promise<IncomingHttpHeaders> {
  const server = createServer({ ServerResponse: Patched as typeof ServerResponse }, (_req, res) => {
    for (const [name, value] of Object.entries(extra)) res.setHeader(name, value);
    // 스트림처럼 나눠 보낸다 — 길이를 모르면 chunked 가 된다
    res.write("abc");
    res.end("de");
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  try {
    return await new Promise((ok, no) => {
      get({ host: "127.0.0.1", port: (server.address() as AddressInfo).port }, (res) => res.resume().on("end", () => ok(res.headers))).on("error", no);
    });
  } finally {
    server.close();
  }
}

test("넘긴 길이가 Content-Length 로 나가고, 안에서 쓰는 이름은 새지 않는다", async () => {
  const headers = await headersOf({ [BODY_LENGTH]: "5" });
  expect(headers["content-length"]).toBe("5");
  expect(headers[BODY_LENGTH]).toBe(undefined);
});

test("압축된 응답에는 원래 길이를 붙이지 않는다", async () => {
  const headers = await headersOf({ [BODY_LENGTH]: "999", "Content-Encoding": "identity" });
  expect(headers["content-length"]).toBe(undefined);
  expect(headers[BODY_LENGTH]).toBe(undefined);
});
