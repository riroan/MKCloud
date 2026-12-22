"use client";

import { useState } from "react";
import { Button } from "./button";
import { Dialog } from "./dialog";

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
            onClick={() => {
              if (!open) return;
              setOpen(false);
              void onConfirm();
            }}
          >
            {action}
          </Button>
        </div>
      </Dialog>
    </>
  );
}
