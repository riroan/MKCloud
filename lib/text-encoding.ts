/**
 * 글 파일의 글자 방식. 윈도우에서 만든 한글 txt·csv 는 아직 CP949(=브라우저의 euc-kr) 가 흔해서 UTF-8 로만 읽으면 다 깨진다.
 * 앞부분만 잘라 줘도 된다 (끝에서 글자가 잘린 건 봐준다).
 */
export function textEncoding(bytes: Uint8Array): "utf-8" | "utf-16le" | "utf-16be" | "euc-kr" {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return "utf-16le";
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return "utf-16be";
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(bytes, { stream: true });
    return "utf-8";
  } catch {
    // 한글로 읽어도 깨지는 게 많으면 한글 파일이 아니다
    const broken = (as: string) => new TextDecoder(as).decode(bytes, { stream: true }).split("\ufffd").length - 1;
    return broken("euc-kr") * 4 <= broken("utf-8") ? "euc-kr" : "utf-8";
  }
}

export const decodeText = (bytes: Uint8Array) => new TextDecoder(textEncoding(bytes)).decode(bytes);
