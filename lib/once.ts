// 같은 요청이 다시 와도 한 번만 처리한다 — 저장은 됐는데 응답이 끊기면 보낸 쪽은 실패로 알고 다시 보낸다.
// 서버가 하나뿐이라 메모리에 둔다 (다시 띄우면 잊는다).

const MAX = 500;

export function createOnce<T>(max = MAX) {
  const done = new Map<string, Promise<T>>();
  return (key: string, work: () => Promise<T>): Promise<T> => {
    const known = done.get(key);
    if (known) return known;
    const job = work();
    done.set(key, job);
    // 실패한 건 기억하지 않는다 — 다시 보내면 다시 해본다
    job.catch(() => done.delete(key));
    if (done.size > max) done.delete(done.keys().next().value!);
    return job;
  };
}
