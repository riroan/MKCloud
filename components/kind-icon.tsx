import { Archive, Braces, File, FileText, Film, Image as ImageIcon, Music, StickyNote } from "lucide-react";
import { cn } from "@/lib/utils";

const ICONS: Record<string, { icon: typeof File; color: string }> = {
  image: { icon: ImageIcon, color: "text-kind-image bg-kind-image/12" },
  video: { icon: Film, color: "text-kind-video bg-kind-video/12" },
  audio: { icon: Music, color: "text-kind-audio bg-kind-audio/12" },
  doc: { icon: FileText, color: "text-kind-doc bg-kind-doc/12" },
  archive: { icon: Archive, color: "text-kind-archive bg-kind-archive/12" },
  code: { icon: Braces, color: "text-kind-code bg-kind-code/12" },
  note: { icon: StickyNote, color: "text-accent bg-accent/12" },
  other: { icon: File, color: "text-kind-other bg-kind-other/12" },
};

// 파일 종류 타일 (색 + 아이콘)
export function KindIcon({ kind, className }: { kind: string; className?: string }) {
  const { icon: Icon, color } = ICONS[kind] ?? ICONS.other;
  return (
    <span className={cn("inline-flex shrink-0 items-center justify-center rounded-md w-10 h-10", color, className)} aria-hidden>
      <Icon className="w-1/2 h-1/2" />
    </span>
  );
}
