"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RotateCcw, Trash2, X } from "lucide-react";
import { Thumb } from "@/components/items/thumb";
import { Button, IconButton } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import type { FileItem } from "@/lib/files";
import { formatBytes, formatDate } from "@/lib/format";

type Confirm = { kind: "one"; item: FileItem } | { kind: "picked" } | { kind: "all" } | null;

export function TrashList({ items, daysLeft }: { items: FileItem[]; /** 항목 id → 완전히 지워지기까지 남은 날 */ daysLeft: Record<number, number> }) {
  const router = useRouter();
  const toast = useToast();
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [busy, setBusy] = useState(false);
  // 여러 개 골라 한 번에 복원·삭제
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const picked = items.filter((i) => selected.has(i.id));
  const toggle = (id: number) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const total = items.reduce((sum, i) => sum + i.size, 0);


  const call = async (url: string, init: RequestInit, done: string) => {
    setBusy(true);
    try {
      const res = await fetch(url, init);
      if (!res.ok) throw new Error();
      toast(done);
      setSelected(new Set());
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

  const bulk = (action: "restore" | "purge", done: string) =>
    call(
      "/api/files/bulk",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ids: picked.map((i) => i.id) }),
      },
      done,
    );

  if (items.length === 0) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
        <p className="text-title font-semibold">휴지통이 비어 있어</p>
        <p className="text-body-s text-text-3">지운 항목은 30일 동안 여기 있다가 자동으로 지워져.</p>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-4">
      <div className="mb-3 flex min-h-8 items-center gap-2">
        <input
          type="checkbox"
          checked={picked.length === items.length}
          ref={(el) => {
            if (el) el.indeterminate = picked.length > 0 && picked.length < items.length;
          }}
          onChange={() => setSelected(picked.length === items.length ? new Set() : new Set(items.map((i) => i.id)))}
          aria-label="전체 선택"
          className="ml-3 mr-1 h-4 w-4 shrink-0 cursor-pointer accent-[var(--color-accent)]"
        />
        {picked.length > 0 ? (
          <>
            <p className="flex-1 text-body-s font-semibold">{picked.length}개 선택</p>
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => bulk("restore", `${picked.length}개를 복원했어`)}>
              <RotateCcw className="w-4 h-4" aria-hidden />
              복원
            </Button>
            <Button variant="danger" size="sm" disabled={busy} onClick={() => setConfirm({ kind: "picked" })}>
              삭제
            </Button>
            <IconButton label="선택 해제" onClick={() => setSelected(new Set())}>
              <X className="w-4 h-4" aria-hidden />
            </IconButton>
          </>
        ) : (
          <>
            <p className="flex-1 text-body-s text-text-3">
              {items.length}개 · <span className="font-mono">{formatBytes(total)}</span> — 30일 뒤 자동으로 지워져
            </p>
            <Button variant="danger" size="sm" onClick={() => setConfirm({ kind: "all" })}>
              비우기
            </Button>
          </>
        )}
      </div>
      <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
        {items.map((item) => (
          <li key={item.id} className={`flex items-center gap-3 py-2.5 pl-3 pr-2 ${selected.has(item.id) ? "bg-accent/10" : ""}`}>
            <input
              type="checkbox"
              checked={selected.has(item.id)}
              onChange={() => toggle(item.id)}
              aria-label={`${item.name} 선택`}
              className="h-4 w-4 shrink-0 cursor-pointer accent-[var(--color-accent)]"
            />
            <Thumb item={item} className="h-10 w-10" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-body-s font-medium">{item.name}</p>
              <p className="text-micro tabular-nums text-text-3" suppressHydrationWarning>
                {formatBytes(item.size)} · {formatDate(item.deletedAt ?? item.createdAt)} 삭제 · {daysLeft[item.id]}일 뒤 완전히 지워짐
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
        title={
          confirm?.kind === "all"
            ? `${items.length}개를 완전히 삭제할까?`
            : confirm?.kind === "picked"
              ? `${picked.length}개를 완전히 삭제할까?`
              : "완전히 삭제할까?"
        }
        description={
          confirm?.kind === "one"
            ? `"${confirm.item.name}" — 되돌릴 수 없어.`
            : confirm?.kind === "picked"
              ? "고른 항목이 지워지고 되돌릴 수 없어."
              : "휴지통의 모든 항목이 지워지고 되돌릴 수 없어."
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
                : confirm?.kind === "picked"
                  ? bulk("purge", `${picked.length}개를 삭제했어`)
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
