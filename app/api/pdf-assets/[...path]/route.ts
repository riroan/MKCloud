import { readFile } from "node:fs/promises";
import path from "node:path";
import { notFound, withUser } from "@/lib/api";

const TYPES: Record<string, string> = { wasm: "application/wasm", js: "text/javascript; charset=utf-8" };

// GET /api/pdf-assets/<버전>/<cmaps|standard_fonts|wasm|iccs>/<파일>
// PDF 를 그릴 때 가끔 필요한 것들 (글꼴이 안 든 한글 문서의 글자표 등) — pdfjs-dist 에 든 파일을 그대로 준다.
export const GET = withUser(async (req) => {
  const m = /^\/api\/pdf-assets\/[\d.]+\/(cmaps|standard_fonts|wasm|iccs)\/([\w-]+\.(\w+))$/.exec(new URL(req.url).pathname);
  if (!m) throw notFound();
  const body = await readFile(path.join(process.cwd(), "node_modules/pdfjs-dist", m[1], m[2])).catch(() => null);
  if (!body) throw notFound();
  return new Response(new Uint8Array(body), {
    // 주소에 버전이 들어 있어 바뀌지 않는다
    headers: { "Content-Type": TYPES[m[3]] ?? "application/octet-stream", "Cache-Control": "private, max-age=31536000, immutable" },
  });
});
