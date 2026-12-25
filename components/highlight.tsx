import { splitMatches } from "@/lib/search";

// 글에서 검색어의 단어들과 맞는 부분을 칠한다 (대소문자 무시)
export function Highlight({ text, query }: { text: string; query?: string }) {
  if (!query) return text;
  return splitMatches(text, query).map((part, i) =>
    i % 2 ? (
      <mark key={i} className="rounded-sm bg-accent/25 text-inherit">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}
