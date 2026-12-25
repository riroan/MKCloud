# MKCloud

혼자 쓰는 개인 클라우드. **폰 ↔ 맥북 사이에서 파일과 글을 주고받는 "나에게 보내기" 채팅**이 기본 화면이고,
같은 항목을 폴더로 정리해 보는 파일 보기가 있다.
Next.js + Prisma + MySQL.

<img src="./images/desktop.png" width="640"> <img src="./images/mobile.png" width="180">

<img src="./images/files-grid.png" width="640"> <img src="./images/files-mobile.png" width="180">

## 쓰는 법

보기는 두 가지고 헤더에서 전환한다. 같은 항목을 다르게 보여줄 뿐이다.

**채팅 보기** — 시간순 타임라인. 폰 ↔ 맥 전송용.

- 보내기 — 맥: 파일을 창에 끌어다 놓기 · `⌘V` 로 스크린샷/파일 붙여넣기 · 글은 Enter.
  폰: `＋` 로 사진·파일 · 글 쓰고 보내기 버튼.
  누르는 즉시 말풍선이 뜨고 사진은 올라가는 동안에도 보인다. 인터넷이 끊겨 못 보낸 글은 남아 있다가 (앱을 닫아도 그 기기에) 연결되면 저절로 간다. 쓰다 만 글도 그 기기에 남는다.
- 주소만 보내면 사이트 이름이 보이는 카드가 된다.
- 받기 — 다른 기기에서 보낸 건 바로 뜬다 (서버가 밀어줌). 글은 복사 버튼, 파일은 내려받기 버튼 한 번
  (맥 크롬은 말풍선을 바탕화면·파인더로 끌어내도 원본이 받아진다).
  다른 탭을 보는 동안 온 개수는 탭 제목에 `(2) MKCloud` 처럼 뜨고 (맥에 앱으로 설치했으면 독 아이콘에도), 설정에서 알림을 켜면 (기기마다) 시스템 알림으로도 온다 — 탭이 열려 있을 때만.
- 보낸 글은 ⋯ 메뉴에서 고칠 수 있다 (맥: 빈 입력 칸에서 `↑` 로 방금 보낸 글 고치기, `/` 로 검색. 칸을 누르지 않고 그냥 쳐도 글이 써진다). 긴 글은 접혀 있고 "더 보기" 로 펼친다.
- 보낸 기기에 따라 말풍선이 좌우로 갈린다 (지금 기기에서 보낸 것 = 오른쪽). 스크롤하면 지금 보는 날짜가 위에 뜬다. 날짜를 누르면 달력이 나오고, 고른 날의 대화로 간다.
- 여러 개 고르기 — ⋯ → 선택, 사진·영상 바둑판에서는 길게 누르기(맥은 마우스를 올리면 나오는 동그라미). 고른 글을 한꺼번에 복사하거나, 사진을 저장하거나, 옮기고 지운다. 맥에서는 Shift-클릭으로 범위.
- 사진 여러 장을 한 번에 보내면 말풍선 하나에 앨범으로 묶이고 (아홉 칸까지, 나머지는 `+N`), 옆 버튼으로 모두 zip 으로 받는다 (폰에서는 한꺼번에 사진 앱에 저장).
- 종류 필터(즐겨찾기/메모/사진/영상/음악/문서/압축/코드/기타)와 검색(이름·내용. 단어를 여러 개 쓰면 순서와 상관없이 모두 든 것). 사진·영상 필터는 날짜별 바둑판으로 보인다. 영상은 말풍선·바둑판 모두 앞부분 장면이 썸네일로 보이고 길이(1:15)가 붙는다. 처음 본 기기가 그 장면을 서버에 남겨서, 다음부터는 영상을 받지 않고 그림만 받는다.
- 검색·필터로 찾은 것은 ⋯ 메뉴나 크게 보기의 "채팅에서 보기" 로 그 앞뒤에 무엇을 주고받았는지 본다 (파일 보기에서도). 뒤로 가면 보던 검색 결과로 돌아온다.

**파일 보기** — 폴더로 정리.

- 폴더 만들기·이름 바꾸기·옮기기·지우기, 하위 폴더. 여기서 올리면 지금 폴더에 담긴다. 폴더도 파일처럼 끌어서 옮기고, 오른쪽 클릭(폰은 길게 누르기)으로 메뉴를 열고, `F2`·`Delete` 가 된다. 옮기기·지우기는 되돌릴 수 있다.
- 맥에서 폴더째 끌어다 놓거나 "폴더 올리기" 로 고르면 같은 구조로 올라간다. 폴더 줄이나 위치 경로 위에 놓으면 그 폴더에 들어간다. 이미 같은 이름의 폴더가 있으면 거기에 합친다. `.git` 같은 숨은 폴더·파일은 뺀다.
- 여러 개를 골라 zip 하나로 받기, 폴더를 zip 으로 받기.
- 리스트 / 그리드 전환(그리드에서 영상은 앞부분 장면이 보임)·정렬(최신·오래된·이름(숫자는 크기대로)·크기) 모두 기억됨, 검색(이름·메모 내용, 모든 폴더), 즐겨찾기만 보기, 공유 중인 것만 보기(만료 전 링크).
- 여러 개 선택해 한 번에 옮기기·휴지통. Shift-클릭으로 범위 선택, 폰에서는 길게 눌러 고르고 떼지 않고 쓸면 이어서 고른다 (사진 바둑판도). 하나라도 골라 두면 항목을 누를 때 열지 않고 고르기만 한다. 폰에서 사진·영상만 골랐으면 한꺼번에 사진 앱에 저장할 수 있다. 맥에서는 항목을 끌어 폴더나 위치 경로에 놓아도 옮겨진다. 휴지통으로 보내기·옮기기는 알림의 "되돌리기"로 취소된다.
- 맥 크롬에서는 파일을 바탕화면·파인더로 끌어내면 내려받아진다. 검색하면 맞는 부분이 칠해진다 (채팅도).
- 맥 채팅에서 아무것도 고르지 않고 `⌘C` 를 누르면 마지막 글(또는 사진)이 복사된다 — 폰에서 보내고 맥에서 `⌘C`, `⌘V`. 여러 개 고른 중이면 고른 글 전부.
- 단축키(`?` 로 목록): `/` 검색 · 화살표로 항목 이동, `Enter` 열기, `⌘↑` 위 폴더 · `⌘A` 전체 선택 · `Space` 훑어보기(한 번 더 누르면 닫힘) · `F2` 이름 바꾸기 · `⌘Z` 휴지통·옮기기 되돌리기 · `Esc` 선택 해제 · `Delete`(`⌘⌫`) 휴지통.
- 항목을 오른쪽 클릭하면 ⋯ 메뉴가 열린다 (채팅도).
- 채팅에서 온 항목도 ⋯ 메뉴의 "폴더로 옮기기" 로 담을 수 있다. 폴더가 많으면 그 창에서 이름으로 찾는다 (`Enter`·두 번 누르기로 바로 옮김).

**공통**

- 뒤로 가면 (폰은 화면 왼쪽 끝에서 쓸기) 보던 자리로 돌아온다 — 읽던 대화, 내려 보던 목록, 검색·필터를 걸기 전. 설정·휴지통의 `←` 도 떠나온 화면으로 간다. 로그인이 끝나 다시 로그인해도 보던 데로.
- 사진은 썸네일로 보이고 누르면 크게, 영상·음악은 바로 재생 (탐색 가능), 글·코드 파일은 내용을 바로 보여주고 (큰 파일은 앞 512KB. 윈도우에서 만든 CP949 한글도 깨지지 않게).
  PDF 는 맥에서는 새 탭(찾기·인쇄까지 되는 브라우저 화면), 폰에서는 앱 안에서 바로 보고 두 손가락·두 번 누르기로 키운다 (비밀번호 걸린 명세서도).
  크게 보기에서 `←` `→`·양옆 버튼·좌우로 밀기로 앞뒤 항목을 넘기고(아래로 쓸어내리거나 뒤로 가면 닫히고, 마지막에 본 것이 있는 자리로 온다), 사진은 두 번 눌러 키워 본다 (긴 캡처는 화면 폭에 꽉 차게).
  보는 중에 바로 이미지 복사(다른 앱에 붙여넣기, ⋯ 메뉴에도)·즐겨찾기·공유 링크 복사·휴지통(`Delete`, 다음 항목으로 넘어감)·글 내용 복사.
  폰에서는 사진·영상 옆(말풍선·크게 보기)의 공유 버튼으로 바로 사진 앱에 저장한다 (내려받기는 '파일' 앱으로 가서).
- 아이폰 원본 사진(HEIC)과 TIFF·SVG 도 썸네일과 크게 보기가 된다 (서버가 풀어서 보여줌).
- 항목 메뉴(⋯): 즐겨찾기 · 폴더에서 보기(채팅·검색 결과) · 폴더로 옮기기 · 이름 바꾸기 · 공유 링크(로그인 없이 받는 `/s/<token>` — 사진·영상·음악은 그 페이지에서 바로 보이고, 메신저에 붙이면 파일 이름과 그림이 미리보기로 뜬다. 비밀번호를 걸었거나 글이면 알리지 않는다. 비밀번호 걸린 글은 맞히면 그 자리에서 보이고 복사된다) · 공유 설정(링크 복사·다른 앱으로 보내기·만료 기한·비밀번호) · 정보(종류·크기·해상도·재생 시간·올린 때·기기·위치·공유) · 휴지통.
- 큰 파일(8MB 초과)은 조각으로 올라가고, 연결이 끊기면 받은 데서 자동으로 이어 올린다. 폰에서는 글 칸이 비어 있을 때 오른쪽 버튼이 붙여넣기가 된다 — 복사한 스크린샷을 사진 앱에 저장하지 않고 바로 보낸다. 올리는 동안은 화면이 저절로 꺼지지 않는다 (다른 앱에 갔다 와도 이어 올린다). 앱이 꺼지거나 새로고침돼도 파일을 기기에 맡겨 두었다가 다음에 열 때 이어 올린다 (파일당 1GB 까지, 3일 동안). 올리는 중엔 남은 시간이 보이고(채팅과 파일 보기를 오가도 이어진다), 인터넷이 끊기면 화면 위쪽에 "오프라인" 이 뜬다. 연결 없이 앱을 새로 열면 글을 써 둘 수 있는 화면이 나오고, 연결되면 저절로 돌아와 보낸다. 목록을 새로 받다가 끊겨도 화면이 다시 열리지 않고 기다렸다 이어 받는다.
- 같은 폴더에 같은 내용의 파일을 또 올리면 새로 저장하지 않는다. 이름만 같으면 `이름 (1)` 로 저장된다.
- 휴지통은 30일 뒤 자동으로 비워진다. 항목마다 썸네일과 남은 날이 보이고, 여러 개 골라 한 번에 복원하거나 완전히 삭제할 수 있다. 폴더를 지우면 안에 있던 항목은 휴지통으로 간다 (바로 되돌리면 폴더째 제자리로, 나중에 휴지통에서 복원하면 폴더 밖으로).
- 설정에서 저장 공간 사용량을 종류별로 볼 수 있다. 종류를 누르면 그것만 모아 보여주고, "큰 파일부터 보기" 는 폴더 구분 없이 큰 순서로 늘어놓는다. 정해 둔 한도보다 서버 디스크가 먼저 차면 그 기준으로 보여준다.
- 맥: 크롬 주소창의 **앱 설치** 로 독에 두면, 파인더에서 파일을 오른쪽 클릭 → 다음으로 열기 → MKCloud 로 바로 보낸다 (독 아이콘에 끌어다 놓아도).
- 아이폰: Safari 공유 버튼 → **홈 화면에 추가** 하면 앱처럼 열린다 (PWA).
- 아이폰 공유 버튼에서 바로 보내기: 설정에서 "보내기만" 토큰을 만들고 단축어 앱에 등록 (설정 화면에 방법 안내).
- 다른 서비스에서 쓰기: 읽기·전체 권한 토큰으로 HTTP API 를 부른다 (아래 API 절).
- 회원가입은 없다. 계정은 seed 로 만든 하나뿐.

## API (다른 서비스에서 쓰기)

SDK 는 없다 — 그냥 HTTP + JSON 이라 `curl`·`fetch`·`requests` 등 아무 언어에서나 부르면 된다.

**인증** — 설정 → API 토큰에서 만든 토큰을 헤더에: `Authorization: Bearer mkc_…`
토큰 원문은 만들 때 한 번만 보이고, 서버에는 해시만 남는다. 권한은 만들 때 고른다.

| 권한 | 할 수 있는 것 |
|---|---|
| 보내기만 (`upload`) | `POST /api/inbox` 로 보내기만 (아이폰 단축어용). 다른 API 는 403 |
| 읽기 (`read`) | 모든 `GET` — 목록·검색·정보·내려받기·썸네일·zip·변경 알림 |
| 전체 (`full`) | 읽기 + 올리기·고치기·옮기기·휴지통·완전 삭제·폴더 |

토큰으로는 토큰을 만들거나 지울 수 없고(로그인한 화면에서만), 화면(페이지)도 열 수 없다.
브라우저에서 다른 사이트가 쓰기 요청을 보내면 출처 검사로 막힌다 (서버끼리 부르는 건 상관없음).

**주요 주소**

| 메서드 · 주소 | 권한 | 설명 |
|---|---|---|
| `GET /api/files` | read | 목록 (최신순). `?folder=12` 또는 `root` · `?q=검색어` · `?kind=image` · `?starred=1` · `?trash=1` · `?limit=1~200` · `?cursor=` → `{items, nextCursor}` |
| `GET /api/files/:id` | read | 항목 하나 → `{item}` |
| `GET /api/files/:id/download` | read | 원본 (`Range` 지원, `?inline=1` 이면 안전한 형식은 바로 열기) |
| `GET /api/files/:id/thumb` | read | 사진 썸네일·영상 첫 장면 (webp, `?size=lg`). 영상은 화면에서 한 번 본 뒤부터 있다 |
| `GET /api/zip?ids=1,2,3` · `?folder=12` | read | 여러 개·폴더를 zip 하나로 |
| `GET /api/folders` | read | 폴더 전부 → `{folders: [{id, name, parentId}]}` |
| `GET /api/events` | read | 변경 알림 (Server-Sent Events, `change` 이벤트) |
| `POST /api/inbox` | upload | 파일(본문 그대로, `?name=`)·글(이름 없이 `text/plain` 또는 `{"text"}`)·multipart 보내기 |
| `POST /api/notes` | full | 메모 `{"text": "…"}`. 2만 자가 넘으면 `.txt` 파일로 저장 (`/api/inbox` 도 같다) |
| `POST /api/files/upload?name=&type=&folderId=` | full | 파일 올리기 (본문 = 파일 그대로) |
| `POST /api/uploads` → `PATCH /api/uploads/:id?offset=` | full | 큰 파일 조각 업로드 (끊기면 `GET /api/uploads/:id` 로 위치 확인 후 이어서) |
| `PATCH /api/files/:id` | full | `{name, starred, folderId, deleted, shared, shareExpiresHours, sharePassword, text, baseText}` 중 필요한 것 (`baseText`: 고치기 전 본문 — 그사이 바뀌었으면 덮지 않는다) |
| `POST /api/files/bulk` | full | `{"action": "trash", "ids": […]}` — action 은 `trash`·`restore`·`purge`·`move`(+`folderId`) |
| `DELETE /api/files/:id` | full | 완전 삭제 (되돌릴 수 없음). 휴지통에 있는 것만 — 아니면 `409 not_in_trash` |
| `POST /api/folders` · `PATCH`/`DELETE /api/folders/:id` | full | 폴더 만들기 `{name, parentId}` · 이름 바꾸기·옮기기 · 지우기. 지운 답의 `undo` 를 그대로 `POST /api/folders/restore` 로 보내면 되돌린다 |
| `DELETE /api/trash` | full | 휴지통 비우기 |

항목(`FileItem`): `{id, name, size, kind, text, device, folderId, starred, shareToken, shareExpiresAt, shareHasPassword, createdAt, deletedAt}` —
`kind` 는 `note·image·video·audio·doc·archive·code·other`, 메모면 `text` 에 본문.

**에러** — `{"error": "코드"}`: `401 unauthenticated`(토큰 없음) · `401 invalid_token` · `403 insufficient_scope` ·
`400 invalid`(+`issues`) · `404 not_found`.

```bash
TOKEN=mkc_…   # 설정에서 만든 토큰
B=https://cloud.example.com

curl -H "Authorization: Bearer $TOKEN" "$B/api/files?kind=image&limit=20"          # 사진 20개
curl -o a.pdf -H "Authorization: Bearer $TOKEN" "$B/api/files/42/download"          # 원본 받기
curl -H "Authorization: Bearer $TOKEN" --data-binary @report.pdf \
     "$B/api/files/upload?name=report.pdf&type=application/pdf"                    # 올리기 (전체 권한)
curl -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
     -d '{"text":"빌드 끝남"}' "$B/api/notes"                                        # 채팅에 메모 남기기
```

다음 쪽은 `nextCursor` 를 `?cursor=` 로 넘겨서 받는다 (`null` 이면 끝).

## 로컬 실행

Node.js 22+, MySQL 8+ / MariaDB 필요.

```bash
cp .env.example .env          # DATABASE_URL, AUTH_SECRET, ADMIN_EMAIL/PASSWORD 채우기
npm install
npm run db:generate           # Prisma 클라이언트 생성
npm run db:migrate            # 스키마 적용
npm run db:seed               # ADMIN_EMAIL / ADMIN_PASSWORD 로 계정 생성
npm run dev                   # http://localhost:3000
```

| 명령 | 용도 |
|---|---|
| `npm run dev` / `build` / `start` | 개발 서버 / 프로덕션 빌드(standalone) / 실행 |
| `npm run lint` · `typecheck` · `test` | ESLint · `tsc --noEmit` · 단위 테스트 (node:test + tsx) |
| `npm run db:migrate` / `db:deploy` | 개발 migration / 운영 migration 적용 |
| `npm run db:seed` | 계정 upsert (비밀번호 재설정에도 사용) |

## 환경변수

| 이름 | 필수 | 설명 |
|---|---|---|
| `DATABASE_URL` | ✅ | MySQL 8+ / MariaDB 접속 문자열. 예: `mysql://mkcloud:PW@mysql.mysql.svc.cluster.local:3306/mkcloud` |
| `AUTH_SECRET` | ✅ | 세션 JWT 서명 키 (16자 이상). `openssl rand -base64 32` |
| `STORAGE_DIR` | | 업로드 파일 저장 디렉터리. 이미지 기본값 `/data` (여기에 볼륨 마운트), 로컬 기본값 `./storage` |
| `ADMIN_EMAIL` · `ADMIN_PASSWORD` | seed 때만 | 계정 생성·비밀번호 재설정용 (8자 이상). seed 뒤에는 빼도 된다 |
| `ADMIN_CAPACITY_GB` | | seed 때 계정 저장 한도(GB). 비우면 10GB |

## 배포

`vX.Y.Z` 태그를 push 하면 GitHub Actions 가 이미지를 빌드해 GitLab 레지스트리에 올리고 k3s 에 rollout 한다.
클러스터 매니페스트는 이 저장소에 없다 (따로 관리).

| Workflow | 언제 | 하는 일 |
|---|---|---|
| `build-image` | PR · main push | lint · typecheck · test → 이미지 빌드 (main 은 GHCR 푸시) |
| `Release image` | `vX.Y.Z` 태그 | arm64+amd64 이미지 → `registry.gitlab.com/riroan/riroan/mkcloud` |
| `Deploy` | Release 성공 뒤 · 수동(롤백) | `mkcloud-web` 이미지 교체 + rollout 대기 |

GitHub Secrets: `GITLAB_REGISTRY_USERNAME` · `GITLAB_REGISTRY_TOKEN` (이미지 푸시), `KUBE_CONFIG` (`production` environment, 평문 kubeconfig).

매니페스트를 만들 때 맞춰야 하는 것:

- `Deploy` 가 기대하는 이름 — namespace `mkcloud`, Deployment `mkcloud-web`, 컨테이너 `mkcloud-web`,
  migration 용 init container `prisma-migrate` (같은 이미지로 `npx prisma migrate deploy`)
- 컨테이너 포트 3000, uid/gid 1001 로 실행 → 볼륨은 `/data` 에 마운트하고 `fsGroup: 1001`
- 볼륨이 RWO 면 `replicas: 1` + `strategy: Recreate` (로그인 시도 제한·변경 알림이 메모리 기반이라 단일 인스턴스 전제)
- 변경 알림은 오래 열려 있는 연결(`GET /api/events`)이다 — Ingress 가 응답을 모아 두거나(buffering) 짧은 시간에 끊지 않게.
  막혀도 30초마다 확인하는 대비책이 있어 동작은 한다
- 프로브 — readiness `GET /api/health` (DB 확인), liveness `GET /api/health?probe=live`
- 계정 만들기 (최초 1회 · 비밀번호 재설정): `kubectl -n mkcloud exec -it deployment/mkcloud-web -- npx tsx prisma/seed.ts`
- 큰 파일 업로드 — Ingress 의 본문 크기·읽기 시간 제한을 풀 것 (Traefik: entrypoint 의
  `respondingTimeouts.readTimeout`, nginx: `proxy-body-size: "0"`)
- **`/login/gate` 는 반드시 로그인 입구(oauth2-proxy 등) 뒤에 둔다.** 이 주소는 `X-Auth-Request-Email` 헤더가 있으면 비밀번호 없이
  로그인시킨다. 입구가 이 헤더를 덮어쓰지 않는 경로가 하나라도 있으면 누구나 들어올 수 있다. 입구를 쓰지 않으면 프록시에서
  이 헤더를 지울 것. 확인: `curl -si -H 'X-Auth-Request-Email: a@b.c' https://<주소>/login/gate` 응답에 `Set-Cookie` 가 있으면 안 된다
- 백업 — DB(메타데이터·글)와 `/data` 볼륨(파일 본문) 둘 다

## 구조

```
app/
  (app)/                  # 로그인 뒤: 채팅(/) · 파일(/files) · 휴지통 · 설정
  login/                  # 로그인 (IP 당 실패 횟수 제한)
  s/[token]/              # 공유 링크 페이지·내려받기 (로그인 없음)
  api/
    files/upload          # 작은 파일: 본문을 디스크로 스트리밍
    uploads               # 큰 파일: 조각 업로드 (끊기면 이어 올리기)
    inbox                 # 업로드 토큰(Bearer)으로 보내기 — 아이폰 단축어용
    tokens                # 업로드 토큰 만들기·지우기
    zip                   # 여러 항목·폴더를 zip 으로
    events                # 변경 알림 (Server-Sent Events)
    files/[id]            # 이름 변경 · 휴지통/복원 · 공유 · 폴더 이동 · 즐겨찾기 · 완전 삭제
    files/bulk            # 여러 항목 한 번에 휴지통 · 복원 · 폴더 이동
    folders               # 폴더 만들기 · 이름 바꾸기 · 지우기
    files/[id]/download   # 내려받기 / inline 열기 (Range 지원)
    files/[id]/thumb      # 사진 썸네일 (sharp, 디스크 캐시)
    notes                 # 글·링크 보내기
    items/state           # 목록 변경 여부 (다시 연결됐을 때 놓친 것 확인용)
    items/day             # 그 날짜의 첫 항목 (채팅에서 날짜로 이동)
    trash · health
components/chat/          # 채팅 보기: 타임라인 · 말풍선 · 작성 칸
components/files/         # 파일 보기: 폴더 탐색 (리스트·그리드)
components/items/         # 두 보기 공용: 항목 동작 · 메뉴 · 미리보기 · 폴더 고르기 · 업로드 대기열
lib/
  session.ts · auth*.ts   # jose JWT 세션 (30일, 쓰는 동안 자동 연장) + bcrypt
  storage.ts · thumb.ts   # STORAGE_DIR/<userId>/<uuid> 에 본문 저장
  ingest.ts · partial.ts  # 새 항목 받기 (중복·이름 처리) · 조각 업로드 임시 저장
  bus.ts · zip.ts · token-auth.ts
  files.ts · folders.ts · purge.ts · file-kind.ts · names.ts · range.ts · format.ts
proxy.ts                  # 세션 쿠키 가드 (Next 16: middleware → proxy)
prisma/                   # schema · migrations · seed
```

파일 본문은 디스크(`STORAGE_DIR`)에, 메타데이터와 글은 DB 에 있다. 백업은 둘 다.

## 이전 버전

Spring Boot + React(CRA) 로 프론트/백이 나뉘어 있던 예전 코드는 git 히스토리(`19a5e52` 이전)에 남아 있다.
