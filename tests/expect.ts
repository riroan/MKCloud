// node:assert 위의 아주 작은 expect 스타일 헬퍼 (별도 테스트 프레임워크 의존성 없이).
import assert from "node:assert/strict";

function matches(actual: unknown, expected: unknown): boolean {
  if (expected !== null && typeof expected === "object") {
    if (actual === null || typeof actual !== "object") return false;
    return Object.entries(expected).every(([k, v]) =>
      matches((actual as Record<string, unknown>)[k], v),
    );
  }
  return Object.is(actual, expected);
}

export function expect<T>(actual: T) {
  return {
    toBe: (expected: T) => assert.equal(actual, expected),
    toEqual: (expected: unknown) => assert.deepEqual(actual, expected),
    toBeNull: () => assert.equal(actual, null),
    toContain: (part: string) => assert.ok(String(actual).includes(part), `${actual} ∋ ${part}`),
    toHaveLength: (n: number) => assert.equal((actual as { length: number }).length, n),
    toBeGreaterThan: (n: number) => assert.ok((actual as number) > n, `${actual} > ${n}`),
    toBeLessThan: (n: number) => assert.ok((actual as number) < n, `${actual} < ${n}`),
    toMatchObject: (expected: object) =>
      assert.ok(matches(actual, expected), `${JSON.stringify(actual)} ⊇ ${JSON.stringify(expected)}`),
  };
}
