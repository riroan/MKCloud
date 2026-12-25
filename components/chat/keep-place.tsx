import { Component } from "react";

type Props = { first: number | undefined; /** 그리는 항목 수 */ count: number; viewKey: string; /** 자리를 맞춘 뒤. moved: 스크롤을 옮겼는지 */ onKept: (moved: boolean) => void };
type Snapshot = { el: Element; top: number }[] | null;

/**
 * 타임라인 위쪽이 바뀌어도 보던 자리를 지킨다. 사파리는 이걸 스스로 맞춰 주지 않는다(overflow-anchor 미지원).
 *
 * 위쪽은 이전 항목을 이어 그릴 때만 바뀌는 게 아니다 — 새 글이 오면 받아 둔 목록의 맨 앞이 빠지고, 더 불러오면
 * 그게 다시 들어온다. 중간의 것을 지우거나 되돌려도 밀린다.
 * 그래서 까닭을 따지지 않고 맨 앞 항목이나 개수가 바뀌었으면, 화면이 바뀌기 직전에 보이던 것들의
 * 위치를 재 두고 바뀐 직후 그만큼 스크롤을 옮긴다. (직전에 끼어들 수 있는 건 클래스 컴포넌트뿐이다)
 * 두 번 맞추지 않게 타임라인에는 overflow-anchor: none 을 준다.
 */
export class KeepPlace extends Component<Props> {
  getSnapshotBeforeUpdate(prev: Props): Snapshot {
    if ((prev.first === this.props.first && prev.count === this.props.count) || prev.viewKey !== this.props.viewKey) return null;
    // 머리말과 필터 줄에 가린 것은 보던 것이 아니다
    const edge = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 0;
    const seen: { el: Element; top: number }[] = [];
    // 앨범은 앞에 사진이 더 붙으면 새로 만들어진다 — 하나가 사라져도 되게 화면에 걸친 걸 모두 재 둔다
    for (const el of document.querySelectorAll("[data-keep]")) {
      const { top, bottom } = el.getBoundingClientRect();
      if (bottom <= edge) continue;
      if (top >= window.innerHeight) break;
      seen.push({ el, top });
    }
    return seen;
  }

  componentDidUpdate(_: Props, __: unknown, seen: Snapshot) {
    const kept = seen?.find(({ el }) => el.isConnected);
    if (!kept) return;
    const moved = kept.el.getBoundingClientRect().top - kept.top;
    if (Math.abs(moved) >= 1) window.scrollBy({ top: moved, behavior: "instant" });
    this.props.onKept(Math.abs(moved) >= 1);
  }

  render() {
    return null;
  }
}
