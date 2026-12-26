// 파일 종류 분류 (아이콘·색) 와 브라우저에서 바로 열어도 안전한 형식 판별.

export type FileKind = "image" | "video" | "audio" | "doc" | "archive" | "code" | "other" | "note";

export const KIND_LABELS: Record<string, string> = {
  note: "메모",
  image: "사진",
  video: "영상",
  audio: "음악",
  doc: "문서",
  archive: "압축",
  code: "코드",
  other: "기타",
};

const EXT: Record<string, FileKind> = {};
const add = (kind: FileKind, exts: string) => exts.split(" ").forEach((e) => (EXT[e] = kind));
add("image", "png jpg jpeg gif webp avif bmp svg heic heif ico tif tiff");
add("video", "mp4 webm mov mkv avi m4v");
add("audio", "mp3 wav flac ogg m4a aac opus");
add("doc", "pdf doc docx xls xlsx ppt pptx hwp hwpx txt md rtf csv odt key pages numbers log");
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
  bmp: "image/bmp",
  ico: "image/x-icon",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  m4v: "video/mp4",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
  flac: "audio/flac",
  aac: "audio/aac",
  opus: "audio/ogg",
  pdf: "application/pdf",
  txt: "text/plain; charset=utf-8",
  md: "text/plain; charset=utf-8",
  csv: "text/plain; charset=utf-8",
  log: "text/plain; charset=utf-8",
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

/** 움직이는 그림일 수 있어 줄인 이미지로 바꾸면 안 되는 형식 */
export const isGif = (name: string) => extOf(name) === "gif";

export type PreviewKind = "image" | "video" | "audio" | "text" | "pdf";

/** 미리보기 방식. 나머지는 null(다운로드만).
 *  글·코드는 앱이 내용을 받아 글자로만 그리므로 HTML·SVG 도 실행되지 않는다. */
export function previewKind(name: string): PreviewKind | null {
  // 아이폰 원본·TIFF·SVG — 서버가 그린 그림(/thumb?size=lg)으로 본다
  if (fileKind(name) === "image") return "image";
  const type = inlineType(name);
  if (type?.startsWith("image/")) return "image";
  if (type?.startsWith("video/")) return "video";
  if (type?.startsWith("audio/")) return "audio";
  if (type?.startsWith("text/") || fileKind(name) === "code") return "text";
  return type ? "pdf" : null;
}

/** 앱 안의 미리보기 창에서 볼 수 있는지 */
export function opensInApp(name: string): boolean {
  return previewKind(name) !== null;
}
