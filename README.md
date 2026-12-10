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
- 받기 — 다른 기기에서 보낸 건 바로 뜬다 (서버가 밀어줌). 글은 복사 버튼, 파일은 내려받기 버튼 한 번.
- 보낸 글은 ⋯ 메뉴에서 고칠 수 있다.
- 보낸 기기에 따라 말풍선이 좌우로 갈린다 (지금 기기에서 보낸 것 = 오른쪽).
- 종류 필터(메모/사진/영상/음악/문서/압축/코드/기타)와 검색(이름·내용).

**파일 보기** — 폴더로 정리.

- 폴더 만들기·이름 바꾸기·옮기기·지우기, 하위 폴더. 여기서 올리면 지금 폴더에 담긴다.
- 맥에서 폴더째 끌어다 놓으면 같은 구조로 올라간다.
- 여러 개를 골라 zip 하나로 받기, 폴더를 zip 으로 받기.
- 리스트 / 그리드 전환 (기억됨), 정렬(최신·이름·크기), 파일 이름 검색(모든 폴더), 즐겨찾기만 보기.
- 여러 개 선택해 한 번에 옮기기·휴지통. 맥에서는 항목을 끌어 폴더나 위치 경로에 놓아도 옮겨진다.
- 채팅에서 온 항목도 ⋯ 메뉴의 "폴더로 옮기기" 로 담을 수 있다.

**공통**

- 사진은 썸네일로 보이고 누르면 크게, 영상·음악은 바로 재생 (탐색 가능), PDF·텍스트는 새 탭.
- 아이폰 원본 사진(HEIC)도 썸네일과 크게 보기가 된다 (서버가 풀어서 보여줌).
- 항목 메뉴(⋯): 즐겨찾기 · 폴더로 옮기기 · 이름 바꾸기 · 공유 링크(로그인 없이 받는 `/s/<token>`) · 공유 설정(만료 기한·비밀번호) · 휴지통.
- 큰 파일(8MB 초과)은 조각으로 올라가고, 연결이 끊기면 받은 데서 자동으로 이어 올린다.
- 같은 폴더에 같은 내용의 파일을 또 올리면 새로 저장하지 않는다. 이름만 같으면 `이름 (1)` 로 저장된다.
- 휴지통은 30일 뒤 자동으로 비워진다. 폴더를 지우면 안에 있던 항목은 휴지통으로 간다.
- 설정에서 저장 공간 사용량을 종류별로 볼 수 있다.
- 아이폰: Safari 공유 버튼 → **홈 화면에 추가** 하면 앱처럼 열린다 (PWA).
- 아이폰 공유 버튼에서 바로 보내기: 설정에서 업로드 토큰을 만들고 단축어 앱에 등록 (설정 화면에 방법 안내).
- 회원가입은 없다. 계정은 seed 로 만든 하나뿐.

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
