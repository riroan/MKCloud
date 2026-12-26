// 폴더 트리 계산 (순수 함수 — 서버·클라이언트 공용).

/** 이름순 — 숫자는 크기대로 (2 다음 10). 서버와 화면이 같은 차례를 쓴다 */
export const byName = new Intl.Collator("ko", { numeric: true }).compare;

export type FolderItem = { id: number; name: string; parentId: number | null };

/** 최상위부터 해당 폴더까지의 경로. 없는 id 면 빈 배열. (순환이 있어도 멈춤) */
export function folderTrail(folders: FolderItem[], id: number | null): FolderItem[] {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const trail: FolderItem[] = [];
  const seen = new Set<number>();
  let current = id === null ? undefined : byId.get(id);
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    trail.unshift(current);
    current = current.parentId === null ? undefined : byId.get(current.parentId);
  }
  return trail;
}

/** 해당 폴더와 그 아래 모든 폴더의 id */
export function descendantIds(folders: FolderItem[], id: number): number[] {
  const children = new Map<number, number[]>();
  for (const f of folders) {
    if (f.parentId === null) continue;
    children.set(f.parentId, [...(children.get(f.parentId) ?? []), f.id]);
  }
  const out: number[] = [];
  const stack = [id];
  const seen = new Set<number>();
  while (stack.length) {
    const next = stack.pop()!;
    if (seen.has(next)) continue;
    seen.add(next);
    out.push(next);
    stack.push(...(children.get(next) ?? []));
  }
  return out;
}

/** 이름순 트리를 깊이와 함께 펼친 목록 (폴더 고르기 화면용) */
export function flattenTree(folders: FolderItem[]): (FolderItem & { depth: number })[] {
  const byParent = new Map<number | null, FolderItem[]>();
  for (const f of folders) byParent.set(f.parentId, [...(byParent.get(f.parentId) ?? []), f]);
  const out: (FolderItem & { depth: number })[] = [];
  const walk = (parentId: number | null, depth: number) => {
    const list = (byParent.get(parentId) ?? []).sort((a, b) => byName(a.name, b.name));
    for (const f of list) {
      if (depth > 50) return;
      out.push({ ...f, depth });
      walk(f.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

/** "사진 / 여행" 같은 경로 문구. 폴더가 없으면 빈 문자열 */
export function folderPathLabel(folders: FolderItem[], id: number | null): string {
  return folderTrail(folders, id)
    .map((f) => f.name)
    .join(" / ");
}
