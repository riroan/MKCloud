import { headers } from "next/headers";
import { AppHeader } from "@/components/app-header";
import { Chat } from "@/components/chat/chat";
import { requireUserIdOrLogin } from "@/lib/auth-server";
import { prisma } from "@/lib/db";
import { FILE_SELECT, getUsage, listFolders, listStamp, toFileItem } from "@/lib/files";

const PAGE = 100;
const KINDS = ["image", "video", "audio", "doc", "archive", "code", "other", "note"];

type SearchParams = Promise<{ q?: string; kind?: string; n?: string }>;

// 홈 — 나에게 보내는 채팅방. 최근 PAGE 개를 오래된 순(아래가 최신)으로.
export default async function HomePage({ searchParams }: { searchParams: SearchParams }) {
  const userId = await requireUserIdOrLogin();
  const params = await searchParams;
  const q = params.q?.trim().slice(0, 100) || "";
  const kind = KINDS.includes(params.kind ?? "") ? params.kind! : "";
  const limit = Math.min(Math.max(Number.parseInt(params.n ?? "", 10) || PAGE, PAGE), 2000);

  const where = {
    userId,
    deletedAt: null,
    ...(kind ? { kind } : {}),
    ...(q ? { OR: [{ name: { contains: q } }, { text: { contains: q } }] } : {}),
  };
  const [rows, usage, stamp, folders] = await Promise.all([
    prisma.file.findMany({ where, select: FILE_SELECT, orderBy: { id: "desc" }, take: limit + 1 }),
    getUsage(userId),
    listStamp(userId),
    listFolders(userId),
  ]);
  const hasMore = rows.length > limit;
  const items = rows.slice(0, limit).reverse().map(toFileItem);

  // 보낸 기기와 지금 보는 기기가 같은 종류면 오른쪽 말풍선
  const ua = (await headers()).get("user-agent") ?? "";
  const device = /Mobi|Android|iPhone|iPad|iPod/i.test(ua) ? "mobile" : "desktop";

  return (
    <>
      <AppHeader view="chat" />
      <Chat
        items={items}
        folders={folders}
        usage={usage}
        stamp={stamp}
        device={device}
        query={q}
        kind={kind}
        moreHref={hasMore ? `/?${new URLSearchParams({ ...(q && { q }), ...(kind && { kind }), n: String(limit + PAGE) })}` : null}
      />
    </>
  );
}
