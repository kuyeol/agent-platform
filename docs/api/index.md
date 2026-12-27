---
title: "API 및 이벤트 허브"
---

:::note[작성 예정]
확인된 REST 계약과 이벤트 계약을 모듈별로 연결합니다.
:::

## 상세 API Reference

요청·파라미터·응답 예시를 기록할 공통 구조는 [API Reference](reference/)를 사용합니다.

## REST API 통합 목록

| 모듈 | Method | Path | 인증 | 설명 | 명세 |
| --- | --- | --- | --- | --- | --- |
| [작성 예정] | [작성 예정] | [작성 예정] | [작성 예정] | [작성 예정] | [작성 예정] |

## Kafka 토픽 통합 목록

| 모듈 | 토픽 | 방향 | Payload | 그룹 / 인증 | 확인 정책 |
| --- | --- | --- | --- | --- | --- |
| [작성 예정] | [작성 예정] | [작성 예정] | [작성 예정] | [작성 예정] | [작성 예정] |

## OpenAPI 명세 추가 방법

1. 검증된 모듈 명세를 해당 모듈의 문서 디렉터리에 보관합니다.
2. 공개 가능한 정보만 포함하고 실제 내부 주소, 자격 증명, 사용자 데이터는 넣지 않습니다.
3. 모듈 명세를 추가할 때 `docs/astro.config.mjs`의 `starlightOpenAPI` 설정에 해당 파일과 탐색 경로를 등록합니다.
4. `npm run build`로 생성된 API Reference 페이지와 Pages 하위 경로를 확인합니다.

현재 `docs/scalar-api/openapi.yaml`은 명시적인 샘플이며 실제 서비스 명세가 아닙니다.

### 안전한 요청 예시

```bash
curl --request GET 'https://api.example.com/[작성 예정]' \
  --header 'Authorization: Bearer <ACCESS_TOKEN>'
```

토큰 표시는 코드 형식의 `<ACCESS_TOKEN>`만 사용하며 실제 토큰을 문서에 넣지 않습니다.