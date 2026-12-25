// 고치다 만 메모. 창 바깥을 잘못 누르거나, 저장이 안 되거나, 앱이 꺼져도 다시 열면 이어 쓴다.
// 하나만 둔다 — 여러 메모를 동시에 고치는 일은 없고, 오래된 것이 쌓이지 않는다.
const KEY = "mkcloud-edit";

/** base: 고치기 시작할 때의 본문 — 그사이 다른 기기가 고쳤는지 서버가 견준다 */
export type EditDraft = { id: number; base: string; text: string };

export function readEditDraft(id: number): EditDraft | null {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<EditDraft> | null;
    return d && d.id === id && typeof d.base === "string" && typeof d.text === "string" ? (d as EditDraft) : null;
  } catch {
    return null;
  }
}

export function writeEditDraft(draft: EditDraft) {
  try {
    if (draft.text === draft.base) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    // 저장 공간이 막혀 있으면 열려 있는 동안만 남는다
  }
}

export function dropEditDraft(id: number) {
  if (readEditDraft(id)) localStorage.removeItem(KEY);
}
