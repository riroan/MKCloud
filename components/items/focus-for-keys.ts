/** ↑↓·PageDown 으로 바로 읽어 내려가게 (ref 로 쓴다). 버튼 등 다른 데에 포커스가 있으면 그대로 둔다 */
export const focusForKeys = (el: HTMLElement | null) => {
  const now = document.activeElement;
  if (now === document.body || now?.getAttribute("role") === "dialog") el?.focus({ preventScroll: true });
};
