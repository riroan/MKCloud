"use client";

import { useState } from "react";
import { unstable_rethrow } from "next/navigation";
import { Button } from "./button";
import { Dialog } from "./dialog";
import { useToast } from "./toast";

// 되돌릴 수 없는 동작 — 누르면 한 번 더 묻는다. children 은 여는 버튼을 그리는 함수.
export function Confirm({
  title,
  description,
  action,
  onConfirm,
  children,
}: {
  title: string;
  description: string;
  /** 확인 버튼에 적을 말 */
  action: string;
  onConfirm: () => void | Promise<void>;
  children: (open: () => void) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const confirm = async () => {
    if (!open || busy) return;
    setBusy(true);
    try {
      await onConfirm();
      setOpen(false);
    } catch (e) {
      unstable_rethrow(e); // 다른 화면으로 가는 것은 실패가 아니다
      toast("하지 못했어 — 연결을 확인해줘", "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      {children(() => setOpen(true))}
      <Dialog open={open} onOpenChange={setOpen} title={title} description={description}>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            취소
          </Button>
          <Button
            variant="danger"
            disabled={busy}
            onClick={() => void confirm()}
          >
            {action}
          </Button>
        </div>
      </Dialog>
    </>
  );
}
