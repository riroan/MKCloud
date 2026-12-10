import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { Browser } from "@/components/files/browser";
import { requireUserIdOrLogin } from "@/lib/auth-server";
import { prisma } from "@/lib/db";
import { FILE_SELECT, listFolders, listStamp, toFileItem } from "@/lib/files";

export const metadata = { title: "파일 · MKCloud" };

const SORTS = {
  date: { id: "desc" },
  name: { name: "asc" },
  size: { size: "desc" },
} as const;
type Sort = keyof typeof SORTS;

type SearchParams = Promise<{ folder?: string; q?: string; sort?: string; starred?: string }>;

// 폴더 보기 — 폴더 트리로 정리해서 보는 화면. 검색(?q=)과 즐겨찾기(?starred=1)는 모든 폴더에서 찾는다.
export default async function FilesPage({ searchParams }: { searchParams: SearchParams }) {
  const userId = await requireUserIdOrLogin();
  const params = await searchParams;
  const q = params.q?.trim().slice(0, 100) || "";
  const starred = params.starred === "1";
  const sort: Sort = params.sort && params.sort in SORTS ? (params.sort as Sort) : "date";

  const folders = await listFolders(userId);
  const folderId = params.folder && /^\d{1,15}$/.test(params.folder) ? Number(params.folder) : null;
  // 지워진 폴더 주소로 들어오면 최상위로
  if (folderId !== null && !folders.some((f) => f.id === folderId)) redirect("/files");

  const everywhere = !!q || starred;
  const [rows, counts, stamp] = await Promise.all([
    prisma.file.findMany({
      where: {
        userId,
        deletedAt: null,
        ...(everywhere ? {} : { folderId }),
        ...(q ? { name: { contains: q } } : {}),
        ...(starred ? { starred: true } : {}),
      },
      select: FILE_SELECT,
      orderBy: SORTS[sort],
      take: 1000,
    }),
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
        files={rows.map(toFileItem)}
        counts={Object.fromEntries(counts.map((c) => [c.folderId, c._count]))}
        stamp={stamp}
        device={device}
        query={q}
        starred={starred}
        sort={sort}
        initialView={view}
      />
    </>
  );
}
