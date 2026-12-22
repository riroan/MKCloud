import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// globals.css 의 글자 크기 이름을 tailwind-merge 에 알려준다 — 모르면 text-caption 을 색으로 보고,
// 같은 요소에 text-accent 같은 색이 있을 때 글자 크기를 지워 버린다.
const twMerge = extendTailwindMerge({
  extend: { theme: { text: ["micro", "caption", "body-s", "body", "title", "heading", "display"] } },
});

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
