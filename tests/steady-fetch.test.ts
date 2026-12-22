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
