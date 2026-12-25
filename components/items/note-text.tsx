import { splitLinks } from "@/lib/format";
import { cn } from "@/lib/utils";

/** 창 안에서 메모 전체 읽기 — 링크는 누를 수 있게 */
export function NoteText({ text, className }: { text: string; className?: string }) {
  return (
    <p
      tabIndex={0} // 길면 키보드로도 넘겨 읽게
      className={cn("mt-3 overflow-y-auto whitespace-pre-wrap rounded-md bg-elevated px-3 py-2.5 text-body-s leading-relaxed [overflow-wrap:anywhere]", className)}
    >
      {splitLinks(text).map((part, i) =>
        part.type === "link" ? (
          <a key={i} href={part.value} target="_blank" rel="noopener noreferrer" className="text-accent underline underline-offset-2">
            {part.value}
          </a>
        ) : (
          part.value
        ),
      )}
    </p>
  );
}
