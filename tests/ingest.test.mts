// 등록이 실패해도 올린 본문이 사라지지 않는지 — DB 를 흉내 내 일부러 실패시킨다
import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rename, utimes, writeFile, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, test } from "node:test";

type Row = Record<string, unknown> & { id: number; storeName: string; deletedAt: Date | null };
let rows: Row[] = [];
let folders: number[] = [];
let onCreate: () => void = () => {};
let afterCreate: () => void = () => {};
let onFind: () => void = () => {};
const matches = (row: Row, where: Record<string, unknown>) =>
  Object.entries(where).every(([k, v]) => (typeof v === "object" && v !== null ? true : row[k] === v));
(globalThis as Record<string, unknown>).prisma = {
  folder: { findFirst: async ({ where }: { where: { id: number } }) => (folders.includes(where.id) ? { id: where.id } : null) },
  user: { findUniqueOrThrow: async () => ({ capacity: BigInt(1e9) }) },
  file: {
    aggregate: async () => ({ _sum: { size: BigInt(0) } }),
    findMany: async () => [],
    deleteMany: async () => ({}),
    findFirst: async ({ where }: { where: Record<string, unknown> }) => {
      onFind();
      return rows.find((r) => matches(r, where)) ?? null;
    },
    findUniqueOrThrow: async ({ where }: { where: { id: number } }) => rows.find((r) => r.id === where.id)!,
    update: async ({ where, data }: { where: { id: number }; data: object }) => Object.assign(rows.find((r) => r.id === where.id)!, data),
    create: async ({ data }: { data: object }) => {
      onCreate();
      const row = { id: rows.length + 1, text: null, sharePassword: null, shareExpiresAt: null, createdAt: new Date(), deletedAt: null, ...data } as unknown as Row;
      rows.push(row);
      afterCreate();
      return row;
    },
  },
};

const root = await mkdtemp(path.join(tmpdir(), "mkcloud-"));
process.env.STORAGE_DIR = root;
const { ingestStream, recoverPlaced, registered, registerStored } = await import("@/lib/ingest");
const { appendChunk, createPartial, hashPartial, partialInfo, sweepPartials } = await import("@/lib/partial");
const { storagePath, partialPath } = await import("@/lib/storage");

const bytes = (text: string) => new Blob([text]).stream();
const meta = { name: "a.txt", mime: "text/plain", device: "desktop", folderId: null as number | null };
const read = (file: string) => readFile(file, "utf8").catch(() => null);
const fail = () => {
  throw new Error("DB 끊김");
};

beforeEach(() => {
  rows = [];
  folders = [];
  onCreate = afterCreate = onFind = () => {};
});

async function chunked(text: string, folderId: number | null = null) {
  const size = Buffer.byteLength(text);
  const id = await createPartial(1, { ...meta, folderId, size });
  await appendChunk(1, id, bytes(text), 0, size);
  const register = async () =>
    registerStored({ userId: 1, bodyId: id, storeName: id, ...meta, folderId, size, hash: await hashPartial(1, id) });
  return { id, register };
}

test("조각 업로드: 등록하다 DB 가 끊겨도 받은 것이 남아 등록만 다시 하면 된다", async () => {
  const { id, register } = await chunked("큰 파일");
  onCreate = fail;
  await assert.rejects(register());
  assert.equal(await read(storagePath(1, id)), null);
  assert.ok((await partialInfo(1, id))!.offset > 0);
  onCreate = () => {};
  assert.equal((await register()).duplicate, false);
  assert.ok(await read(storagePath(1, id)));
});

test("등록은 됐는데 DB 의 답만 끊기면 성공으로 보고 본문도 제자리에", async () => {
  const { id, register } = await chunked("answer lost");
  afterCreate = fail;
  assert.equal((await register()).item.id, 1);
  assert.equal(await read(storagePath(1, id)), "answer lost");
});

test("답도 끊기고 확인도 못 했으면, 다시 물었을 때 본문을 채운다", async () => {
  const { id } = await chunked("heal me");
  rows.push({ id: 7, storeName: id, userId: 1, text: null, size: BigInt(7), createdAt: new Date(), deletedAt: null });
  assert.equal((await registered(1, id, id))!.id, 7);
  assert.equal(await read(storagePath(1, id)), "heal me");
});

test("올리는 사이 폴더가 없어지면 폴더 밖에 담는다", async () => {
  const { register } = await chunked("folder gone", 5);
  assert.equal((await register()).item.folderId, null);
});

test("같은 내용이 있는데 그 본문이 사라졌으면 새로 받은 것으로 채운다", async () => {
  const first = await ingestStream(1, bytes("same"), meta);
  const body = storagePath(1, rows[0].storeName);
  await (await import("node:fs/promises")).rm(body);
  const again = await ingestStream(1, bytes("same"), meta);
  assert.deepEqual([again.duplicate, again.item.id], [true, first.item.id]);
  assert.equal(await read(body), "same");
});

test("한 번에 올리기: 실패하면 남기지 않고, 성공하면 임시 자리가 비어 있다", async () => {
  const left = async () => (await readdir(path.join(root, "1", "partial"))).length;
  const before = await left();
  onCreate = fail;
  await assert.rejects(ingestStream(1, bytes("x1"), meta));
  onCreate = () => {};
  await ingestStream(1, bytes("x2"), meta);
  assert.equal(await left(), before);
});

test("같은 조각이 겹쳐 와도 내용이 망가지지 않는다", async () => {
  const text = "0123456789".repeat(20_000);
  const id = await createPartial(1, { ...meta, size: text.length });
  const slow = () =>
    new ReadableStream<Uint8Array>({
      async start(c) {
        for (let i = 0; i < text.length; i += 20_000) {
          c.enqueue(new TextEncoder().encode(text.slice(i, i + 20_000)));
          await new Promise((r) => setTimeout(r, 2));
        }
        c.close();
      },
    });
  await Promise.all([appendChunk(1, id, slow(), 0, text.length), appendChunk(1, id, slow(), 0, text.length)]);
  assert.equal(await read(partialPath(1, id)), text);
});

test("오래 올리는 중인 것은 치우지 않고, 방치된 것은 메타데이터까지 치운다", async () => {
  const old = new Date(Date.now() - 4 * 86_400_000);
  const busy = await createPartial(1, { ...meta, size: 9 });
  await utimes(`${partialPath(1, busy)}.json`, old, old);
  const dead = await createPartial(1, { ...meta, size: 9 });
  await utimes(partialPath(1, dead), old, old);
  await writeFile(`${partialPath(1, dead)}.json`, "{}");
  await sweepPartials(1);
  assert.ok(await partialInfo(1, busy));
  await assert.rejects(stat(partialPath(1, dead)));
  await assert.rejects(stat(`${partialPath(1, dead)}.json`));
});

test("한 번에 올리기: 등록됐는지 끝내 모르면 본문을 지우지 않는다", async () => {
  afterCreate = () => {
    onFind = fail;
    fail();
  };
  await assert.rejects(ingestStream(1, bytes("소중한 것"), meta));
  assert.equal(rows.length, 1);
  assert.equal(await read(storagePath(1, rows[0].storeName)), "소중한 것");
});

test("제자리로 옮긴 직후 서버가 꺼졌으면 등록만 다시 할 수 있다", async () => {
  const { id, register } = await chunked("거의 다 됐는데");
  await rename(partialPath(1, id), storagePath(1, id));
  assert.equal(await partialInfo(1, id), null);
  assert.equal(await recoverPlaced(1, id, 1), false); // 크기가 다르면 건드리지 않는다
  assert.equal(await recoverPlaced(1, id, Buffer.byteLength("거의 다 됐는데")), true);
  await register();
  assert.equal(await read(storagePath(1, id)), "거의 다 됐는데");
});
