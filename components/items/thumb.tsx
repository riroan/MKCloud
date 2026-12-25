"use client";

import { KindIcon } from "@/components/kind-icon";
import type { FileItem } from "@/lib/files";
import { cn } from "@/lib/utils";
import { useBroken } from "./use-broken";

// 사진과 첫 장면을 저장해 둔 영상은 썸네일, 그 외(또는 썸네일을 못 만든 사진)는 종류 아이콘
export function Thumb({
  item,
  className,
  size = "xs",
}: {
  item: Pick<FileItem, "id" | "kind" | "width">;
  className?: string;
  /** xs: 목록 줄의 작은 칸 · md: 그리드 카드 */
  size?: "xs" | "md";
}) {
  const url = `/api/files/${item.id}/thumb?size=${size}`;
  const { failed, onError, ref } = useBroken(item, url);
  if ((item.kind === "image" || (item.kind === "video" && item.width !== null)) && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt=""
        loading="lazy"
        draggable={false}
        ref={ref}
        onError={onError}
        className={cn("shrink-0 rounded-md object-cover", className)}
      />
    );
  }
  return <KindIcon kind={item.kind} className={className} />;
}
