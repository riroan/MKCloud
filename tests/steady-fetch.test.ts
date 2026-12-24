import { test } from "node:test";
import { expect } from "./expect";
import { steady } from "../lib/steady-fetch";

const rsc = { headers: { rsc: "1" } };
const flaky = (...results: (Error | number)[]) => {
  let calls = 0;
  const fetcher = (async () => {
    const r = results[calls++];
    if (r instanceof Error) throw r;
    return new Response(null, { status: r });
  }) as typeof fetch;
  return { fetcher, count: () => calls };
};
const status = (f: typeof fetch, init?: RequestInit) => f("/", init).then((r) => String(r.status), (e: Error) => e.name);

test("steady: 화면 데이터는 연결이 돌아올 때까지 다시, 나머지는 그대로", async () => {
  const now = async () => {};
  const a = flaky(new TypeError("x"), 503, 200);
  expect(await status(steady(a.fetcher, now), rsc)).toBe("200");
  expect(a.count()).toBe(3);

  const plain = flaky(new TypeError("x"), 200);
  expect(await status(steady(plain.fetcher, now))).toBe("TypeError");
  const prefetch = flaky(new TypeError("x"), 200);
  expect(await status(steady(prefetch.fetcher, now), { headers: { rsc: "1", "next-router-prefetch": "1" } })).toBe("TypeError");
  const error = flaky(500);
  expect(await status(steady(error.fetcher, now), rsc)).toBe("500");

  // 기다리는 중에 취소하면 멈춘다
  const stop = new AbortController();
  const gone = flaky(new TypeError("x"), 200);
  expect(await status(steady(gone.fetcher, async () => stop.abort()), { ...rsc, signal: stop.signal })).toBe("AbortError");
  expect(gone.count()).toBe(1);
});

test("steady: 본문을 받다가 끊겨도 다시 받고, 주소는 그대로 전한다", async () => {
  let calls = 0;
  const fetcher = (async () => {
    const cut = calls++ === 0;
    const body = new ReadableStream({
      start(c) {
        c.enqueue(new TextEncoder().encode("앞"));
        if (cut) c.error(new TypeError("network"));
        else c.close();
      },
    });
    const res = new Response(body, { headers: { "content-type": "text/x-component" } });
    Object.defineProperties(res, { url: { value: "http://x/login" }, redirected: { value: true } });
    return res;
  }) as typeof fetch;
  const res = await steady(fetcher, async () => {})("/", rsc);
  expect(calls).toBe(2);
  expect([await res.text(), res.url, res.redirected, res.headers.get("content-type")]).toEqual(["앞", "http://x/login", true, "text/x-component"]);
});

test("steady: 서버가 화면을 그리다 실패한 응답은 몇 번 더 받아 보고, 계속 그러면 넘긴다", async () => {
  const bodies = (...list: string[]) => {
    let calls = 0;
    const fetcher = (async () => new Response(list[Math.min(calls++, list.length - 1)])) as typeof fetch;
    return { fetcher, count: () => calls };
  };
  const text = (f: typeof fetch) => steady(f, async () => {})("/", rsc).then((r) => r.text());
  const failed = '0:{"b":"x"}\n1f:E{"digest":"2955446541"}\n';

  const brief = bodies(failed, "0:ok");
  expect(await text(brief.fetcher)).toBe("0:ok");
  const long = bodies(failed);
  expect(await text(long.fetcher)).toBe(failed);
  expect(long.count()).toBe(5);
  // redirect·404 는 실패가 아니다
  const redirect = bodies('12:E{"digest":"NEXT_REDIRECT;replace;/files;307;"}\n', "x");
  await text(redirect.fetcher);
  expect(redirect.count()).toBe(1);
});
