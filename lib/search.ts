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
