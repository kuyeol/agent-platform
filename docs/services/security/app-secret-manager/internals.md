---
title: "app-secret-manager 내부 구현"
---

:::note[검토가 필요한 초안]
컴포넌트 연결과 동작은 모듈 분석 문서에 기록된 소스 관찰을 요약합니다. 설계 선택의 배경과 런타임 보장은 별도로 확인해야 합니다.
:::

## 설계 의도와 트레이드오프

### 직접 구현한 이유

분석 문서는 Redis 저장소를 annotation 메타데이터와 reflection으로 공통 처리하는 구조 및 TLS·인증서 동기화 경로를 확인합니다. 이러한 방식을 선택한 명시적 근거는 확인되지 않았으므로, 구현 구조와 설계 의도를 구분해 둡니다.

### 선택으로 얻은 점과 포기한 점

- 도메인별 Redis 접근은 공통 저장소 구현을 통해 처리합니다. 별도 ORM이나 DB repository는 확인되지 않았습니다.
- Lettuce의 비동기·반응형·동기 API와 Mutiny 및 `CompletableFuture`가 함께 사용됩니다. 호출 완료와 예외 전파가 모든 경로에서 일관적인지는 검증이 필요합니다.
- 인증서 keystore/truststore 생성은 executor 작업으로 병렬 처리됩니다. 분석 문서는 두 작업이 동일한 static `KEY_STORE_PKCS12` 객체를 사용한다고 기록하므로 동시성 검토가 필요합니다.
- 위 구조의 설계상 이점이나 의도된 트레이드오프는 근거 문서에서 확인되지 않았습니다.

## 핵심 실행 계층 구조

```mermaid
classDiagram
  class ApplicationMain
  class VaultServiceApi
  class AppScheduler
  class SecretEngineService
  class ClientResource
  class CertificateResource
  class CertificateService
  class KeycloakAuthService
  class ClientRegisterStore
  class RedisManagerImpl
  class TlsConfigJob
  ApplicationMain --> VaultServiceApi : 초기 KV 조회
  AppScheduler --> TlsConfigJob : 예약 실행
  ClientResource --> SecretEngineService
  CertificateResource --> KeycloakAuthService
  CertificateResource --> CertificateService
  CertificateResource --> ClientRegisterStore
  CertificateService --> VaultServiceApi : PKI 요청
  TlsConfigJob --> RedisManagerImpl
```

## 커스텀 구현

<a id="custom-implementations"></a>

| 컴포넌트 | 구현 방식 | 선택 이유 | 코드 위치 |
| --- | --- | --- | --- |
| 초기 설정 로드 | Quarkus 시작 전에 Vault KV 값을 읽어 시스템 설정과 자격정보에 반영합니다. | 명시된 이유 확인 필요 | `../../../../services/security/app-secret-manager`, `config/RealmCredential.java` |
| Redis 공통 저장소 | `@RedisDomain` 등의 메타데이터와 reflection을 이용해 Redis 도메인 자료를 처리합니다. | 별도 ORM 또는 repository 없이 구현된 구조; 선택 근거 확인 필요 | `redis/core/RedisManagerImpl.java`, `redis/core/RedisFactory.java` |
| 시크릿 처리 | 요청 주체 이름을 KV 경로로 사용하며 조회·갱신·mount 처리를 서비스 계층에 연결합니다. | 명시된 이유 확인 필요 | `resource/ClientResource.java`, `service/SecretEngineService.java` |
| 인증서 발급 | Vault PEM 자료를 파싱해 PKCS12 keystore/truststore를 만들고 Redis 상태 및 수신 서비스 호출과 연결합니다. | 명시된 이유 확인 필요 | `resource/CertificateResource.java`, `service/CertificateService.java` |
| Keycloak client registry | 동기화한 client 정보를 바탕으로 수신 서비스 client를 메모리에 등록합니다. | 명시된 이유 확인 필요 | `service/ClientRegisterStore.java`, `service/job/RealmClientSyncJob.java` |
| TLS 인증·갱신 | PKCS12 자료와 요청 인증서 상태를 확인하는 필터·TLS 설정·예약 작업을 둡니다. | 갱신 자료가 listener에 반영되는 경로는 검증 필요 | `security/TlsConfig.java`, `security/HttpRequestFilter.java`, `service/job/TlsConfigJob.java` |

경로는 저장소 루트 기준의 소스 위치를 나타냅니다. 이 문서만으로 실제 실행 순서, 배포 시 활성화된 경로 또는 인증 정책을 확정하지 않습니다.

## 기동 순서와 설정 데이터 흐름

1. `ApplicationMain`이 기본 설정을 시스템 프로퍼티에 반영합니다.
2. Vault KV에서 초기 설정을 읽어 `RealmCredential`에 채웁니다.
3. 필수 자격정보가 없으면 Quarkus 시작을 중단합니다.
4. Quarkus 시작 이벤트에서 Redis 인덱스 생성과 TLS용 인증서 준비가 각각 시작됩니다.
5. TLS 작업은 Redis에 앱 인증서가 없을 때 Vault PKI 발급을 시도하고, 만들어진 자료를 Redis에 저장합니다.

분석 문서에는 KV 키와 값이 표준 출력으로 기록되는 코드가 있다고 되어 있습니다. 민감한 설정이 로그에 남지 않도록 실제 코드와 로그 정책을 확인해야 합니다.

## Redis 상태 모델

| 도메인 | 저장 데이터 | 분석 문서에서 확인한 처리 |
| --- | --- | --- |
| `ClientDomain` | client 식별정보, 서비스명, DNS | Redis JSON 형태로 client 정보를 보관합니다. |
| `Pkcs12Domain` | client별 keystore/truststore, serial, 만료정보 | 문자열 자료와 집합 인덱스를 함께 사용하며 도메인 TTL 설정이 기록되어 있습니다. |
| `RevokedCertificateDomain` | 폐기 관련 식별자와 상태 | 폐기 인증서 관련 상태 보관에 사용됩니다. |

자료 만료와 인덱스 정합성은 동기화·검증 경로에 의존하는 것으로 분석되어 있습니다. Redis 연결 및 종료 동작은 실제 설정·구현으로 재확인해야 합니다.

## 예약 작업과 TLS 상태

| 작업 | 기록된 주기 | 처리 요약 |
| --- | --- | --- |
| TLS 갱신 | 시작 후 짧은 간격으로 반복 | Redis의 앱 인증서 상태를 확인하고 메모리 TLS 상태 갱신을 시도합니다. |
| 인증서 동기화 | 주기 실행 및 정기 재발급 | Keycloak client와 Redis 인증서 상태를 비교해 발급·정리 작업을 수행합니다. |
| client 동기화 | 주기 실행 | Keycloak client 목록, Redis 상태 및 메모리 client registry를 동기화합니다. |

정확한 주기 값은 운영 설정과 코드에서 확인해야 합니다. 분석 문서에는 `CompletableFuture`가 Mutiny item으로 감싸져 작업 완료를 기다리지 않을 가능성과, TLS 설정 reload 연결이 확인되지 않았다는 점이 기록되어 있습니다.

## 전체 패키지 / 클래스 구조

<details>
<summary>주요 패키지 / 클래스 구조 보기</summary>

```text
org/acme/secret/
├── ApplicationMain.java
├── config/ (ApplicationConfig, RealmCredential, RestClientConfig)
├── redis/core/ (RedisManagerImpl, RedisFactory, RedisEntityGraph)
├── redis/domain/ (ClientDomain, Pkcs12Domain, RevokedCertificateDomain)
├── resource/ (ClientResource, CertificateResource, ServerStateResource)
├── security/ (TlsConfig, HttpRequestFilter, RoleAugmentor)
├── service/ (SecretEngineService, CertificateService, ClientRegisterStore)
├── service/job/ (PkcsSyncJob, RealmClientSyncJob, TlsConfigJob)
└── util/ (CertificateUtil)
```
</details>
