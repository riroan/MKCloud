// 이 기기에서 올리는 사진의 미리보기. 원본을 그대로 <img> 에 넣으면 장마다 수천만 화소를 펼쳐
// 여러 장일 때 화면이 멈추고 폰에서는 메모리가 모자란다 → 작은 그림을 한 장씩 차례로 만들어 쓴다.
const WIDTH = 640;

const jobs = new Map<File, Promise<string | null>>();
let last: Promise<unknown> = Promise.resolve();

async function shrink(file: File): Promise<string | null> {
  try {
    const bitmap = await createImageBitmap(file, { resizeWidth: WIDTH, resizeQuality: "medium" });
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
    bitmap.close();
    // 투명한 그림은 PNG 로 — JPEG 면 배경이 까맣게 된다
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, file.type === "image/png" ? "image/png" : "image/jpeg", 0.8));
    // 캔버스 메모리를 바로 돌려준다 (사파리는 늦게 치운다)
    canvas.width = canvas.height = 0;
    return blob && URL.createObjectURL(blob);
  } catch {
    return null; // 브라우저가 못 여는 형식 — 화면은 아이콘으로
  }
}

export function uploadPreview(file: File): Promise<string | null> {
  let job = jobs.get(file);
  if (!job) {
    // 차례를 기다리는 사이 취소됐거나 다 올라갔으면 만들지 않는다
    job = last.then(() => (jobs.has(file) ? shrink(file) : null));
    jobs.set(file, job);
    last = job;
  }
  return job;
}

/** 올리기가 끝났다. itemId 가 있으면 그 말풍선이 미리보기를 이어서 쓰고, 없으면(취소·중복) 치운다. */
export function releaseUploadPreview(file: File, itemId?: number) {
  const job = jobs.get(file);
  if (!job) return;
  jobs.delete(file);
  void job.then((url) => {
    if (!url) return;
    if (itemId === undefined) URL.revokeObjectURL(url);
    else keep(itemId, url);
  });
}

// ─── 다 올라간 뒤: 서버 썸네일이 뜰 때까지 같은 자리에 깔아 두면 깜빡이지 않는다 ───
const urls = new Map<number, string>();

export const localPreview = (id: number): string | undefined => urls.get(id);

function keep(id: number, url: string) {
  urls.set(id, url);
  // 화면에 안 나온 채로 남지 않게
  setTimeout(() => dropLocalPreview(id), 60_000);
}

export function dropLocalPreview(id: number) {
  const url = urls.get(id);
  if (!url) return;
  urls.delete(id);
  URL.revokeObjectURL(url);
}
