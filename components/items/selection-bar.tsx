"use client";

import { useEffect, useEffectEvent } from "react";
import { CheckCheck, Copy, Download, FolderInput, Trash2, X } from "lucide-react";
import { Button, iconButtonClass } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import type { FileItem } from "@/lib/files";
import { formatBytes } from "@/lib/format";
import { cn } from "@/lib/utils";
import { downloadUrl } from "./api";
import { copyText, isBareCopy } from "./clipboard";
import { SaveToPhone } from "./save-to-phone";
import type { ItemActions } from "./use-item-actions";

// /api/zip 이 한 번에 받는 개수
const ZIP_MAX = 1000;
const SAVE_MAX = 20;

/** 고른 항목에 한 번에 할 일 — 채팅 보기와 파일 보기가 같이 쓴다 */
export function SelectionBar({ picked, actions, onAll, onClear }: { picked: FileItem[]; actions: ItemActions; /** 모두 고르기 (더 고를 게 있을 때만) */ onAll?: () => void; onClear: () => void }) {
  const toast = useToast();
  const media = picked.length <= SAVE_MAX && picked.every((p) => p.kind === "image" || p.kind === "video");
  const notes = picked.every((p) => p.text !== null);
  const copyNotes = async () => {
    const ok = await copyText(picked.map((p) => p.text).join("\n"));
    toast(ok ? `글 ${picked.length}개를 복사했어` : "복사하지 못했어", ok ? "ok" : "error");
    if (ok) onClear();
  };
  // ⌘C — 고른 글 전부, 또는 고른 사진 한 장
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (!isBareCopy(e)) return;
    if (notes) void copyNotes();
    else if (picked.length === 1 && picked[0].kind === "image") actions.copyImage(picked[0]);
    else toast("글이나 사진 한 장만 복사할 수 있어 — 나머지는 받기로", "error");
    e.preventDefault();
  });
  useEffect(() => {
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div
      role="toolbar"
      aria-label="선택한 항목"
      className="fixed bottom-4 left-1/2 z-30 flex max-w-[calc(100vw-1rem)] -translate-x-1/2 items-center gap-1 rounded-full border border-line-2 bg-overlay py-1.5 pl-4 pr-1.5 shadow-float"
      style={{ marginBottom: "env(safe-area-inset-bottom)" }}
    >
      <span className="mr-1 whitespace-nowrap text-caption font-semibold" aria-live="polite">
        {picked.length}개<span className="max-sm:sr-only"> 선택</span>
        <span className="hidden font-normal tabular-nums text-text-3 sm:inline"> · {formatBytes(picked.reduce((sum, p) => sum + p.size, 0))}</span>
      </span>
      {onAll && (
        <Button variant="ghost" size="sm" onClick={onAll} aria-label="전체 선택" title="전체 선택">
          <CheckCheck className="w-4 h-4" aria-hidden />
          <span className="hidden sm:inline">전체</span>
        </Button>
      )}
      {notes && (
        <Button
          variant="ghost"
          size="sm"
          aria-label="복사"
          title="복사 (⌘C)"
          onClick={copyNotes}
        >
          <Copy className="w-4 h-4" aria-hidden />
          <span className="hidden sm:inline">복사</span>
        </Button>
      )}
      {/* 폰에서 사진·영상만 골랐으면 사진 앱에 바로 저장 */}
      {media && <SaveToPhone items={picked} />}
      {/* 하나면 그 파일을, 여러 개면 zip 하나로 */}
      <a
        href={picked.length === 1 && picked[0].text === null ? downloadUrl(picked[0].id) : `/api/zip?ids=${picked.map((p) => p.id).join(",")}`}
        download
        onClick={(e) => {
          if (picked.length <= ZIP_MAX) return;
          e.preventDefault();
          toast(`zip 은 한 번에 ${ZIP_MAX.toLocaleString("ko-KR")}개까지 — 폴더라면 폴더 메뉴의 "zip 으로 받기" 를 써줘`, "error");
        }}
        aria-label="받기"
        title="받기"
        className={cn(
          "pressable tap-target inline-flex min-h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1 text-caption font-semibold text-text-2 hover:bg-elevated hover:text-text",
          // 폰에서 사진은 바로 앞의 저장으로(너무 크면 그 단추가 없다), 글은 복사로 — zip 은 쓸모가 적다
          notes ? "pointer-coarse:hidden" : "pointer-coarse:[[data-save]+&]:hidden",
        )}
      >
        <Download className="w-4 h-4" aria-hidden />
        <span className="hidden sm:inline">받기</span>
      </a>
      <Button variant="ghost" size="sm" onClick={() => actions.move(picked)} aria-label="옮기기" title="옮기기">
        <FolderInput className="w-4 h-4" aria-hidden />
        <span className="hidden sm:inline">옮기기</span>
      </Button>
      <Button
        variant="ghost"
        size="sm"
        className="text-danger hover:text-danger"
        aria-label="휴지통으로"
        title="휴지통으로 (Delete)"
        onClick={() => {
          actions.trash(picked);
          onClear();
        }}
      >
        <Trash2 className="w-4 h-4" aria-hidden />
        <span className="hidden sm:inline">휴지통으로</span>
      </Button>
      <button type="button" aria-label="선택 해제" className={iconButtonClass} onClick={onClear}>
        <X className="w-4 h-4" aria-hidden />
      </button>
    </div>
  );
}
