import type { FolderItem } from "@/lib/folders";
import { cleanName } from "@/lib/names";
import { api } from "./api";
import type { DroppedFile } from "./live";

const TOGETHER = 6;
// 이만큼 만들려면 한참 걸린다 — 아무 일도 없는 것처럼 보이지 않게 알린다
const MANY = 20;

/**
 * 끌어 넣은 파일들이 담길 폴더를 정한다. 폴더째 끌어 넣었으면 같은 구조의 폴더를
 * base 아래에 만들고 (이미 같은 이름의 폴더가 있으면 그걸 쓴다) 파일마다 폴더 id 를 붙여 돌려준다.
 */
export async function placeDropped(dropped: DroppedFile[], base: number | null, onMany: (count: number) => void): Promise<Placed[]> {
  if (dropped.every(({ dir }) => dir.length === 0)) return dropped.map(({ file }) => ({ file, folderId: base }));
  const mine = turn.then(() => place(dropped, base, onMany));
  turn = mine.catch(() => {});
  return mine;
}

type Placed = { file: File; folderId: number | null };
// 차례로 — 같은 폴더를 잇달아 두 번 끌어 넣으면 (안 된 줄 알고) 폴더가 두 벌 생긴다
let turn: Promise<unknown> = Promise.resolve();

async function place(dropped: DroppedFile[], base: number | null, onMany: (count: number) => void): Promise<Placed[]> {
  // 화면의 목록은 한발 늦다 (방금 만든 것, 만들다 끊긴 것) — 지금 있는 폴더를 물어본다
  const { folders: existing } = await api<{ folders: FolderItem[] }>("/api/folders", "GET");
  const known = new Map<string, number>();
  const key = (parentId: number | null, name: string) => `${parentId ?? "root"}/${name}`;
  for (const f of existing) known.set(key(f.parentId, f.name), f.id);

  // 맥은 한글 이름을 자모로 풀어 준다 — 서버가 저장하는 모양으로 맞춰야 이미 있는 폴더를 알아본다
  const paths = dropped.map(({ dir }) => dir.map((raw) => cleanName(raw) ?? raw));
  // 얕은 폴더부터, 같은 깊이끼리는 나란히 — 하나씩 만들면 폴더 수십 개에 몇 초가 걸린다
  const placed = new Map<string, number | null>([["", base]]);
  const levels: Map<string, { parent: string; name: string }>[] = [];
  for (const path of paths) path.forEach((name, depth) => (levels[depth] ??= new Map()).set(path.slice(0, depth + 1).join("/"), { parent: path.slice(0, depth).join("/"), name }));
  let told = false;
  for (const level of levels) {
    const missing: [string, number | null, string][] = [];
    for (const [path, { parent, name }] of level) {
      const parentId = placed.get(parent)!;
      const id = known.get(key(parentId, name));
      if (id === undefined) missing.push([path, parentId, name]);
      else placed.set(path, id);
    }
    if (!told && missing.length >= MANY) {
      told = true;
      onMany(missing.length);
    }
    for (let i = 0; i < missing.length; i += TOGETHER) {
      await Promise.all(
        missing.slice(i, i + TOGETHER).map(async ([path, parentId, name]) => {
          const { folder } = await api<{ folder: FolderItem }>("/api/folders", "POST", { name, parentId });
          placed.set(path, folder.id);
        }),
      );
    }
  }
  return dropped.map(({ file }, i) => ({ file, folderId: placed.get(paths[i].join("/")) ?? null }));
}
