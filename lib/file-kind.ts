// 파일 종류 분류 (아이콘·색) 와 브라우저에서 바로 열어도 안전한 형식 판별.

export type FileKind = "image" | "video" | "audio" | "doc" | "archive" | "code" | "other" | "note";

const EXT: Record<string, FileKind> = {};
const add = (kind: FileKind, exts: string) => exts.split(" ").forEach((e) => (EXT[e] = kind));
add("image", "png jpg jpeg gif webp avif bmp svg heic heif ico tiff");
add("video", "mp4 webm mov mkv avi m4v");
add("audio", "mp3 wav flac ogg m4a aac opus");
add("doc", "pdf doc docx xls xlsx ppt pptx hwp hwpx txt md rtf csv odt key pages numbers");
add("archive", "zip tar gz tgz bz2 xz 7z rar deb dmg iso jar apk");
add("code", "js ts tsx jsx json html css scss py java kt c cc cpp h hpp go rs rb php sh sql yml yaml toml xml ipynb");

export function extOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i > 0 ? name.slice(i + 1).toLowerCase() : "";
}

export function fileKind(name: string): FileKind {
  return EXT[extOf(name)] ?? "other";
}

// 같은 출처에서 inline 으로 열어도 스크립트가 실행되지 않는 형식만. (HTML·SVG 는 저장형 XSS 가
// 되므로 제외 — 항상 다운로드.) 확장자 → 응답에 쓸 Content-Type. 업로드 때 받은 mime 은 믿지 않는다.
const INLINE: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
  flac: "audio/flac",
  pdf: "application/pdf",
  txt: "text/plain; charset=utf-8",
  md: "text/plain; charset=utf-8",
  csv: "text/plain; charset=utf-8",
  json: "text/plain; charset=utf-8",
};

export function inlineType(name: string): string | null {
  return INLINE[extOf(name)] ?? null;
}

/** 브라우저(Safari 제외)가 직접 못 여는 아이폰 원본 사진 형식 */
export function isHeic(name: string): boolean {
  const ext = extOf(name);
  return ext === "heic" || ext === "heif";
}

export type PreviewKind = "image" | "video" | "audio" | "tab";

/** 미리보기 방식: 이미지·영상·음악은 앱 안에서, PDF·텍스트는 새 탭, 나머지는 null(다운로드만) */
export function previewKind(name: string): PreviewKind | null {
  // 아이폰 원본 사진 — 서버가 풀어준 이미지(/thumb?size=lg)로 본다
  if (isHeic(name)) return "image";
  const type = inlineType(name);
  if (!type) return null;
  if (type.startsWith("image/")) return "image";
  if (type.startsWith("video/")) return "video";
  if (type.startsWith("audio/")) return "audio";
  return "tab";
}
