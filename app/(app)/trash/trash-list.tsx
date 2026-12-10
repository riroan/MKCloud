"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RotateCcw, Trash2 } from "lucide-react";
import { KindIcon } from "@/components/kind-icon";
import { Button, IconButton } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import type { FileItem } from "@/lib/files";
import { formatBytes, formatDate } from "@/lib/format";

type Confirm = { kind: "one"; item: FileItem } | { kind: "all" } | null;

export function TrashList({ items }: { items: FileItem[] }) {
  const router = useRouter();
  const toast = useToast();
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [busy, setBusy] = useState(false);
  const total = items.reduce((sum, i) => sum + i.size, 0);

  const call = async (url: string, init: RequestInit, done: string) => {
    setBusy(true);
    try {
      const res = await fetch(url, init);
      if (!res.ok) throw new Error();
      toast(done);
      router.refresh();
    } catch {
      toast("하지 못했어 — 연결을 확인해줘", "error");
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };

  const restore = (item: FileItem) =>
    call(
      `/api/files/${item.id}`,
      { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ deleted: false }) },
      "복원했어",
    );

  if (items.length === 0) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
        <p className="text-title font-semibold">휴지통이 비어 있어</p>
        <p className="text-body-s text-text-3">지운 항목은 여기서 복원하거나 완전히 삭제할 수 있어.</p>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-body-s text-text-3">
          {items.length}개 · <span className="font-mono">{formatBytes(total)}</span> — 휴지통도 저장 공간을 차지해
        </p>
        <Button variant="danger" size="sm" onClick={() => setConfirm({ kind: "all" })}>
          비우기
        </Button>
      </div>
      <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
        {items.map((item) => (
          <li key={item.id} className="flex items-center gap-3 py-2.5 pl-3 pr-2">
            <KindIcon kind={item.kind} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-body-s font-medium">{item.name}</p>
              <p className="font-mono text-micro text-text-3" suppressHydrationWarning>
                {formatBytes(item.size)} · {formatDate(item.deletedAt ?? item.createdAt)} 삭제
              </p>
            </div>
            <IconButton label="복원" disabled={busy} onClick={() => restore(item)}>
              <RotateCcw className="w-4 h-4" aria-hidden />
            </IconButton>
            <IconButton label="완전히 삭제" disabled={busy} className="hover:text-danger" onClick={() => setConfirm({ kind: "one", item })}>
              <Trash2 className="w-4 h-4" aria-hidden />
            </IconButton>
          </li>
        ))}
      </ul>

      <Dialog
        open={!!confirm}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={confirm?.kind === "all" ? `${items.length}개를 완전히 삭제할까?` : "완전히 삭제할까?"}
        description={
          confirm?.kind === "one" ? `"${confirm.item.name}" — 되돌릴 수 없어.` : "휴지통의 모든 항목이 지워지고 되돌릴 수 없어."
        }
      >
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirm(null)}>
            취소
          </Button>
          <Button
            variant="danger"
            disabled={busy}
            onClick={() =>
              confirm?.kind === "one"
                ? call(`/api/files/${confirm.item.id}`, { method: "DELETE" }, "삭제했어")
                : call("/api/trash", { method: "DELETE" }, "휴지통을 비웠어")
            }
          >
            삭제
          </Button>
        </div>
      </Dialog>
    </main>
  );
}
