"use client";

import { Button } from "@/components/ui/button";
import { Confirm } from "@/components/ui/confirm-button";
import { logoutEverywhereAction } from "./actions";

export function LogoutEverywhere() {
  return (
    <Confirm
      title="모든 기기에서 로그아웃할까?"
      description="지금 이 기기를 포함해 모두 다시 로그인해야 해. 폰을 잃어버렸을 때 쓰면 돼."
      action="모두 로그아웃"
      onConfirm={logoutEverywhereAction}
    >
      {(ask) => (
        <Button variant="danger" onClick={ask}>
          모든 기기에서 로그아웃
        </Button>
      )}
    </Confirm>
  );
}
