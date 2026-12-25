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

/** ⌘C 를 글자 고르기 없이 눌렀는지 — 고른 글자가 있거나 쓰던 글이 있으면 원래 하던 대로 둔다 */
export function isBareCopy(e: KeyboardEvent): boolean {
  // 한글 입력 상태에서는 key 가 "ㅊ" 로 올 수 있다 (라틴 글자면 자판 배열을 따른다)
  const c = e.key.toLowerCase() === "c" || (e.code === "KeyC" && !/^[a-z]$/i.test(e.key));
  if (!c || !(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.repeat) return false;
  if (!window.getSelection()?.isCollapsed) return false;
  const field = (e.target as Element).closest?.<HTMLInputElement>("input:not([type=checkbox]), textarea");
  if (field && field.value !== "") return false;
  return !document.querySelector('[role="dialog"], [role="menu"]');
}

/** 사진을 클립보드에 — 브라우저가 받아 주는 그림 형식은 PNG 뿐이라 PNG 로 바꿔 넣는다 */
export async function copyImage(url: string | Promise<string>): Promise<boolean> {
  try {
    // 사파리는 클릭 직후에 write 를 불러야 해서, 내용은 Promise 로 넘긴다
    const png = Promise.resolve(url)
      .then((u) => fetch(u))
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
      blob.catch(() => {}); // 복사가 먼저 거절되면 아무도 이 실패를 받지 않는다 — 아래에서 text 로 다시 안다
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

/** 붙여넣기 버튼을 쓸 수 있는지 (HTTPS 이고 읽기를 지원) */
export const canPaste = () => typeof navigator !== "undefined" && typeof navigator.clipboard?.read === "function";

/**
 * 복사해 둔 것을 읽는다 — 그림은 파일로, 없으면 글. 아이폰은 글 칸에 그림 붙여넣기가 안 뜨므로 버튼으로 받는다.
 * 허락하지 않았으면 null (아이폰은 "붙여넣기" 풍선을 눌러야 허락된다)
 */
export async function readClipboard(): Promise<{ files: File[]; text: string } | null> {
  let items: ClipboardItems;
  try {
    items = await navigator.clipboard.read();
  } catch {
    return null;
  }
  const files: File[] = [];
  const texts: string[] = [];
  for (const item of items) {
    const image = item.types.find((t) => t.startsWith("image/") && t !== "image/svg+xml");
    const text = ["text/plain", "text/uri-list"].find((t) => item.types.includes(t));
    try {
      if (image) files.push(new File([await item.getType(image)], `image.${image.slice(6).replace("jpeg", "jpg")}`, { type: image }));
      else if (text) texts.push(await (await item.getType(text)).text());
    } catch {
      // 이 항목만 못 읽음
    }
  }
  return { files, text: texts.join("\n") };
}
