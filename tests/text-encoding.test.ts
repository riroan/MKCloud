import { test } from "node:test";
import { decodeText, textEncoding } from "../lib/text-encoding";
import { expect } from "./expect";

const utf8 = (s: string) => new TextEncoder().encode(s);

test("글 파일의 글자 방식을 알아본다", () => {
  // "안녕,한글" 을 윈도우 메모장이 CP949 로 저장한 것
  const cp949 = new Uint8Array([0xbe, 0xc8, 0xb3, 0xe7, 0x2c, 0xc7, 0xd1, 0xb1, 0xdb]);
  expect(decodeText(cp949)).toBe("안녕,한글");
  expect(textEncoding(cp949.slice(0, -1))).toBe("euc-kr"); // 글자 가운데서 잘려도
  expect(textEncoding(new Uint8Array([...cp949, 0x8c, 0x63, 0x94, 0xee]))).toBe("euc-kr"); // "똠뷁" — CP949 에만 있는 글자 (Node 는 못 읽지만 브라우저는 읽는다)
  // 한글 없이 기호만 있는 표 — "84㎡", "→①", "ㅋㅋ"
  expect(decodeText(new Uint8Array([0x38, 0x34, 0xa7, 0xb3]))).toBe("84㎡");
  expect(decodeText(new Uint8Array([0xa1, 0xe6, 0xa8, 0xe7]))).toBe("→①");
  expect(decodeText(new Uint8Array([0xa4, 0xbb, 0xa4, 0xbb]))).toBe("ㅋㅋ");
  // it’s “ok” — 영어 윈도우에서 만든 것
  expect(decodeText(new Uint8Array([0x69, 0x74, 0x92, 0x73, 0x20, 0x93, 0x6f, 0x6b, 0x94]))).toBe("it’s “ok”");
  expect(decodeText(utf8("안녕 hello"))).toBe("안녕 hello");
  expect(textEncoding(utf8("안녕").slice(0, -1))).toBe("utf-8");
  expect(decodeText(new Uint8Array([0xef, 0xbb, 0xbf, 0x41]))).toBe("A"); // BOM 은 뺀다
  expect(decodeText(new Uint8Array([0xff, 0xfe, 0x48, 0xc5]))).toBe("안"); // 윈도우 "유니코드"
  expect(decodeText(new Uint8Array())).toBe("");
  expect(textEncoding(new Uint8Array(1000).map((_, i) => (i * 91 + 0x80) % 256))).toBe("utf-8"); // 글이 아닌 것
});
