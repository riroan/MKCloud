// 채팅 타임라인을 묶음으로 나누기 (순수 함수).
import type { FileItem } from "@/lib/files";

/** 같은 기기에서 2분 안에 이어서 보낸 사진들 */
const SAME_BATCH_MS = 2 * 60_000;
const sameBatch = (a: FileItem, b: FileItem) =>
  a.kind === "image" &&
  b.kind === "image" &&
  a.device === b.device &&
  Math.abs(new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()) <= SAME_BATCH_MS;

/** 연달아 보낸 사진은 묶고, 나머지는 하나씩 — 순서는 그대로 */
export function batchPhotos(items: FileItem[]): FileItem[][] {
  const runs: FileItem[][] = [];
  for (const item of items) {
    const last = runs[runs.length - 1];
    if (last && sameBatch(last[last.length - 1], item)) last.push(item);
    else runs.push([item]);
  }
  return runs;
}

/** 같은 기기에서 3분 안에 이어 보낸 것끼리는 붙여 두고 시각은 마지막에만 — 말풍선마다 시각이 붙어 어수선하지 않게 */
const SAME_GROUP_MS = 3 * 60_000;
export type Run = { items: FileItem[]; /** 묶음의 첫 말풍선 */ head: boolean; /** 묶음의 마지막 말풍선 */ tail: boolean };
export function groupRuns(items: FileItem[]): Run[] {
  const runs = batchPhotos(items);
  const joined = (a: FileItem[] | undefined, b: FileItem[] | undefined) =>
    !!a && !!b && a[0].device === b[0].device && +new Date(b[0].createdAt) - +new Date(a[a.length - 1].createdAt) <= SAME_GROUP_MS;
  return runs.map((run, i) => ({ items: run, head: !joined(runs[i - 1], run), tail: !joined(run, runs[i + 1]) }));
}

/**
 * 앨범의 몇 번째 칸까지 한 줄에 둘씩 넓게 놓을지. 나머지는 셋씩 — 마지막 줄에 빈 칸이 남지 않는다.
 * 2 → 2 · 4 → 2+2 · 5 → 2+3 · 7 → 2+2+3 · 8 → 2+3+3
 */
export const wideTiles = (count: number): number => (count % 3 === 1 ? Math.min(4, count) : count % 3 === 2 ? 2 : 0);
