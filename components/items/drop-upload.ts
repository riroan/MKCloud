import type { FolderItem } from "@/lib/folders";
import { cleanName } from "@/lib/names";
import { api } from "./api";
import type { DroppedFile } from "./live";

/**
 * 끌어 넣은 파일들이 담길 폴더를 정한다. 폴더째 끌어 넣었으면 같은 구조의 폴더를
 * base 아래에 만들고 (이미 같은 이름의 폴더가 있으면 그걸 쓴다) 파일마다 폴더 id 를 붙여 돌려준다.
 */
export async function placeDropped(
  dropped: DroppedFile[],
  base: number | null,
  existing: FolderItem[],
): Promise<{ file: File; folderId: number | null }[]> {
  const known = new Map<string, number>();
  const key = (parentId: number | null, name: string) => `${parentId ?? "root"}/${name}`;
  for (const f of existing) known.set(key(f.parentId, f.name), f.id);

  const out: { file: File; folderId: number | null }[] = [];
  for (const { file, dir } of dropped) {
    let parent = base;
    for (const raw of dir) {
      // 맥은 한글 이름을 자모로 풀어 준다 — 서버가 저장하는 모양으로 맞춰야 이미 있는 폴더를 알아본다
      const name = cleanName(raw) ?? raw;
      let id = known.get(key(parent, name));
      if (id === undefined) {
        const { folder } = await api<{ folder: FolderItem }>("/api/folders", "POST", { name, parentId: parent });
        id = folder.id;
        known.set(key(parent, name), id);
      }
      parent = id;
    }
    out.push({ file, folderId: parent });
  }
  return out;
}
