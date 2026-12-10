import { AppHeader } from "@/components/app-header";
import { TrashList } from "./trash-list";
import { requireUserIdOrLogin } from "@/lib/auth-server";
import { prisma } from "@/lib/db";
import { FILE_SELECT, toFileItem } from "@/lib/files";

export const metadata = { title: "휴지통 · MKCloud" };

export default async function TrashPage() {
  const userId = await requireUserIdOrLogin();
  const rows = await prisma.file.findMany({
    where: { userId, deletedAt: { not: null } },
    select: FILE_SELECT,
    orderBy: { deletedAt: "desc" },
  });
  return (
    <>
      <AppHeader title="휴지통" />
      <TrashList items={rows.map(toFileItem)} />
    </>
  );
}
