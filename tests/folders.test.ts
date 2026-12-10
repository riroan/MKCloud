import { test } from "node:test";
import { expect } from "./expect";
import { descendantIds, flattenTree, folderPathLabel, folderTrail, type FolderItem } from "../lib/folders";

const folders: FolderItem[] = [
  { id: 1, name: "사진", parentId: null },
  { id: 2, name: "여행", parentId: 1 },
  { id: 3, name: "도쿄", parentId: 2 },
  { id: 4, name: "문서", parentId: null },
  { id: 5, name: "가족", parentId: 1 },
];

test("folderTrail: 최상위부터 경로", () => {
  expect(folderTrail(folders, 3).map((f) => f.id)).toEqual([1, 2, 3]);
  expect(folderTrail(folders, null)).toEqual([]);
  expect(folderTrail(folders, 99)).toEqual([]);
  expect(folderPathLabel(folders, 3)).toBe("사진 / 여행 / 도쿄");
  expect(folderPathLabel(folders, null)).toBe("");
});

test("descendantIds: 자기 자신과 아래 폴더 전부", () => {
  expect(descendantIds(folders, 1).sort()).toEqual([1, 2, 3, 5]);
  expect(descendantIds(folders, 4)).toEqual([4]);
});

test("flattenTree: 이름순, 깊이 포함", () => {
  expect(flattenTree(folders).map((f) => `${f.depth}:${f.name}`)).toEqual(["0:문서", "0:사진", "1:가족", "1:여행", "2:도쿄"]);
});

test("순환 참조가 있어도 멈춘다", () => {
  const loop: FolderItem[] = [
    { id: 1, name: "a", parentId: 2 },
    { id: 2, name: "b", parentId: 1 },
  ];
  expect(folderTrail(loop, 1)).toHaveLength(2);
  expect(descendantIds(loop, 1).sort()).toEqual([1, 2]);
});
