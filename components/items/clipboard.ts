// 클립보드 복사. 값이 네트워크 응답을 기다려야 할 때(공유 링크 만들기)도 Safari 에서 동작하도록
// ClipboardItem 에 Promise 를 넘긴다 — Safari 는 사용자 동작 직후가 아니면 writeText 를 거부한다.

function legacyCopy(text: string): boolean {
  const el = document.createElement("textarea");
  el.value = text;
  el.setAttribute("readonly", "");
  el.style.position = "fixed";
  el.style.opacity = "0";
  document.body.appendChild(el);
  el.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  el.remove();
  return ok;
}

export async function copyText(text: string | Promise<string>): Promise<boolean> {
  try {
    if (typeof text === "string") {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
      return legacyCopy(text);
    }
    if (navigator.clipboard?.write && typeof ClipboardItem !== "undefined") {
      const blob = text.then((t) => new Blob([t], { type: "text/plain" }));
      await navigator.clipboard.write([new ClipboardItem({ "text/plain": blob })]);
      return true;
    }
    return legacyCopy(await text);
  } catch {
    // HTTPS 가 아니거나 권한이 없을 때
    try {
      return legacyCopy(await text);
    } catch {
      return false;
    }
  }
}
