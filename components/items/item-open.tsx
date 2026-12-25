"use client";

import { opensInApp, previewKind } from "@/lib/file-kind";
import type { FileItem } from "@/lib/files";
import { downloadUrl, pdfLinkProps } from "./api";
import type { ItemActions } from "./use-item-actions";

// 항목을 눌렀을 때의 기본 동작: 메모는 복사, 사진·영상·음악·글·코드는 미리보기, PDF 는 새 탭(폰에서는 미리보기), 그 외는 내려받기.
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
  const pdf = previewKind(item.name) === "pdf";
  if (opensInApp(item.name) && !pdf) {
    return (
      <button type="button" className={className} onClick={() => actions.preview(item)}>
        {children}
      </button>
    );
  }
  return (
    <a
      {...(pdf ? pdfLinkProps(item, actions.preview) : { href: downloadUrl(item.id), download: item.name })}
      className={className}
      draggable={false}
    >
      {children}
    </a>
  );
}
