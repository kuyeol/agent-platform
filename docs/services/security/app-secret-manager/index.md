---
title: "app-secret-manager"
---

:::note[검토가 필요한 초안]
아래 내용은 저장소의 모듈 분석 문서를 바탕으로 정리했습니다. 실제 배포 설정, API 접근 정책 및 운영 동작은 담당자가 코드와 환경별 설정으로 확인해야 합니다.
:::

근거 문서: `../../../../services/security/app-secret-manager`.

## 한 줄 요약

Vault의 KV 시크릿과 PKI 인증서를 다루고, Keycloak 클라이언트·Redis 상태를 연계해 인증서 자료와 TLS 상태를 관리하는 Quarkus 모듈입니다.

## 기술 스택

| 구분 | 확인된 내용 |
| --- | --- |
| 언어 | Java 21 |
| 프레임워크 | Quarkus 3.31.4 |
| 주요 라이브러리 | SmallRye Mutiny, Lettuce |
| 연동 인프라 | Vault, Keycloak, Redis, 인증서 수신 서비스 |
| Maven 좌표 | `org.acme:redis-vault-secret:3.1.0` |
| 실행 패키징 | `uber-jar` 설정 |

저장소 디렉터리는 `app-secret-manager`이지만 Maven artifact에는 이전 명칭인 `redis-vault-secret`이 남아 있습니다.

## 핵심 커스텀 구현 하이라이트

| 항목 | 확인된 구현 | 상세 링크 |
| --- | --- | --- |
| 시작 전 설정 로드 | Vault KV 응답에서 필요한 설정을 읽고 필수 자격정보가 없으면 시작을 중단합니다. | [기동 및 설정 데이터 흐름](internals/#custom-implementations) |
| Redis 저장소 | `@RedisDomain` 메타데이터와 reflection을 이용해 도메인별 Redis 자료를 처리합니다. | [저장소 및 동기화](internals/#custom-implementations) |
| 인증서 발급·전달 | Keycloak 토큰 확인, Vault PKI 발급, PKCS12 구성 및 등록된 수신 서비스 전달을 연결합니다. | [인증서 처리](internals/#custom-implementations) |
| 클라이언트·TLS 동기화 | 예약 작업이 Keycloak 클라이언트와 Redis 인증서 상태를 동기화하고 TLS 메모리 상태를 갱신합니다. | [예약 작업과 TLS](internals/#custom-implementations) |

## 요약 아키텍처

```mermaid
flowchart LR
  Caller[호출자] --> API[Quarkus REST 리소스]
  API --> Secret[SecretEngineService]
  Secret --> VaultKV[Vault KV]
  API --> Auth[Keycloak 인증·클라이언트 조회]
  API --> Cert[CertificateService]
  Cert --> VaultPKI[Vault PKI]
  Cert --> Redis[Redis 상태 저장소]
  API --> Registry[등록된 수신 client]
  Registry --> Receiver[인증서 수신 서비스]
  Scheduler[AppScheduler 및 예약 작업] --> Keycloak[Keycloak]
  Scheduler --> Redis
  Scheduler --> VaultPKI
```

다이어그램은 분석 문서에서 확인된 호출 관계를 요약합니다. 대상 서비스의 실제 구성과 외부 노출 여부를 나타내지는 않습니다.

## REST API 및 이벤트 요약

아래는 원본 분석 문서에 기록된 주요 리소스 선언입니다. 선언 사실만으로 외부 공개 여부, 인증 방식 또는 운영 계약이 확정되는 것은 아닙니다.

| Method / 유형 | Path | 인증·접근 정책 | 설명 | 확인 상태 |
| --- | --- | --- | --- | --- |
| `GET` | `/secret/read` | 인증 주체 사용이 기록되어 있음; 적용 정책은 확인 필요 | 주체 이름을 경로로 사용해 Vault KV 값을 조회합니다. | 리소스 흐름 확인; 오류 처리 검토 필요 |
| `POST` | `/secret/kv/update` | 확인 필요 | Vault KV 갱신 요청 경로입니다. | 원본에 TODO 기록 |
| `POST` | `/secret/kv/create` | 확인 필요 | KV 엔진 mount 요청 경로입니다. | 실패 응답 형식 검토 필요 |
| `POST` | `/api/v1/pki/issue` | 자격정보 처리와 인가 정책 검토 필요 | Keycloak 확인 후 Vault PKI 인증서를 발급하고 등록된 수신 대상에 전달합니다. | 구현 흐름 확인; 계약 검증 필요 |
| `GET` | `/api/v1/pki/cert-serialNumbers` | 확인 필요 | 인증서 일련번호 목록을 다룹니다. | 리소스 선언 확인 |

### 요청 예시

인증 헤더, 입력 스키마와 배포 환경별 접근 정책이 원본 분석 문서만으로 확정되지 않아 실행 가능한 요청 예시는 생략합니다. 자격정보를 URL이나 로그에 노출할 수 있는 호출 예시도 이 초안에는 싣지 않습니다.

### 응답 예시

응답 필드와 상태 코드는 리소스별 구현 및 배포 설정을 확인한 뒤 추가합니다. 특히 실패를 HTTP 상태 코드와 본문 중 어떤 방식으로 전달하는지 계약 검증이 필요합니다.

<!-- 작성 가이드: 검증된 OpenAPI 명세가 준비되면 정적 사이트에서 접근 가능한 경로와 렌더링 방식을 확인한 뒤 추가합니다. -->

## 관련 문서

- [저수준 구현 상세](internals/)
- [실행·이벤트 흐름](flow/)
