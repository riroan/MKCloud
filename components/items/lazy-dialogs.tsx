"use client";

import dynamic from "next/dynamic";

// 다이얼로그(미리보기·공유 설정·옮기기…)는 첫 화면에 필요 없다 — 화면이 뜬 다음 따로 받는다.
export const ItemDialogs = dynamic(() => import("./dialogs").then((m) => m.ItemDialogs), { ssr: false });
