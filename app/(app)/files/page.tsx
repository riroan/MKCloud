import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { Browser } from "@/components/files/browser";
import { requireUserIdOrLogin } from "@/lib/auth-server";
import { prisma } from "@/lib/db";
import { FILE_SELECT, listFolders, listStamp, toFileItem } from "@/lib/files";
import { byName } from "@/lib/folders";
import type { Prisma } from "@/lib/generated/prisma/client";
import { searchWhere } from "@/lib/search";

export const metadata = { title: "파일 · MKCloud" };

const SORTS = {
  date: { id: "desc" },
  old: { id: "asc" },
  // 같은 값끼리도 차례를 정해 둔다 — 더 불러올 때 자리가 바뀌지 않게
  name: [{ name: "asc" }, { id: "desc" }],
  size: [{ size: "desc" }, { id: "desc" }],
} satisfies Record<string, Prisma.FileOrderByWithRelationInput | Prisma.FileOrderByWithRelationInput[]>;
const PAGE = 1000;
// 이름만 이만큼까지 다 읽어 직접 줄 세운다 — DB 는 "10" 을 "2" 앞에 둔다
const SORT_NAMES = 20_000;
type Sort = keyof typeof SORTS;

type SearchParams = Promise<{ folder?: string; q?: string; sort?: string; starred?: string; shared?: string; all?: string; n?: string }>;

async function sortedByName(where: Prisma.FileWhereInput, take: number) {
  const names = await prisma.file.findMany({ where, select: { id: true, name: true }, take: SORT_NAMES + 1 });
  if (names.length > SORT_NAMES) return prisma.file.findMany({ where, select: FILE_SELECT, orderBy: SORTS.name, take });
  const ids = names
    .sort((a, b) => byName(a.name, b.name) || b.id - a.id)
    .slice(0, take)
    .map((f) => f.id);
  const rows = new Map((await prisma.file.findMany({ where: { ...where, id: { in: ids } }, select: FILE_SELECT })).map((f) => [f.id, f]));
  return ids.flatMap((id) => rows.get(id) ?? []);
}

// 폴더 보기 — 폴더 트리로 정리해서 보는 화면. 검색(?q=)·즐겨찾기(?starred=1)·공유 중(?shared=1)은 모든 폴더에서 찾는다.
// ?all=1 은 폴더 구분 없이 전부 (설정의 "큰 파일부터 보기").
export default async function FilesPage({ searchParams }: { searchParams: SearchParams }) {
  const userId = await requireUserIdOrLogin();
  const params = await searchParams;
  const q = params.q?.trim().slice(0, 100) || "";
  const starred = params.starred === "1";
  const shared = params.shared === "1";
  const all = params.all === "1";
  // 주소에 없으면 마지막으로 고른 정렬 (쿠키)
  const sortParam = params.sort ?? (await cookies()).get("mkcloud-sort")?.value;
  const sort: Sort = sortParam && sortParam in SORTS ? (sortParam as Sort) : "date";

  // 한 번에 싣는 항목 수 — 끝까지 내리면 화면이 n 을 늘려 다시 부른다
  const limit = Math.min(Math.max(Number.parseInt(params.n ?? "", 10) || PAGE, PAGE), 20_000);

  const folders = await listFolders(userId);
  const folderId = params.folder && /^\d{1,15}$/.test(params.folder) ? Number(params.folder) : null;
  // 지워진 폴더 주소로 들어오면 최상위로
  if (folderId !== null && !folders.some((f) => f.id === folderId)) redirect("/files?gone=1");

  const everywhere = !!q || starred || shared || all;
  const where: Prisma.FileWhereInput = {
    userId,
    deletedAt: null,
    ...(everywhere ? {} : { folderId }),
    ...(starred ? { starred: true } : {}),
    AND: [
      // 이름, 그리고 메모 내용에서도 찾는다 (채팅 검색과 같게)
      searchWhere(q),
      // 지금 링크로 열리는 것만 (만료된 건 빼고)
      shared ? { shareToken: { not: null }, OR: [{ shareExpiresAt: null }, { shareExpiresAt: { gt: new Date() } }] } : {},
    ],
  };
  const [rows, counts, stamp] = await Promise.all([
    sort === "name" ? sortedByName(where, limit + 1) : prisma.file.findMany({ where, select: FILE_SELECT, orderBy: SORTS[sort], take: limit + 1 }),
    prisma.file.groupBy({ by: ["folderId"], where: { userId, deletedAt: null, folderId: { not: null } }, _count: true }),
    listStamp(userId),
  ]);

  const ua = (await headers()).get("user-agent") ?? "";
  const device = /Mobi|Android|iPhone|iPad|iPod/i.test(ua) ? "mobile" : "desktop";
  const view = (await cookies()).get("mkcloud-view")?.value === "grid" ? "grid" : "list";

  return (
    <>
      <AppHeader view="files" />
      <Browser
        folders={folders}
        folderId={folderId}
        files={rows.slice(0, limit).map(toFileItem)}
        hasMore={rows.length > limit}
        counts={Object.fromEntries(counts.map((c) => [c.folderId, c._count]))}
        stamp={stamp}
        device={device}
        query={q}
        starred={starred}
        shared={shared}
        all={all}
        sort={sort}
        initialView={view}
      />
    </>
  );
}
