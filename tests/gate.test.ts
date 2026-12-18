import { describe, it } from "node:test";
import { expect } from "./expect";
import { isSafeInternalPath, pickGateUser } from "@/lib/gate";

describe("pickGateUser", () => {
  const me = { id: 1, email: "Trip@Example.com" };
  const other = { id: 2, email: "other@example.com" };

  it("같은 이메일(대소문자 무시)이면 그 계정", () => {
    expect(pickGateUser([other, me], " trip@example.com ")).toEqual(me);
  });
  it("이메일이 달라도 계정이 하나뿐이면 그 계정", () => {
    expect(pickGateUser([me], "google@example.com")).toEqual(me);
  });
  it("계정이 여럿이고 이메일이 없으면 못 고름", () => {
    expect(pickGateUser([me, other], "google@example.com")).toBe(null);
  });
  it("입구 헤더가 비었으면 아무도 아님", () => {
    expect(pickGateUser([me], "  ")).toBe(null);
  });
});

describe("isSafeInternalPath", () => {
  it("내부 경로만", () => {
    expect(isSafeInternalPath("/files?folder=3")).toBe(true);
    for (const bad of [undefined, "", "https://evil.com", "//evil.com", "/\\evil.com", "/a\nb"]) {
      expect(isSafeInternalPath(bad)).toBe(false);
    }
  });
});
