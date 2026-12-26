/** 검색어를 단어로 — 맥에서 복사한 이름은 자모가 풀려 있어(NFD) 합친다 */
export const searchTerms = (q: string | undefined): string[] =>
  [...new Set((q ?? "").normalize("NFC").split(/\s+/).filter(Boolean))].slice(0, 10);

// LIKE 에서 _ 와 % 는 아무 글자, \ 는 특수 문자다. Prisma 는 이걸 그대로 보낸다
const literal = (term: string) => term.replace(/[\\%_]/g, "\\$&");

/** 이름이나 메모 내용에 모든 단어가 들어 있는 것 ("회의 12월" → "12월 최종 회의록.docx" 도) */
export const searchWhere = (q: string | undefined) => ({
  AND: searchTerms(q).map((term) => ({ OR: [{ name: { contains: literal(term) } }, { text: { contains: literal(term) } }] })),
});

/** 글을 맞는 부분과 아닌 부분으로 번갈아 나눈다 — 홀수 번째가 맞는 부분 */
export function splitMatches(text: string, q: string | undefined): string[] {
  const terms = searchTerms(q).sort((a, b) => b.length - a.length);
  if (terms.length === 0) return [text];
  return text.split(new RegExp(`(${terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi"));
}

/**
 * 긴 글에서 맞는 곳이 앞의 visible 자보다 뒤에 있으면 그 언저리부터 — 접힌 글에서 왜 찾아졌는지 보이게.
 * 앞부분에서 다 보이면 null. lead: 맞는 곳 앞으로 몇 자까지.
 */
export function excerpt(text: string, q: string | undefined, visible: number, lead = 16): string | null {
  const lower = text.toLowerCase();
  const hidden = searchTerms(q)
    .map((t) => lower.indexOf(t.toLowerCase()))
    .filter((i) => i >= visible);
  if (hidden.length === 0) return null;
  const at = Math.min(...hidden);
  // 그 줄의 처음부터, 멀면 낱말의 처음부터
  const from = Math.max(0, at - lead);
  const before = text.slice(from, at);
  const start = before.includes("\n") ? before.lastIndexOf("\n") : before.search(/\s/);
  return `… ${text.slice(from + start + 1).trimStart()}`;
}
