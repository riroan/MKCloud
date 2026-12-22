import { test } from "node:test";
import { expect } from "./expect";
import { createOnce } from "../lib/once";

test("createOnce: 같은 key 는 한 번만, 실패하면 다시, 오래된 건 잊는다", async () => {
  const once = createOnce<number>(2);
  let n = 0;
  const work = async () => ++n;
  expect(await Promise.all([once("a", work), once("a", work)])).toEqual([1, 1]);
  expect(await once("a", work)).toBe(1);

  let failed = false;
  await once("b", async () => Promise.reject(new Error("x"))).catch(() => (failed = true));
  expect(failed).toBe(true);
  expect(await once("b", work)).toBe(2);

  await once("c", work); // a 가 밀려난다
  expect(await once("a", work)).toBe(4);
});
