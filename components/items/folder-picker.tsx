"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Folder, Home } from "lucide-react";
import { Input } from "@/components/ui/input";
import { flattenTree, folderPathLabel, type FolderItem } from "@/lib/folders";
import { cn } from "@/lib/utils";

// 이보다 많으면 훑어 찾기 번거롭다 — 이름으로 찾는 칸을 둔다
const FIND_FROM = 9;
const plain = (s: string) => s.normalize("NFC").toLowerCase();

/** 옮길 폴더 고르기. 화살표로 움직이고 Enter·두 번 누르기로 바로 정한다 (onConfirm) */
export function FolderPicker({
  label,
  rootLabel,
  folders,
  hidden,
  selected,
  onSelect,
  onConfirm,
  onFound,
}: {
  label: string;
  /** 최상위를 부르는 말 */
  rootLabel: string;
  folders: FolderItem[];
  /** 고를 수 없는 폴더 */
  hidden?: Set<number>;
  selected: number | null;
  onSelect: (id: number | null) => void;
  onConfirm: (id: number | null) => void;
  /** 찾은 폴더가 있는지 — 없으면 고른 것도 안 보이니 옮기지 못하게 */
  onFound: (found: boolean) => void;
}) {
  const [find, setFind] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const usable = flattenTree(folders).filter((f) => !hidden?.has(f.id));
  const hits = (text: string) => usable.filter((f) => plain(f.name).includes(plain(text.trim())));
  const rows: { id: number | null; name: string; depth: number; where?: string }[] = find.trim()
    ? hits(find).map((f) => ({ id: f.id, name: f.name, depth: 0, where: folderPathLabel(folders, f.parentId) }))
    : [{ id: null, name: rootLabel, depth: 0 }, ...usable];
  // Tab 으로는 목록에 한 번만 들어온다 (고른 줄, 걸러져 안 보이면 첫 줄)
  const entry = rows.some((r) => r.id === selected) ? selected : (rows[0]?.id ?? null);

  // 고른 폴더가 아래쪽에 있어도 열자마자 보이게. 새로 만든 폴더도
  useEffect(() => {
    list.current?.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const options = [...list.current!.querySelectorAll<HTMLElement>("[role=option]")];
    const at = options.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: options.length - 1 }[e.key];
    if (to !== undefined) {
      e.preventDefault();
      const i = Math.min(Math.max(to, 0), options.length - 1);
      options[i]?.focus();
      if (rows[i]) onSelect(rows[i].id);
    } else if (e.key === "Enter" && at >= 0) {
      e.preventDefault();
      onConfirm(rows[at].id);
    }
  };

  return (
    <>
      {usable.length >= FIND_FROM && (
        <Input
          type="search"
          value={find}
          onChange={(e) => {
            const text = e.target.value;
            setFind(text);
            // 고른 것이 걸러져 안 보이면 첫 결과를 — 안 보이는 곳으로 옮기지 않게
            const found = hits(text);
            onFound(!text.trim() || found.length > 0);
            if (text.trim() && found.length > 0 && !found.some((f) => f.id === selected)) onSelect(found[0].id);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              list.current?.querySelector<HTMLElement>("[role=option][tabindex='0']")?.focus();
            } else if (e.key === "Enter") {
              e.preventDefault();
              if (find.trim() && rows.some((r) => r.id === selected)) onConfirm(selected);
            }
          }}
          placeholder="폴더 찾기"
          aria-label="폴더 찾기"
          className="mb-2"
        />
      )}
      <div
        ref={list}
        role="listbox"
        aria-label={label}
        onKeyDown={onKeyDown}
        // 찾는 동안 줄이 줄어도 창 크기가 들썩이지 않게
        className={cn("max-h-64 overflow-y-auto rounded-md border border-line bg-surface p-1", usable.length >= FIND_FROM && "h-64")}
      >
        {rows.map((r) => {
          const on = selected === r.id;
          return (
            <button
              key={r.id ?? "root"}
              type="button"
              role="option"
              aria-selected={on}
              tabIndex={r.id === entry ? 0 : -1}
              data-autofocus={r.id === entry || undefined} // 창이 열리면 여기부터 — 폰에서 찾기 칸에 들어가 키보드가 올라오지 않게
              onClick={() => onSelect(r.id)}
              onDoubleClick={() => onConfirm(r.id)}
              style={{ paddingLeft: `${0.625 + r.depth * 1.125}rem` }}
              className={cn(
                "pressable flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-body-s",
                on ? "bg-accent/15 text-accent" : "text-text-2 hover:bg-elevated",
              )}
            >
              {r.id === null ? <Home className="w-4 h-4 shrink-0" aria-hidden /> : <Folder className="w-4 h-4 shrink-0" aria-hidden />}
              <span className="min-w-0 flex-1">
                <span className="block truncate">{r.name}</span>
                {r.where && <span className="block truncate text-micro text-text-3">{r.where}</span>}
              </span>
              {on && <Check className="w-4 h-4 shrink-0" aria-hidden />}
            </button>
          );
        })}
        {rows.length === 0 && <p className="px-2.5 py-2 text-body-s text-text-3">그런 이름의 폴더가 없어</p>}
      </div>
    </>
  );
}
