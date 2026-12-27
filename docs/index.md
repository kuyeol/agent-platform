---
title: "Agent Platform 문서"
---

:::note[작성 예정]
이 포털은 현재 프로젝트 문서 스켈레톤입니다. 확인되지 않은 설명과 기술 세부는 작성 예정 상태로 유지합니다.
:::

## 주요 문서 바로가기

| 찾는 내용 | 시작 문서 |
| --- | --- |
| 프로젝트 전체 구조 | [아키텍처 개요](architecture/overview/) |
| 모듈 이관 맥락 | [이관 이야기](architecture/migration-story/) |
| 설계 근거 | [설계 의사결정](architecture/decisions/) |
| API 및 이벤트 | [통합 허브](api/) · [API Reference](api/reference/) |
| 서비스 및 플러그인 | 아래의 도메인별 모듈 문서 또는 사이드바의 Services·Plugins 항목 |

## 도메인별 모듈 문서

| 분류 | 모듈 | 요약 문서 |
| --- | --- | --- |
| AI | ai-chat-service | [문서](services/ai/ai-chat-service/) |
| AI | rag-service | [문서](services/ai/rag-service/) |
| Identity | auth-service | [문서](services/identity/auth-service/) |
| Identity | keycloak-user-query-service | [문서](services/identity/keycloak-user-query-service/) |
| Security | app-secret-manager | [문서](services/security/app-secret-manager/) |
| Security | vault-unseal-service | [문서](services/security/vault-unseal-service/) |
| Platform | storage-service | [문서](services/platform/storage-service/) |
| Platform | docker-agent | [문서](services/platform/docker-agent/) |
| Plugin | keycloak-kafka-spi | [문서](plugins/keycloak-kafka-spi/) |