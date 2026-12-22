import type { FileItem } from "@/lib/files";

/**
 * 두 항목이 화면에 똑같이 보이는지. 서버에서 목록을 새로 받으면 내용이 같아도 객체는 전부 새것이라,
 * 줄마다 이걸로 견줘서 정말 바뀐 것만 다시 그린다 (React.memo 비교용). 값은 모두 원시값이다.
 */
export function sameItem(a: FileItem, b: FileItem): boolean {
  if (a === b) return true;
  for (const key of Object.keys(a) as (keyof FileItem)[]) if (a[key] !== b[key]) return false;
  return true;
}

/** 항목(item)만 내용으로, 나머지 props 는 그대로 견준다 */
export function sameItemProps<P extends { item: FileItem }>(a: P, b: P): boolean {
  for (const key of Object.keys({ ...a, ...b }) as (keyof P)[]) {
    if (key === "item") {
      if (!sameItem(a.item, b.item)) return false;
    } else if (a[key] !== b[key]) return false;
  }
  return true;
}
