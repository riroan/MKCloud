import { test } from "node:test";
import { expect } from "./expect";
import { groupRuns, wideTiles } from "../lib/chat-runs";
import type { FileItem } from "../lib/files";

const at = (min: number) => new Date(Date.UTC(2026, 11, 1, 0, min)).toISOString();
const item = (id: number, kind: string, device: string, min: number) => ({ id, kind, device, createdAt: at(min) }) as FileItem;

test("groupRuns: 같은 기기에서 3분 안이면 한 묶음 — 처음과 끝을 표시", () => {
  const runs = groupRuns([item(1, "note", "mobile", 0), item(2, "note", "mobile", 2), item(3, "note", "desktop", 3), item(4, "note", "desktop", 10)]);
  expect(runs.map((r) => [r.head, r.tail])).toEqual([[true, false], [false, true], [true, true], [true, true]]);
});

test("wideTiles: 어느 장수든 줄이 꽉 찬다", () => {
  for (let n = 2; n <= 9; n++) {
    const wide = wideTiles(n);
    expect([wide % 2, (n - wide) % 3]).toEqual([0, 0]);
  }
});
