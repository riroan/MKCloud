"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { RotateCcw, Trash2, X } from "lucide-react";
import { api, bulk } from "@/components/items/api";
import { NoteText } from "@/components/items/note-text";
import { PreviewDialog } from "@/components/items/preview";
import { useLiveRefresh } from "@/components/items/live";
import { useGrow } from "@/components/items/use-grow";
import { Thumb } from "@/components/items/thumb";
import { Button, IconButton } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Empty } from "@/components/ui/empty";
import { useKeep } from "@/components/ui/use-keep";
import { useToast } from "@/components/ui/toast";
import { opensInApp } from "@/lib/file-kind";
import type { FileItem } from "@/lib/files";
import { formatBytes, itemTitle } from "@/lib/format";

type Confirm = { kind: "one"; item: FileItem } | { kind: "picked" } | { kind: "all"; items: FileItem[] } | null;

export function TrashList({ items: received, daysLeft, stamp }: { items: FileItem[]; stamp: string; /** 항목 id → 완전히 지워지기까지 남은 날 */ daysLeft: Record<number, number> }) {
  // 복원한 줄은 누르는 즉시 뺀다 — 답과 새 목록을 기다리면 폰에서는 1초쯤 그대로 있다. 새 목록이 오면 그것을 따른다
  const [restoring, setRestoring] = useState<{ from: FileItem[]; ids: Set<number> } | null>(null);
  const items = useMemo(() => (restoring?.from === received ? received.filter((i) => !restoring.ids.has(i.id)) : received), [received, restoring]);
  const { count, sentinel } = useGrow(items.length, "trash", null);
  const router = useRouter();
  useLiveRefresh(stamp); // 다른 기기에서 지우거나 복원한 것도 바로
  // 지우기 전에 무엇인지 볼 수 있게
  const [viewing, setViewing] = useState<FileItem | null>(null);
  const [reading, setReading] = useState<FileItem | null>(null);
  const read = useKeep(reading);
  const toast = useToast();
  const [confirm, setConfirm] = useState<Confirm>(null);
  const asked = useKeep(confirm); // 닫히는 동안 문구가 바뀌지 않게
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

  const run = async (job: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await job();
      toast(done);
      setSelected(new Set());
    } catch (e) {
      setRestoring(null);
      if (e instanceof Error && e.message === "not_in_trash") toast("다른 기기에서 복원한 항목이라 지우지 않았어");
      else toast("하지 못했어 — 연결을 확인해줘", "error");
    } finally {
      // 실패해도 새로 받는다 — 여럿 중 일부는 이미 처리됐을 수 있다
      router.refresh();
      setBusy(false);
      setConfirm(null);
    }
  };
  const restore = (item: FileItem) => {
    setRestoring({ from: received, ids: new Set([item.id]) });
    return run(() => api(`/api/files/${item.id}`, "PATCH", { deleted: false }), "복원했어");
  };
  const all = (action: "restore" | "purge", list: FileItem[], done: string) =>
    run(async () => {
      const ids = list.map((i) => i.id);
      if (action === "restore") setRestoring({ from: received, ids: new Set(ids) });
      if ((await bulk(action, ids)).length < ids.length) throw new Error("partial");
    }, done);
  // 비우기도 물어볼 때 화면에 있던 것만 지운다 — 그사이 다른 기기에서 휴지통에 넣은 것까지 말없이 지우지 않게
  const purge = (list: FileItem[], done: string) => all("purge", list, done);

  if (items.length === 0) {
    return (
      <main className="flex flex-1 flex-col">
        <Empty icon={Trash2} title="휴지통이 비어 있어">
          지운 항목은 30일 동안 여기 있다가 자동으로 지워져.
        </Empty>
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
          className="check ml-3 mr-1"
        />
        {picked.length > 0 ? (
          <>
            <p className="flex-1 text-body-s font-semibold">{picked.length}개 선택</p>
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => all("restore", picked, `${picked.length}개를 복원했어`)}>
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
              {items.length.toLocaleString("ko-KR")}개 · {formatBytes(total)}
            </p>
            <Button variant="danger" size="sm" onClick={() => setConfirm({ kind: "all", items })}>
              비우기
            </Button>
          </>
        )}
      </div>
      <ul className="@container divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
        {items.slice(0, count).map((item) => (
          <li key={item.id} className={`flex items-center gap-3 py-2.5 pl-3 pr-2 ${selected.has(item.id) ? "bg-accent/10" : ""}`}>
            <input
              type="checkbox"
              checked={selected.has(item.id)}
              onChange={() => toggle(item.id)}
              aria-label={`${item.name} 선택`}
              className="check"
            />
            <ViewButton
              // 볼 수 없는 형식은 누를 것이 없다
              onView={item.text !== null ? () => setReading(item) : opensInApp(item.name) ? () => setViewing(item) : null}
            >
              <Thumb item={item} className="h-10 w-10" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-body-s font-medium">{itemTitle(item)}</p>
                <p className="text-micro tabular-nums text-text-3" suppressHydrationWarning>
                  {formatBytes(item.size)} ·{" "}
                  {/* 며칠 안 남은 건 눈에 띄게 */}
                  <span className={daysLeft[item.id] <= 3 ? "font-semibold text-danger" : undefined}>
                    {daysLeft[item.id] === 0 ? "곧 지워짐" : `${daysLeft[item.id]}일 남음`}
                  </span>
                </p>
              </div>
            </ViewButton>
            <IconButton label="복원" disabled={busy} onClick={() => restore(item)}>
              <RotateCcw className="w-4 h-4" aria-hidden />
            </IconButton>
            {/* 좁거나 글자가 크면 이름이 잘린다 — 완전히 지우는 건 골라서도 된다 */}
            <IconButton label="완전히 삭제" disabled={busy} className="hover:text-danger @max-[20rem]:hidden" onClick={() => setConfirm({ kind: "one", item })}>
              <Trash2 className="w-4 h-4" aria-hidden />
            </IconButton>
          </li>
        ))}
      </ul>
      <div ref={sentinel} aria-hidden className="h-px" />
      <p className="mt-3 text-center text-caption text-text-4">지운 지 30일이 지나면 자동으로 완전히 지워져.</p>

      <PreviewDialog item={viewing} items={items} onNavigate={setViewing} onClose={() => setViewing(null)} />
      <Dialog open={!!reading} onOpenChange={(open) => !open && setReading(null)} title="메모">
        <NoteText text={read?.text ?? ""} className="max-h-[min(24rem,50dvh)]" />
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setReading(null)}>
            닫기
          </Button>
          <Button
            disabled={busy}
            onClick={() => {
              if (!reading) return;
              void restore(reading);
              setReading(null);
            }}
          >
            복원
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={!!confirm}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={
          asked?.kind === "all"
            ? `${asked.items.length}개를 완전히 삭제할까?`
            : asked?.kind === "picked"
              ? `${picked.length}개를 완전히 삭제할까?`
              : "완전히 삭제할까?"
        }
        description={
          asked?.kind === "one"
            ? `"${asked.item.name}" — 되돌릴 수 없어.`
            : asked?.kind === "picked"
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
            onClick={() => {
              // 무엇을 지울지 분명할 때만 — 닫히는 중(confirm 이 비었을 때)에 눌려도 아무것도 하지 않는다
              if (confirm?.kind === "one") void run(() => api(`/api/files/${confirm.item.id}`, "DELETE"), "삭제했어");
              else if (confirm?.kind === "picked") void purge(picked, `${picked.length}개를 삭제했어`);
              else if (confirm?.kind === "all") void purge(confirm.items, "휴지통을 비웠어");
            }}
          >
            삭제
          </Button>
        </div>
      </Dialog>
    </main>
  );
}

function ViewButton({ onView, children }: { onView: (() => void) | null; children: React.ReactNode }) {
  const className = "flex min-w-0 flex-1 items-center gap-3 text-left";
  if (!onView) return <div className={className}>{children}</div>;
  return (
    <button type="button" title="보기" className={className} onClick={onView}>
      {children}
    </button>
  );
}
