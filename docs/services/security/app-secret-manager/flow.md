---
title: "app-secret-manager 실행·이벤트 흐름"
---

:::note[검토가 필요한 초안]
아래 흐름은 모듈 분석 문서에 적힌 호출 경로를 요약합니다. API 계약, 인증 정책 및 재시도 보장은 실제 코드와 배포 설정으로 확인해야 합니다.
:::

## 인터페이스 및 토픽 계약

| 토픽 / 엔드포인트 | 방향 | Payload / 처리 | 그룹 / 인증 | 확인 정책 |
| --- | --- | --- | --- | --- |
| `GET /secret/read` | 호출자 → 모듈 | 인증 주체 이름을 이용한 KV 조회 | 인증 주체 사용이 기록됨; 실제 인가 정책 확인 필요 | KV 조회 실패 시 생성 요청 후 재조회 경로가 기록됨 |
| `POST /secret/kv/update?path={path}` | 호출자 → 모듈 | `KVRequest` 기반 갱신 요청 | 확인 필요 | 원본 분석에 TODO 기록 |
| `POST /secret/kv/create?path={path}` | 호출자 → 모듈 | `MountRequest` 기반 KV mount 요청 | 확인 필요 | 실패가 HTTP 200 본문으로 변환되는 경로가 기록됨 |
| `POST /api/v1/pki/issue` | 호출자 → 모듈 | client 자격정보 처리, 인증서 발급 및 수신 서비스 전달 | Keycloak 확인 경로 존재; API 접근 정책 확인 필요 | 수신 결과 처리 확인 필요 |
| Keycloak client 동기화 | 모듈 → Keycloak | client 목록·credential 조회 | 서비스 계정 사용이 기록됨; 권한 범위 확인 필요 | 예약 작업으로 실행 |
| 인증서 상태 저장 | 모듈 ↔ Redis | client·PKCS12·폐기 상태 | Redis 접근 설정 확인 필요 | 만료·인덱스 정합성 검증 필요 |

진단·시험 리소스는 제품용 계약 표에 포함하지 않았습니다. 원본 분석 문서에는 민감한 진단 응답이나 상태 변경 경로가 포함된 것으로 기록되어 있어 배포 범위를 별도로 검증해야 합니다.

## 처리 시퀀스

```mermaid
sequenceDiagram
  participant Caller as 발급 요청자
  participant API as CertificateResource
  participant KC as KeycloakAuthService
  participant Cert as CertificateService
  participant Vault as Vault PKI
  participant Registry as ClientRegisterStore
  participant Receiver as 등록된 수신 서비스
  Caller->>API: 인증서 발급 요청
  API->>KC: token 발급 및 introspection
  API->>Cert: 발급 대상 처리
  Cert->>Vault: PKI 인증서 요청
  Vault-->>Cert: 인증서 및 키 자료
  Cert->>Cert: PEM 파싱 및 PKCS12 구성
  Cert-->>API: 저장용 인증서 자료
  API->>Registry: 대상 client 탐색
  Registry->>Receiver: 인증서 자료 전달
  Receiver-->>API: 전송 결과
```

위 시퀀스는 분석 문서에 기술된 호출 경로이며, 응답 스키마와 외부 노출 여부를 정의하지 않습니다.

## 입력 판별 및 조기 종료

| 조건 | 처리 | 조기 종료 여부 | 근거 위치 |
| --- | --- | --- | --- |
| 시작 시 필수 Vault 자격정보 없음 | 초기 설정 적재 후 서버 시작을 중단합니다. | 예 | `ApplicationMain.java` |
| `/secret/read` KV 조회 실패 | 같은 principal 경로에 KV 생성 요청을 수행한 뒤 다시 조회합니다. | 재조회까지 진행; 실패 원인별 분기는 확인되지 않음 | `SecretEngineService.java` |
| 인증서 발급 token 검증 실패 | 발급 흐름을 계속할 수 있는지 응답·상태 처리 확인이 필요합니다. | 원본 분석에 세부 종료 계약 없음 | `CertificateResource.java`, `KeycloakAuthService.java` |
| Redis 인증서 자료 없음 | TLS 초기화에서 인증서 발급·저장 흐름으로 이어집니다. | 발급 결과 및 시작 실패 조건 확인 필요 | `TlsConfigJob.java` |

## 상태 스냅샷 및 분기

| 상태 / 조건 | 다음 동작 | 실패 시 동작 | 근거 위치 |
| --- | --- | --- | --- |
| Redis에 앱 인증서 있음 | TLS 상태 갱신에 사용할 자료를 조회합니다. | 재조회·오류 처리 정책 확인 필요 | `TlsConfigJob.java` |
| Redis에 앱 인증서 없음 | Vault PKI 발급 후 Redis 저장을 시도합니다. | observer 간 시작 순서와 제한 시간 내 완료 여부 검증 필요 | `TlsConfigJob.java`, `AppScheduler.java` |
| Keycloak client와 Redis 인증서 상태 불일치 | 동기화 작업에서 발급 또는 정리 경로를 수행합니다. | 재시도·부분 실패 복구 확인 필요 | `PkcsSyncJob.java` |
| Redis 검색 인덱스 생성 실패 | 경고 후 계속 진행하는 경로가 기록되어 있습니다. | 인덱스 없이 후속 검색이 가능한지 검증 필요 | `RedisManagerImpl.java` |
| mTLS 요청의 serial 매핑 자료 없음 | 요청 필터가 거부 응답 없이 반환하는 경로가 기록되어 있습니다. | 인가 결과와 fail-closed 여부 검증 필요 | `HttpRequestFilter.java` |

## 단계별 실행

### 정상 처리

1. 시작 코드가 설정 소스를 반영하고 Vault KV에서 필요한 초기 설정을 읽습니다.
2. Quarkus 시작 후 Redis 인덱스와 TLS 초기화 observer가 동작합니다.
3. 요청 기반 시크릿 흐름은 principal을 사용해 KV를 조회합니다.
4. 인증서 흐름은 Keycloak token 확인 후 Vault PKI 자료를 받아 PKCS12 자료를 만들고 등록된 대상에 전달합니다.
5. 예약 작업은 Keycloak client 목록, Redis 인증서 상태와 TLS 메모리 상태를 주기적으로 동기화합니다.

### 실패 및 재시도

- KV 조회 실패 시 동일 경로에 KV 생성을 요청하고 다시 읽는 동작이 기록되어 있습니다. 미존재와 권한·연결 오류를 구분하는지는 확인되지 않았습니다.
- Redis 인덱스 생성 실패는 경고 후 계속 진행하는 경로가 기록되어 있습니다.
- 초기화 과정의 필수 자격정보 부재는 서버 시작 중단으로 이어집니다.
- 나머지 Vault·Keycloak·Redis 호출의 재시도 횟수와 backoff 정책은 원본 문서만으로 확인되지 않습니다.
- TLS 갱신 작업의 비동기 완료를 scheduler가 기다리는지, 갱신 자료가 HTTPS listener에 반영되는지는 통합 환경에서 검증해야 합니다.

### 보상 및 감사 처리

인증서 전달 일부 실패 후 이미 생성·저장된 자료를 되돌리는 보상 동작과 감사 이벤트 정책은 분석 문서에 구체적으로 기록되어 있지 않습니다. 관련 동작은 코드와 배포 로깅 정책을 확인한 뒤 추가합니다.