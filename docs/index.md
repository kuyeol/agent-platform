# Agent Platform 문서

!!! info "작성 예정"
    이 포털은 현재 프로젝트 문서 스켈레톤입니다. 확인되지 않은 설명과 기술 세부는 작성 예정 상태로 유지합니다.

## 주요 문서 바로가기

| 찾는 내용 | 시작 문서 |
| --- | --- |
| 프로젝트 전체 구조 | [아키텍처 개요](architecture/overview.md) |
| 모듈 이관 맥락 | [이관 이야기](architecture/migration-story.md) |
| 설계 근거 | [설계 의사결정](architecture/decisions.md) |
| API 및 이벤트 | [API 및 이벤트 문서](api/index.md) |
| 서비스 및 플러그인 | 아래의 도메인별 모듈 문서 또는 사이드바의 참조 항목 |
| 보안 개선 항목 | [하드닝 로드맵](hardening/index.md) |

## 도메인별 모듈 문서

| 분류 | 모듈 | 요약 문서 |
| --- | --- | --- |
| AI | ai-chat-service | [문서](services/ai/ai-chat-service/index.md) |
| AI | rag-service | [문서](services/ai/rag-service/index.md) |
| Identity | auth-service | [문서](services/identity/auth-service/index.md) |
| Identity | keycloak-user-query-service | [문서](services/identity/keycloak-user-query-service/index.md) |
| Security | app-secret-manager | [문서](services/security/app-secret-manager/index.md) |
| Security | vault-unseal-service | [문서](services/security/vault-unseal-service/index.md) |
| Platform | storage-service | [문서](services/platform/storage-service/index.md) |
| Platform | docker-agent | [문서](services/platform/docker-agent/index.md) |
| Plugin | keycloak-kafka-spi | [문서](plugins/keycloak-kafka-spi/index.md) |