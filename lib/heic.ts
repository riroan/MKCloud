// 아이폰 원본 사진(HEIC)을 픽셀로 푼다. 1200만 화소 한 장에 몇 초씩 걸리는 순수 계산이라, 서버 본체에서 하면
// 그동안 모든 요청이 멈춘다 → 별도 스레드에서. 푼 픽셀은 복사 없이 넘겨받아 sharp 가 바로 줄인다.
import { Worker } from "node:worker_threads";

export type Pixels = { width: number; height: number; data: Uint8Array };

// 문자열로 실행한다 — 파일로 두면 번들러가 경로를 바꿔 실행할 때 못 찾는다.
// heic-decode 는 여기서만 쓰여 번들러가 모르므로 next.config 의 outputFileTracingIncludes 로 이미지에 넣는다.
const CODE = `
const { parentPort, workerData } = require("node:worker_threads");
require("heic-decode")({ buffer: workerData }).then(({ width, height, data }) => {
  const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  parentPort.postMessage({ width, height, data: bytes }, [bytes.buffer]);
});
`;

// 한 장에 수백 MB 를 쓸 수 있어 한 번에 하나씩
let last: Promise<unknown> = Promise.resolve();

export function decodeHeic(buffer: Uint8Array<ArrayBuffer>): Promise<Pixels> {
  const job = last.then(
    () =>
      new Promise<Pixels>((resolve, reject) => {
        const worker = new Worker(CODE, { eval: true, workerData: buffer });
        worker.once("message", (pixels: Pixels) => {
          resolve(pixels);
          void worker.terminate();
        });
        worker.once("error", reject);
        worker.once("exit", () => reject(new Error("heic worker exited")));
      }),
  );
  last = job.catch(() => {});
  return job;
}
