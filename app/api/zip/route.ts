import { ApiError, notFound, withUser } from "@/lib/api";
import { prisma } from "@/lib/db";
import { listFolders } from "@/lib/files";
import { descendantIds, folderTrail } from "@/lib/folders";
import { zipResponse, type ZipEntry } from "@/lib/zip";

export const dynamic = "force-dynamic";
export const maxDuration = 3600;

const select = { userId: true, storeName: true, name: true, text: true, createdAt: true, folderId: true } as const;

// GET /api/zip?ids=1,2,3   → 고른 항목들을 zip 하나로
// GET /api/zip?folder=12   → 폴더를 하위 폴더 구조 그대로 zip 으로
export const GET = withUser(async (req, userId) => {
  const params = new URL(req.url).searchParams;
  const stamp = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });

  const folderParam = params.get("folder");
  if (folderParam) {
    if (!/^\d{1,15}$/.test(folderParam)) throw new ApiError(400, "invalid_id");
    const folderId = Number(folderParam);
    const folders = await listFolders(userId);
    const root = folders.find((f) => f.id === folderId);
    if (!root) throw notFound();
    const files = await prisma.file.findMany({
      where: { userId, deletedAt: null, folderId: { in: descendantIds(folders, folderId) } },
      select,
      orderBy: { id: "asc" },
    });
    // zip 안의 경로 = 고른 폴더부터의 상대 경로
    const skip = folderTrail(folders, folderId).length - 1;
    const entries: ZipEntry[] = files.map((f) => ({
      ...f,
      dir: folderTrail(folders, f.folderId)
        .slice(skip)
        .map((d) => d.name),
    }));
    return zipResponse(entries, `${root.name}.zip`, req.signal);
  }

  const ids = (params.get("ids") ?? "")
    .split(",")
    .filter((s) => /^\d{1,15}$/.test(s))
    .map(Number)
    .slice(0, 1000);
  if (ids.length === 0) throw new ApiError(400, "invalid_id");
  const files = await prisma.file.findMany({ where: { userId, deletedAt: null, id: { in: ids } }, select, orderBy: { id: "asc" } });
  if (files.length === 0) throw notFound();
  return zipResponse(
    files.map((f) => ({ ...f, dir: [] })),
    `MKCloud ${stamp}.zip`,
    req.signal,
  );
});
