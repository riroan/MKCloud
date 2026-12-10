// HTTP Range 헤더 해석 (단일 범위만). 영상 탐색·이어받기에 필요.

export type ByteRange = { start: number; end: number };

/**
 * @returns 범위 | null(헤더 없음·무시해도 되는 형식 → 전체 응답) | "unsatisfiable"(416)
 */
export function parseRange(header: string | null, size: number): ByteRange | null | "unsatisfiable" {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m) return null; // 여러 범위 등은 지원 안 함 → 전체
  const [, a, b] = m;
  if (a === "" && b === "") return null;
  if (size === 0) return "unsatisfiable";
  if (a === "") {
    // 끝에서 N 바이트
    const n = Number(b);
    if (n === 0) return "unsatisfiable";
    return { start: Math.max(0, size - n), end: size - 1 };
  }
  const start = Number(a);
  const end = b === "" ? size - 1 : Math.min(Number(b), size - 1);
  if (start >= size || start > end) return "unsatisfiable";
  return { start, end };
}
