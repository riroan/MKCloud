import { test } from "node:test";
import { expect } from "./expect";
import { fileKind, inlineType, previewKind } from "../lib/file-kind";
import { dayKey, dayLabel, formatBytes, splitLinks, timeLabel } from "../lib/format";
import { cleanName, contentDisposition } from "../lib/names";
import { parseRange } from "../lib/range";

test("formatBytes: 단위와 자릿수", () => {
  expect(formatBytes(0)).toBe("0 B");
  expect(formatBytes(290)).toBe("290 B");
  expect(formatBytes(1536)).toBe("1.5 KB");
  expect(formatBytes(1024 * 1024)).toBe("1 MB");
  expect(formatBytes(150 * 1024 * 1024)).toBe("150 MB");
  expect(formatBytes(10 * 1024 ** 3)).toBe("10 GB");
});

test("날짜 표시는 Asia/Seoul 기준", () => {
  // UTC 15:30 = 서울 다음 날 00:30
  expect(dayKey("2026-12-10T15:30:00Z")).toBe("2026-12-11");
  expect(timeLabel("2026-12-10T15:30:00Z")).toBe("00:30");
  const now = new Date("2026-12-11T03:00:00Z");
  expect(dayLabel("2026-12-10T15:30:00Z", now)).toBe("오늘");
  expect(dayLabel("2026-12-10T03:00:00Z", now)).toBe("어제");
  expect(dayLabel("2023-03-02T03:00:00Z", now)).toContain("2023");
});

test("splitLinks: 주소만 링크로, 문장 끝 구두점 제외", () => {
  expect(splitLinks("그냥 글")).toEqual([{ type: "text", value: "그냥 글" }]);
  expect(splitLinks("봐 https://a.com/x?y=1. 끝")).toEqual([
    { type: "text", value: "봐 " },
    { type: "link", value: "https://a.com/x?y=1" },
    { type: "text", value: ". 끝" },
  ]);
  // javascript: 같은 건 링크가 아님
  expect(splitLinks("javascript:alert(1)")).toHaveLength(1);
});

test("cleanName: 경로·제어문자 제거", () => {
  expect(cleanName("a.txt")).toBe("a.txt");
  expect(cleanName("../../etc/passwd")).toBe("passwd");
  expect(cleanName("C:\\Users\\me\\사진.png")).toBe("사진.png");
  expect(cleanName("a\u0000b\n.txt")).toBe("ab.txt");
  expect(cleanName("..")).toBeNull();
  expect(cleanName("   ")).toBeNull();
  expect(cleanName(null)).toBeNull();
  const long = cleanName("가".repeat(300) + ".png")!;
  expect(long.length).toBe(255);
  expect(long.endsWith(".png")).toBe(true);
});

test("contentDisposition: 한글 이름과 따옴표", () => {
  const v = contentDisposition("attachment", '보고서 "최종".pdf');
  expect(v).toContain('filename="___ ____.pdf"');
  expect(v).toContain("filename*=UTF-8''%EB%B3%B4%EA%B3%A0%EC%84%9C%20%22%EC%B5%9C%EC%A2%85%22.pdf");
});

test("파일 종류와 inline 허용 형식", () => {
  expect(fileKind("IMG_0001.JPG")).toBe("image");
  expect(fileKind("clip.mov")).toBe("video");
  expect(fileKind("a.tar.gz")).toBe("archive");
  expect(fileKind("noext")).toBe("other");
  // 스크립트가 실행될 수 있는 형식은 inline 금지 (항상 내려받기)
  expect(inlineType("x.html")).toBeNull();
  expect(inlineType("x.svg")).toBeNull();
  expect(inlineType("x.PNG")).toBe("image/png");
  expect(previewKind("x.mp4")).toBe("video");
  expect(previewKind("x.pdf")).toBe("tab");
  expect(previewKind("x.zip")).toBeNull();
});

test("parseRange", () => {
  expect(parseRange(null, 100)).toBeNull();
  expect(parseRange("bytes=0-9", 100)).toEqual({ start: 0, end: 9 });
  expect(parseRange("bytes=90-", 100)).toEqual({ start: 90, end: 99 });
  expect(parseRange("bytes=-10", 100)).toEqual({ start: 90, end: 99 });
  expect(parseRange("bytes=50-500", 100)).toEqual({ start: 50, end: 99 });
  expect(parseRange("bytes=100-", 100)).toBe("unsatisfiable");
  expect(parseRange("bytes=5-2", 100)).toBe("unsatisfiable");
  expect(parseRange("bytes=0-1,5-6", 100)).toBeNull();
  expect(parseRange("bytes=0-", 0)).toBe("unsatisfiable");
});

test("numberedName: 겹치면 확장자 앞에 번호", async () => {
  const { numberedName } = await import("../lib/names");
  expect(numberedName("a.txt", new Set())).toBe("a.txt");
  expect(numberedName("a.txt", new Set(["a.txt"]))).toBe("a (1).txt");
  expect(numberedName("a.txt", new Set(["a.txt", "a (1).txt"]))).toBe("a (2).txt");
  expect(numberedName("메모", new Set(["메모"]))).toBe("메모 (1)");
});

test("HEIC 는 미리보기는 되지만 inline 원본은 아님", async () => {
  const { isHeic } = await import("../lib/file-kind");
  expect(isHeic("IMG_1234.HEIC")).toBe(true);
  expect(isHeic("a.jpg")).toBe(false);
  expect(fileKind("IMG_1234.HEIC")).toBe("image");
  expect(previewKind("IMG_1234.heic")).toBe("image");
  expect(inlineType("IMG_1234.heic")).toBeNull();
});
