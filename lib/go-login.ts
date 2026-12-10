// 세션이 끊긴 걸 알았을 때(API 가 401) 로그인 화면으로. 클라이언트 상태를 버리도록 전체 새로고침으로 이동.
export function goLogin(): void {
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/login?error=session");
}
