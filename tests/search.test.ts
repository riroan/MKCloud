import { test } from "node:test";
import { searchTerms, searchWhere, splitMatches } from "../lib/search";
import { expect } from "./expect";

test("검색어를 단어로 나눈다", () => {
  expect(searchTerms("  회의  12월 회의 ").join("|")).toBe("회의|12월");
  expect(searchTerms("회의".normalize("NFD")).join()).toBe("회의");
  expect(searchTerms(undefined).length).toBe(0);
  expect(searchWhere("").AND.length).toBe(0);
});

test("_ % \\ 는 글자 그대로 찾는다", () => {
  expect(searchWhere("IMG_1 100% a\\b").AND.map((t) => t.OR[0].name?.contains).join(" ")).toBe("IMG\\_1 100\\% a\\\\b");
});

test("맞는 부분을 모두 나눈다", () => {
  expect(splitMatches("12월 회의록", "회의 12월").join("|")).toBe("|12월| |회의|록");
  expect(splitMatches("IMG_1.JPG", "img .").join("|")).toBe("|IMG|_1|.|JPG");
  expect(splitMatches("가나다 가나", "가 가나").join("|")).toBe("|가나|다 |가나|"); // 긴 쪽부터
  expect(splitMatches("그대로", "").join("|")).toBe("그대로");
});
