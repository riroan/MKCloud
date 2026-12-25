import { AppHeader } from "@/components/app-header";
import { TrashList } from "./trash-list";
import { requireUserIdOrLogin } from "@/lib/auth-server";
import { prisma } from "@/lib/db";
import { FILE_SELECT, listStamp, toFileItem, trashDaysLeft } from "@/lib/files";
import { purgeExpiredTrash } from "@/lib/purge";

export const metadata = { title: "휴지통 · MKCloud" };

export default async function TrashPage() {
  const userId = await requireUserIdOrLogin();
  // 보관 기간이 지난 항목은 휴지통을 열 때 정리
  await purgeExpiredTrash(userId);
  const stamp = await listStamp(userId);
  const rows = await prisma.file.findMany({
    where: { userId, deletedAt: { not: null } },
    select: FILE_SELECT,
    orderBy: { deletedAt: "desc" },
  });
  return (
    <>
      <AppHeader title="휴지통" />
      <TrashList
        items={rows.map(toFileItem)}
        stamp={stamp}
        daysLeft={Object.fromEntries(rows.map((r) => [r.id, trashDaysLeft(r.deletedAt!)]))}
      />
    </>
  );
}
