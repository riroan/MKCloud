// 여러 항목·폴더를 zip 하나로 내려주기. 압축하지 않고 묶기만 하며 (사진·영상은 압축해도 안 줄어듦),
// 한 번에 한 파일씩 디스크에서 읽어 흘려보내 메모리를 쓰지 않는다. 서버 전용.
import { downloadZip } from "client-zip";
import { contentDisposition, numberedName } from "@/lib/names";
import { readStored, storedSize } from "@/lib/storage";

export type ZipEntry = {
  userId: number;
  storeName: string;
  name: string;
  text: string | null;
  createdAt: Date;
  /** zip 안에서의 폴더 경로 (없으면 최상위) */
  dir: string[];
};

/** zip 안에서 같은 폴더에 같은 이름이 겹치지 않게 번호를 붙인 경로 목록 */
export function zipPaths(entries: { name: string; text: string | null; dir: string[] }[]): string[] {
  const taken = new Map<string, Set<string>>();
  return entries.map((e) => {
    const dir = e.dir.map((d) => d.replace(/[\\/]/g, "_")).join("/");
    const used = taken.get(dir) ?? new Set<string>();
    taken.set(dir, used);
    const base = (e.text !== null && !e.name.endsWith(".txt") ? `${e.name}.txt` : e.name).replace(/[\\/]/g, "_");
    const name = numberedName(base, used);
    used.add(name);
    return dir ? `${dir}/${name}` : name;
  });
}

export function zipResponse(entries: ZipEntry[], zipName: string): Response {
  const names = zipPaths(entries);
  async function* inputs() {
    for (const [i, e] of entries.entries()) {
      if (e.text !== null) {
        yield { name: names[i], lastModified: e.createdAt, input: e.text };
        continue;
      }
      const size = await storedSize(e.userId, e.storeName);
      if (size === null) continue; // 본문이 사라진 항목은 건너뜀
      yield { name: names[i], lastModified: e.createdAt, size, input: readStored(e.userId, e.storeName) };
    }
  }
  const zip = downloadZip(inputs());
  return new Response(zip.body, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": contentDisposition("attachment", zipName),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
