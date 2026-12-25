// 사용자가 준 파일·폴더 이름 정리. 디스크 경로에는 쓰지 않지만(랜덤 storeName 사용)
// 표시·다운로드 헤더에 들어가므로 경로 구분자·제어문자를 없앤다.

const MAX = 255;

/** 앞에서 max 자까지. 이모지 한가운데서 잘리면 반쪽(�)은 버린다 */
export const cut = (s: string, max: number) => s.slice(0, max).replace(/[\ud800-\udbff]$/, "");

export function cleanName(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const name = raw
    .normalize("NFC")
    // 경로가 붙어 오면 마지막 조각만 (예: C:\Users\me\a.txt, dir/a.txt)
    .split(/[\\/]/)
    .pop()!
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim();
  if (!name || name === "." || name === "..") return null;
  if (name.length <= MAX) return name;
  // 너무 길면 확장자는 살리고 앞부분을 자른다
  const dot = name.lastIndexOf(".");
  const ext = dot > 0 && name.length - dot <= 16 ? name.slice(dot) : "";
  return cut(name, MAX - ext.length) + ext;
}

/** Content-Disposition 값. 한글 등은 RFC 5987 filename* 로, 옛 클라이언트용 ASCII 대체 이름도 같이. */
export function contentDisposition(type: "attachment" | "inline", name: string): string {
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  const encoded = encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

/** taken 에 없는 이름. 겹치면 확장자 앞에 " (1)", " (2)" … 를 붙인다. */
export function numberedName(name: string, taken: Set<string>): string {
  if (!taken.has(name)) return name;
  const dot = name.lastIndexOf(".");
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  for (let n = 1; n < 10_000; n++) {
    const candidate = `${cut(base, 245 - ext.length)} (${n})${ext}`;
    if (!taken.has(candidate)) return candidate;
  }
  return name;
}

// 글자가 하나는 있어야 확장자로 본다 — "보고서 v1.2" 의 .2 나 "회의 2026.12" 의 .12 는 아니다
const EXTENSION = /[^.]((?:\.tar)?\.(?=[a-z0-9]*[a-z])[a-z0-9]{1,8})$/i;

/** 이름을 새로 쓰면서 빠뜨린 확장자. 스스로 확장자를 썼거나 원래 없었으면 "" */
export function missingExtension(oldName: string, newName: string): string {
  const old = EXTENSION.exec(oldName)?.[1];
  return old && newName && !EXTENSION.test(newName) ? old : "";
}

/** 이름에 확장자를 붙인다. 점만 쓴 것처럼 이름이 비면 "". 길면 앞부분을 자른다 */
export function withExtension(name: string, extension: string): string {
  const base = extension ? name.replace(/\.+$/, "") : name;
  return /^\.*$/.test(base) ? "" : cut(base, MAX - extension.length) + extension;
}
