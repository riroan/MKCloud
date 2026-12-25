import { test } from "node:test";
import { expect } from "./expect";
import { fileKind, inlineType, previewKind } from "../lib/file-kind";
import { clock, dayKey, dayLabel, formatBytes, formatEta, asSeoulClock, groupByDay, quoted, splitLinks, timeLabel } from "../lib/format";
import { byName } from "../lib/folders";
import { cut, missingExtension, withExtension, cleanName, contentDisposition } from "../lib/names";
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
  expect(previewKind("x.pdf")).toBe("pdf");
  // 글·코드는 앱 안에서 글자로 보여준다 (HTML 도 실행하지 않고 글자로만)
  expect(previewKind("x.md")).toBe("text");
  expect(previewKind("x.py")).toBe("text");
  expect(previewKind("x.html")).toBe("text");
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

test("formatEta", () => {
  expect(formatEta(4.2)).toBe("5초");
  expect(formatEta(59)).toBe("59초");
  expect(formatEta(61)).toBe("2분");
  expect(formatEta(3600)).toBe("1시간");
  expect(formatEta(3600 + 125)).toBe("1시간 3분");
});

test("groupByDay: 서울 날짜로 묶고 순서는 그대로", () => {
  const days = groupByDay([
    { createdAt: "2026-03-01T14:59:00Z" }, // 서울 3/1 23:59
    { createdAt: "2026-03-01T15:00:00Z" }, // 서울 3/2 00:00
    { createdAt: "2026-03-02T03:00:00Z" },
  ]);
  expect(days.map((d) => `${d.key}:${d.items.length}`).join()).toBe("2026-03-01:1,2026-03-02:2");
  expect(groupByDay([]).length).toBe(0);
});

test("batchPhotos: 같은 기기에서 2분 안에 이어 보낸 사진만 묶는다", async () => {
  const { batchPhotos } = await import("../lib/chat-runs");
  const at = (min: number) => new Date(Date.UTC(2026, 0, 1, 0, min)).toISOString();
  const item = (id: number, kind: string, device: string, min: number) => ({ id, kind, device, createdAt: at(min) }) as never;
  const runs = batchPhotos([
    item(1, "image", "mobile", 0),
    item(2, "image", "mobile", 1),
    item(3, "image", "desktop", 1), // 다른 기기
    item(4, "image", "desktop", 9), // 너무 늦게
    item(5, "note", "desktop", 9),
    item(6, "image", "desktop", 9),
  ]);
  expect(runs.map((r) => r.map((i: { id: number }) => i.id).join("+")).join()).toBe("1+2,3,4,5,6");
});

test("scopeAllows: 보내기만은 API 불가, 읽기는 GET 만, 전체는 다", async () => {
  const { scopeAllows } = await import("../lib/scopes");
  expect(scopeAllows("upload", "GET")).toBe(false);
  expect(scopeAllows("read", "GET")).toBe(true);
  expect(scopeAllows("read", "HEAD")).toBe(true);
  expect(scopeAllows("read", "POST")).toBe(false);
  expect(scopeAllows("read", "DELETE")).toBe(false);
  expect(scopeAllows("full", "DELETE")).toBe(true);
  expect(scopeAllows("bogus", "GET")).toBe(false);
});

test("soleLink: 주소만 있는 글", async () => {
  const { soleLink } = await import("../lib/format");
  expect(soleLink(" https://www.example.com/a/b?q=1 \n")).toEqual({ href: "https://www.example.com/a/b?q=1", host: "example.com", path: "/a/b?q=1" });
  expect(soleLink("https://ko.wikipedia.org/wiki/%EC%84%9C%EC%9A%B8")!.path).toBe("/wiki/서울");
  expect(soleLink("https://example.com/%E0%A4%A")!.path).toBe("/%E0%A4%A");
  expect(soleLink("봐 https://example.com")).toBeNull();
  expect(soleLink("javascript:alert(1)")).toBeNull();
});

test("sameItem: 내용이 같으면 같은 항목", async () => {
  const { sameItem, sameItemProps } = await import("../lib/same-item");
  const item = { id: 1, name: "a", starred: false } as never as import("../lib/files").FileItem;
  expect(sameItem(item, { ...item })).toBe(true);
  expect(sameItem(item, { ...item, starred: true })).toBe(false);
  const f = () => {};
  expect(sameItemProps({ item, f }, { item: { ...item }, f })).toBe(true);
  expect(sameItemProps({ item, f }, { item, f: () => {} })).toBe(false);
});

test("clock: 분:초, 한 시간이 넘으면 시:분:초", () => {
  expect([clock(8), clock(75), clock(600), clock(3675)]).toEqual(["0:08", "1:15", "10:00", "1:01:15"]);
});

test("새 이름에 확장자를 빠뜨리면 원래 것을 알려준다", () => {
  expect(missingExtension("사진.jpg", "여행")).toBe(".jpg");
  expect(missingExtension("보고서.pdf", "보고서 v1.2")).toBe(".pdf");
  expect(missingExtension("보고서.pdf", "보고서 v1.2 최종")).toBe(".pdf");
  expect(missingExtension("영상.MP4", "a.b")).toBe("");
  expect(missingExtension("사진.jpg", "사진.png")).toBe("");
  expect(missingExtension("회의 2026.12", "회의")).toBe("");
  expect(missingExtension("README", "읽어줘")).toBe("");
  expect(missingExtension("사진.jpg", "")).toBe("");
});

test("확장자를 붙인 이름 — 빈 이름은 막고 길이를 넘지 않는다", () => {
  expect(missingExtension("묶음.tar.gz", "백업")).toBe(".tar.gz");
  expect(withExtension("여행", ".jpg")).toBe("여행.jpg");
  expect(withExtension("여행.", ".jpg")).toBe("여행.jpg");
  expect(withExtension("...", ".jpg")).toBe("");
  expect(withExtension("..", "")).toBe("");
  expect(withExtension("", "")).toBe("");
  expect(withExtension("가".repeat(253), ".jpg").length).toBe(255);
});

test("quoted: 받침에 맞는 조사", () => {
  expect(quoted("사진", "을", "를")).toBe('"사진"을');
  expect(quoted("메모", "을", "를")).toBe('"메모"를');
  expect(quoted("사진".normalize("NFD"), "을", "를")).toContain('"을');
  expect(quoted("a.pdf", "은", "는")).toBe('"a.pdf"는');
  expect(quoted("v1.8", "은", "는")).toBe('"v1.8"은');
  expect(quoted("", "을", "를")).toBe('""를');
});

test("asSeoulClock: 어느 시간대 서버에서도 시계가 서울을 가리킨다", () => {
  const d = asSeoulClock(new Date("2026-12-10T15:30:00Z"));
  expect([d.getDate(), d.getHours(), d.getMinutes()]).toEqual([11, 0, 30]);
});

test("cut: 이모지를 반으로 자르지 않는다", () => {
  expect(cut("ab😀", 3)).toBe("ab");
  expect(cut("ab😀", 4)).toBe("ab😀");
});

test("byName: 숫자는 크기 순", () => {
  expect(["사진 10", "사진 2", "가"].sort(byName)).toEqual(["가", "사진 2", "사진 10"]);
});
