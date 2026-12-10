# MKCloud — k3s 배포

## 전제

- k3s 클러스터 접근 (`kubectl` 설정됨)
- MySQL 이 `mysql` 네임스페이스에 `mysql` 서비스로 존재
- cert-manager + Traefik Ingress 컨트롤러
- 이미지: `registry.gitlab.com/riroan/riroan/mkcloud:vX.Y.Z` (GitHub Actions 가 태그 push 때 빌드)

## 1회 세팅

```bash
kubectl apply -f k8s/namespace.yaml
```

MySQL 에 DB 와 사용자 생성:

```bash
kubectl -n mysql exec -it mysql-0 -- mysql -uroot -p
# mysql> CREATE DATABASE mkcloud;
# mysql> CREATE USER 'mkcloud'@'%' IDENTIFIED BY 'strong-password';
# mysql> GRANT ALL ON mkcloud.* TO 'mkcloud'@'%';
```

Secret · 이미지 pull secret · 저장소 · 배포 계정:

```bash
cp k8s/secret.example.yaml k8s/secret.yaml   # 값 채우기 (secret.yaml 은 git 무시)
kubectl apply -f k8s/secret.yaml

# GitLab 레지스트리 pull 용 (read_registry 권한의 deploy token)
kubectl -n mkcloud create secret docker-registry gitlab-registry \
  --docker-server=registry.gitlab.com --docker-username=<USER> --docker-password=<TOKEN>

kubectl apply -f k8s/pvc.yaml
kubectl apply -f k8s/deployer-rbac.yaml      # GitHub Deploy workflow 전용 계정
```

## 배포

```bash
kubectl apply -f k8s/service.yaml
kubectl apply -f k8s/deployment.yaml         # image 태그를 실제로 존재하는 릴리스로
kubectl apply -f k8s/ingress.yaml

kubectl -n mkcloud rollout status deployment/mkcloud-web
kubectl -n mkcloud logs deployment/mkcloud-web -c prisma-migrate   # migration 로그
```

## 계정 만들기 (최초 1회, 비밀번호를 잊었을 때도)

회원가입 화면은 없다. Secret 의 `ADMIN_EMAIL` / `ADMIN_PASSWORD` 로 계정을 만든다:

```bash
kubectl -n mkcloud exec -it deployment/mkcloud-web -- npx tsx prisma/seed.ts
```

## 이후 배포 (CI/CD)

```bash
git tag v1.0.1 && git push origin v1.0.1
```

`Release image` 가 이미지를 빌드·푸시하고, 성공하면 `Deploy` 가 `mkcloud-web` 과
마이그레이션 init container 의 이미지를 바꿔 rollout 한다. 롤백은 Actions 의 `Deploy` 를
수동 실행하며 이전 태그를 넣는다.

필요한 GitHub Secrets:

| 이름 | 용도 |
|---|---|
| `GITLAB_REGISTRY_USERNAME` / `GITLAB_REGISTRY_TOKEN` | 이미지 푸시 (write_registry) |
| `KUBE_CONFIG` | `github-deployer` 계정의 kubeconfig (평문). `production` environment 에 등록 |

## 큰 파일 업로드 — Traefik 타임아웃

Traefik v3 는 요청 본문 읽기 제한이 기본 60초라 그보다 오래 걸리는 업로드가 끊긴다.
k3s 내장 Traefik 이면:

```yaml
# /var/lib/rancher/k3s/server/manifests/traefik-config.yaml
apiVersion: helm.cattle.io/v1
kind: HelmChartConfig
metadata:
  name: traefik
  namespace: kube-system
spec:
  valuesContent: |-
    ports:
      websecure:
        transport:
          respondingTimeouts:
            readTimeout: 0
```

## 백업

DB 에는 메타데이터만 있고 파일 본문은 PVC(`mkcloud-data`)에 있다. 둘 다 백업해야 복구할 수 있다.

## 헬스체크

- readiness: `GET /api/health` — DB `SELECT 1` 까지 확인
- liveness: `GET /api/health?probe=live` — 프로세스 응답만
