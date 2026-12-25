import { headers } from "next/headers";
import { AppHeader } from "@/components/app-header";
import { Chat } from "@/components/chat/chat";
import { requireUserIdOrLogin } from "@/lib/auth-server";
import { prisma } from "@/lib/db";
import { FILE_SELECT, getUsage, listFolders, listStamp, readStart, toFileItem } from "@/lib/files";
import { searchWhere } from "@/lib/search";

const PAGE = 100;
// starred: 종류는 아니지만 같은 자리에서 고른다
const KINDS = ["starred", "image", "video", "audio", "doc", "archive", "code", "other", "note"];

// "채팅에서 보기"(?at=) 로 열면 그 항목 앞뒤로 이만큼씩
const AROUND = 60;

type SearchParams = Promise<{ q?: string; kind?: string; n?: string; at?: string; a?: string; b?: string }>;

// 한 화면에 담는 만큼. 채팅은 다 차면 거기서부터 "채팅에서 보기" 로 이어 본다. 검색·필터는 그럴 수 없으니 넉넉히
const MOST = 2000;
const MOST_FILTERED = 20_000;
const count = (value: string | undefined, min: number, max = MOST) => Math.min(Math.max(Number.parseInt(value ?? "", 10) || min, min), max);

// 홈 — 나에게 보내는 채팅방. 최근 PAGE 개를 오래된 순(아래가 최신)으로.
// 도중에 끊겨 끝의 스크립트가 오지 않아도 받은 데까지는 보이게
const OPENING =
  'document.documentElement.dataset.opening="";addEventListener("DOMContentLoaded",()=>delete document.documentElement.dataset.opening)';

export default async function HomePage({ searchParams }: { searchParams: SearchParams }) {
  const userId = await requireUserIdOrLogin();
  const params = await searchParams;
  const q = params.q?.trim().slice(0, 100) || "";
  const kind = KINDS.includes(params.kind ?? "") ? params.kind! : "";
  // 그 항목의 앞뒤 대화 보기 — 거르지 않은 채팅에서만 뜻이 있다. a: 그 앞으로 몇 개, b: 그 뒤로 몇 개
  const at = !q && !kind && /^\d{1,15}$/.test(params.at ?? "") ? Number(params.at) : 0;
  const most = q || kind ? MOST_FILTERED : MOST;
  const limit = at ? count(params.a, AROUND) : count(params.n, PAGE, most);
  const after = count(params.b, AROUND);

  const where = {
    userId,
    deletedAt: null,
    ...(kind === "starred" ? { starred: true } : kind ? { kind } : {}),
    ...searchWhere(q),
  };
  const asOf = readStart();
  const [rows, newer, usage, stamp, folders, kinds, starred] = await Promise.all([
    prisma.file.findMany({
      where: { ...where, ...(at && { id: { lte: at } }) },
      select: FILE_SELECT,
      orderBy: { id: "desc" },
      take: limit + 1,
    }),
    at ? prisma.file.findMany({ where: { ...where, id: { gt: at } }, select: FILE_SELECT, orderBy: { id: "asc" }, take: after + 1 }) : [],
    getUsage(userId),
    listStamp(userId),
    listFolders(userId),
    prisma.file.groupBy({ by: ["kind"], where: { userId, deletedAt: null } }),
    prisma.file.findFirst({ where: { userId, deletedAt: null, starred: true }, select: { id: true } }),
  ]);
  const hasMore = rows.length > limit;
  const items = [...rows.slice(0, limit).reverse(), ...newer.slice(0, after)].map(toFileItem);
  const atHref = (a: number, b: number) => `/?${new URLSearchParams({ at: String(at), a: String(a), b: String(b) })}`;

  // 보낸 기기와 지금 보는 기기가 같은 종류면 오른쪽 말풍선
  const h = await headers();
  const ua = h.get("user-agent") ?? "";
  // 주소로 처음 연 것인지 (앱 안에서 옮겨 온 게 아니라)
  const firstLoad = h.get("sec-fetch-dest") === "document";
  const device = /Mobi|Android|iPhone|iPad|iPod/i.test(ua) ? "mobile" : "desktop";

  return (
    <>
      {/* 느린 연결에서는 옛 항목부터 조금씩 도착한다 — 다 와서 자리를 잡을 때까지 대화는 감춘다 (globals.css [data-opening]) */}
      {firstLoad && <script dangerouslySetInnerHTML={{ __html: OPENING }} />}
      <AppHeader view="chat" />
      <Chat
        items={items}
        folders={folders}
        kinds={[...(starred ? ["starred"] : []), ...kinds.map((k) => k.kind)]}
        usage={usage}
        stamp={stamp}
        asOf={asOf}
        device={device}
        query={q}
        kind={kind}
        at={at}
        hasNewer={newer.length > after}
        newerHref={newer.length > after && after < MOST ? atHref(limit, after + PAGE) : null}
        olderAt={hasMore && limit >= most && !q && !kind ? rows[limit - 1].id : null}
        moreHref={!hasMore || limit >= most ? null : at ? atHref(limit + PAGE, after) : `/?${new URLSearchParams({ ...(q && { q }), ...(kind && { kind }), n: String(limit + PAGE) })}`}
      />
      {/* 화면 코드(JS)가 준비되기 전에도 맨 아래(최신)부터 보이게 — 없으면 옛 항목이 잠깐 보였다가 튄다 */}
      {firstLoad && (
        <script
          dangerouslySetInnerHTML={{
            __html: "delete document.documentElement.dataset.opening;" + (at
              ? `[...document.querySelectorAll("main [data-keep]")].findLast(e=>e.dataset.keep<=${at})?.scrollIntoView({block:"center"})`
              : "scrollTo(0,document.documentElement.scrollHeight)"),
          }}
        />
      )}
    </>
  );
}
