"use client";

import { previewKind } from "@/lib/file-kind";
import type { FileItem } from "@/lib/files";
import { downloadUrl } from "./api";
import type { ItemActions } from "./use-item-actions";

// 항목을 눌렀을 때의 기본 동작: 메모는 복사, 사진·영상·음악은 미리보기, PDF·텍스트는 새 탭, 그 외는 내려받기.
export function ItemOpen({
  item,
  actions,
  className,
  children,
}: {
  item: FileItem;
  actions: ItemActions;
  className?: string;
  children: React.ReactNode;
}) {
  if (item.text !== null) {
    return (
      <button type="button" className={className} onClick={() => actions.copy(item)} title="눌러서 복사">
        {children}
      </button>
    );
  }
  const preview = previewKind(item.name);
  if (preview === "image" || preview === "video" || preview === "audio") {
    return (
      <button type="button" className={className} onClick={() => actions.preview(item)}>
        {children}
      </button>
    );
  }
  return (
    <a
      href={downloadUrl(item.id, preview === "tab")}
      {...(preview === "tab" ? { target: "_blank", rel: "noopener" } : { download: item.name })}
      className={className}
      draggable={false}
    >
      {children}
    </a>
  );
}
