// 여러 항목·폴더를 zip 하나로 내려주기. 압축하지 않고 묶기만 하며 (사진·영상은 압축해도 안 줄어듦),
// 한 번에 한 파일씩 디스크에서 읽어 흘려보내 메모리를 쓰지 않는다. 서버 전용.
import { downloadZip, predictLength } from "client-zip";
import { BODY_LENGTH } from "@/lib/body-length";
import { asSeoulClock } from "@/lib/format";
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

export async function zipResponse(entries: ZipEntry[], zipName: string, signal?: AbortSignal): Promise<Response> {
  const names = zipPaths(entries);
  const encoder = new TextEncoder();
  // 크기를 먼저 다 알아 둔다 — 전체 크기를 알려야 브라우저가 얼마나 남았는지 보여준다
  const found: { name: string; lastModified: Date; size: number; text: Uint8Array<ArrayBuffer> | null; entry: ZipEntry }[] = [];
  for (const [i, e] of entries.entries()) {
    const text = e.text !== null ? encoder.encode(e.text) : null;
    const size = text ? text.length : await storedSize(e.userId, e.storeName);
    if (size === null) continue; // 본문이 사라진 항목은 건너뜀
    found.push({ name: names[i], lastModified: asSeoulClock(e.createdAt), size, text, entry: e });
  }
  // signal: 받다가 취소하면 client-zip 은 읽던 파일을 닫지 않는다 — 열린 채 남으면 지워도 자리가 비지 않는다
  async function* inputs() {
    for (const { text, entry, ...meta } of found) yield { ...meta, input: text ?? readStored(entry.userId, entry.storeName, undefined, signal) };
  }
  const zip = downloadZip(inputs());
  return new Response(zip.body, {
    headers: {
      "Content-Type": "application/zip",
      [BODY_LENGTH]: String(predictLength(found.map(({ name, size }) => ({ name, size })))),
      "Content-Disposition": contentDisposition("attachment", zipName),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
