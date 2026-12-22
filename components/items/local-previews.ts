// 이 화면에서 방금 올린 사진의 원본(기기 안에 있는 파일) 주소. 서버 썸네일이 뜰 때까지 같은 자리에 깔아 두면
// 올리는 중 → 올라간 뒤로 바뀔 때 깜빡이지 않는다. 다 뜨면 지워 메모리를 돌려준다.
const urls = new Map<number, string>();

export const localPreview = (id: number): string | undefined => urls.get(id);

export function keepLocalPreview(id: number, url: string) {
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
