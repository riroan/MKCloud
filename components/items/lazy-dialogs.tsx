"use client";

import dynamic from "next/dynamic";

// 썸네일들 뒤에 줄 서지 않게 코드가 실행되자마자 받기 시작한다 — 화면이 뜨고 바로 눌러도 기다리지 않게
if (typeof window !== "undefined") void import("./dialogs");

// 다이얼로그(미리보기·공유 설정·옮기기…)는 첫 화면에 필요 없다 — 화면이 뜬 다음 따로 받는다.
export const ItemDialogs = dynamic(() => import("./dialogs").then((m) => m.ItemDialogs), { ssr: false });
