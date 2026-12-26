// 표시용 포맷터 (서버·클라이언트 공용, 순수 함수).

const UNITS = ["B", "KB", "MB", "GB", "TB"];

/** 1536 → "1.5 KB". 1024 진법. B 는 소수 없이, 그 위는 100 미만이면 소수 1자리. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit++;
  }
  const text = unit === 0 || value >= 100 ? String(Math.round(value)) : value.toFixed(1).replace(/\.0$/, "");
  return `${text} ${UNITS[unit]}`;
}

/** 남은 시간(초) → "5초" · "2분" · "1시간 3분" (올림) */
export function formatEta(seconds: number): string {
  const s = Math.ceil(seconds);
  if (s < 60) return `${s}초`;
  const m = Math.ceil(s / 60);
  if (m < 60) return `${m}분`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h}시간 ${m % 60}분` : `${h}시간`;
}

const SEOUL = "Asia/Seoul";
const SEOUL_OFFSET_MIN = 540;

/** 서버의 시간대로 읽었을 때 한국 시각이 나오는 값 — 시간대 없이 시각만 적는 곳(zip)에 */
export const asSeoulClock = (d: Date) => new Date(+d + (SEOUL_OFFSET_MIN + d.getTimezoneOffset()) * 60_000);
// toLocaleString 은 부를 때마다 포맷터를 새로 만들어 수십 배 느리다 — 목록에서 수백 번 부르므로 하나씩만 만들어 쓴다
const lazy = (locale: string, options: Intl.DateTimeFormatOptions) => {
  let f: Intl.DateTimeFormat | undefined;
  return (d: Date) => (f ??= new Intl.DateTimeFormat(locale, { timeZone: SEOUL, ...options })).format(d);
};
const ymd = lazy("sv-SE", { year: "numeric", month: "2-digit", day: "2-digit" });
const hm = lazy("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false });
const monthDay = lazy("ko-KR", { month: "long", day: "numeric" });
const shortYmd = lazy("ko-KR", { year: "numeric", month: "numeric", day: "numeric" });
const monthDayWeekday = lazy("ko-KR", { month: "long", day: "numeric", weekday: "long" });
const full = lazy("ko-KR", { dateStyle: "long", timeStyle: "short" });
const longYmd = lazy("ko-KR", { year: "numeric", month: "long", day: "numeric" });

/** "오늘 14:05" · "어제" · "3월 2일" · "2023. 3. 2." (Asia/Seoul 기준) */
export function formatDate(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const key = ymd(d);
  const today = ymd(now);
  if (key === today) return `오늘 ${hm(d)}`;
  if (key === ymd(new Date(now.getTime() - 86_400_000))) return "어제";
  return key.slice(0, 4) === today.slice(0, 4) ? monthDay(d) : shortYmd(d);
}

/** "2026년 12월 27일 오전 6:43" — 언제까지인지처럼 시각까지 알아야 할 때 */
export const fullDate = (iso: string) => full(new Date(iso));

// 받침으로 끝나는지. 한글이 아니면 읽는 소리로 — 숫자(영일삼육칠팔)와 L·M·N·R
const closed = (word: string) => {
  const last = word.normalize("NFC").at(-1) ?? "";
  const code = last.charCodeAt(0) - 0xac00;
  return code >= 0 && code < 11172 ? code % 28 !== 0 : /[013678lmnr]/i.test(last);
};

/** 따옴표로 묶은 이름에 맞는 조사를 붙인다: quoted("사진", "을", "를") → "사진"을 */
export const quoted = (word: string, withFinal: string, without: string) => `"${word}"${closed(word) ? withFinal : without}`;

/** 날짜 구분선용 키 ("2026-12-10", Asia/Seoul 기준) */
export function dayKey(iso: string): string {
  return ymd(new Date(iso));
}

/** 시간순 목록을 날짜(서울)별 묶음으로 — 순서는 그대로 */
export function groupByDay<T extends { createdAt: string }>(items: T[]): { key: string; items: T[] }[] {
  const days: { key: string; items: T[] }[] = [];
  for (const item of items) {
    const key = dayKey(item.createdAt);
    const last = days[days.length - 1];
    if (last?.key === key) last.items.push(item);
    else days.push({ key, items: [item] });
  }
  return days;
}

/** 날짜 구분선 문구: "오늘" · "어제" · "12월 3일 목요일" · "2023년 3월 2일" */
export function dayLabel(iso: string, now = new Date()): string {
  const key = dayKey(iso);
  const today = dayKey(now.toISOString());
  if (key === today) return "오늘";
  if (key === dayKey(new Date(now.getTime() - 86_400_000).toISOString())) return "어제";
  return key.slice(0, 4) === today.slice(0, 4) ? monthDayWeekday(new Date(iso)) : longYmd(new Date(iso));
}

/** "14:05" */
export function timeLabel(iso: string): string {
  return hm(new Date(iso));
}

/** 글 전체가 주소 하나뿐이면 보기 좋게 나눈 것 (아니면 null). 한글 주소는 풀어서 보여준다. */
export function soleLink(text: string): { href: string; host: string; path: string } | null {
  const value = text.trim();
  if (!/^https?:\/\/\S+$/i.test(value)) return null;
  try {
    const url = new URL(value);
    let path = (url.pathname === "/" ? "" : url.pathname) + url.search;
    try {
      path = decodeURIComponent(path);
    } catch {
      // 풀 수 없는 글자가 섞여 있으면 그대로
    }
    return { href: url.href, host: url.hostname.replace(/^www\./, ""), path };
  } catch {
    return null;
  }
}

/** 목록에 보일 제목 — 주소만 있는 메모는 사이트와 경로로 (저장된 이름은 빗금이 빠져 읽기 어렵다) */
export function itemTitle(item: { name: string; text: string | null }): string {
  const link = item.text === null ? null : soleLink(item.text);
  return link ? `${link.host}${link.path}` : item.name;
}

export type TextPart = { type: "text" | "link"; value: string };

/** 글 속 http(s) 주소를 링크 조각으로 나눔. 문장 끝 구두점은 링크에서 뺀다. */
export function splitLinks(text: string): TextPart[] {
  const parts: TextPart[] = [];
  const re = /https?:\/\/[^\s<>"']+/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    let url = m[0];
    const trailing = /[.,!?;:)\]}]+$/.exec(url);
    if (trailing) url = url.slice(0, -trailing[0].length);
    if (!url) continue;
    const start = m.index;
    if (start > last) parts.push({ type: "text", value: text.slice(last, start) });
    parts.push({ type: "link", value: url });
    last = start + url.length;
  }
  if (last < text.length) parts.push({ type: "text", value: text.slice(last) });
  return parts;
}

/** 재생 시간 — 75 → "1:15", 3675 → "1:01:15" */
export function clock(seconds: number): string {
  const two = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return h > 0 ? `${h}:${two(m)}:${two(seconds % 60)}` : `${m}:${two(seconds % 60)}`;
}
