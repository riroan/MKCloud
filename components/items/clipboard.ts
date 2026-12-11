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

/** 사진을 클립보드에 — 브라우저가 받아 주는 그림 형식은 PNG 뿐이라 PNG 로 바꿔 넣는다 */
export async function copyImage(url: string): Promise<boolean> {
  try {
    // 사파리는 클릭 직후에 write 를 불러야 해서, 내용은 Promise 로 넘긴다
    const png = fetch(url)
      .then((r) => r.blob())
      .then(createImageBitmap)
      .then((bitmap) => {
        const canvas = document.createElement("canvas");
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
        return new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("toBlob"))), "image/png"));
      });
    await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
    return true;
  } catch {
    return false;
  }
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
