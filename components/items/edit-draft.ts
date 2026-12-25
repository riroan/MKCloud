// 고치다 만 메모. 창 바깥을 잘못 누르거나, 저장이 안 되거나, 앱이 꺼져도 다시 열면 이어 쓴다.
// 메모마다 하나씩 — 하나를 저장하지 못한 채 다른 메모를 고쳐도 앞의 것이 남는다.
const KEY = "mkcloud-edit";
const MAX = 10; // 오래된 것부터 버린다

/** base: 고치기 시작할 때의 본문 — 그사이 다른 기기가 고쳤는지 서버가 견준다 */
export type EditDraft = { id: number; base: string; text: string };

const isDraft = (d: unknown): d is EditDraft => {
  const v = d as Partial<EditDraft> | null;
  return !!v && typeof v.id === "number" && typeof v.base === "string" && typeof v.text === "string";
};

/** 최근 것이 앞 */
function readAll(): EditDraft[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? list.filter(isDraft) : [];
  } catch {
    return [];
  }
}

function writeAll(list: EditDraft[]) {
  try {
    if (list.length) localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX)));
    else localStorage.removeItem(KEY);
  } catch {
    // 저장 공간이 막혀 있으면 열려 있는 동안만 남는다
  }
}

export const readEditDraft = (id: number) => readAll().find((d) => d.id === id) ?? null;

export function writeEditDraft(draft: EditDraft) {
  const rest = readAll().filter((d) => d.id !== draft.id);
  writeAll(draft.text === draft.base ? rest : [draft, ...rest]);
}

export const dropEditDraft = (id: number) => writeAll(readAll().filter((d) => d.id !== id));

// 이 기기가 방금 저장한 것. 저장하는 사이 창을 닫고 다시 열어 더 썼다면, 그 글의 바탕은 이제 저장한 본문이다 —
// 그러지 않으면 내가 저장한 글을 "다른 기기에서 고쳤다" 고 하게 된다
// 이어서 여러 번 저장해도 목록이 새로 오기 전이면 처음 글에서 찾아올 수 있게 지나온 본문을 모아 둔다.
const saved = new Map<number, { past: Set<string>; now: string }>();

export function currentBase(id: number, base: string): string {
  const s = saved.get(id);
  return s?.past.has(base) ? s.now : base;
}

/** 저장이 끝났다. 그 뒤에 더 쓴 글이 있으면 지우지 않고 바탕만 바꿔 둔다 */
export function draftSaved(id: number, from: string, to: string) {
  const before = saved.get(id);
  const past = before && (before.now === from || before.past.has(from)) ? new Set([...before.past, before.now, from]) : new Set([from]);
  past.delete(to);
  saved.set(id, { past, now: to });
  const draft = readEditDraft(id);
  if (!draft) return;
  if (draft.text.trim() === to) dropEditDraft(id);
  else writeEditDraft({ ...draft, base: currentBase(id, draft.base) });
}
