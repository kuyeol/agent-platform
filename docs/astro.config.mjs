import starlight from '@astrojs/starlight'
import { defineConfig } from 'astro/config'
import starlightOpenAPI, { openAPISidebarGroups } from 'starlight-openapi'
import { mermaidScript } from './src/scripts/mermaid.js'

const repository = process.env.GITHUB_REPOSITORY ?? 'kuyeol/agent-platform-v2'
const [repositoryOwner, repositoryName] = repository.split('/')
const site = `https://${repositoryOwner}.github.io`
const base = repositoryName.toLowerCase() === `${repositoryOwner.toLowerCase()}.github.io`
  ? '/'
  : `/${repositoryName}`

export default defineConfig({
  site,
  base,
  outDir: './dist',
  integrations: [
    starlight({
      title: 'Agent Platform 문서',
      description: '멀티모듈 저장소의 문서 포털',
      defaultLocale: 'root',
      locales: {
        root: { label: '한국어', lang: 'ko' },
      },
      social: [
        {
          icon: 'github',
          label: 'GitHub',
          href: `https://github.com/${repository}`,
        },
      ],
      customCss: ['./src/styles/custom.css'],
      plugins: [
        starlightOpenAPI([
          {
            base: 'api/openapi',
            schema: './scalar-api/openapi.yaml',
            sidebar: { label: 'API Reference', collapsed: false },
            snippets: {
              operation: {
                clients: { shell: ['curl'] },
                default: { target: 'shell', client: 'curl' },
              },
            },
          },
        ]),
      ],
      sidebar: [
        ...openAPISidebarGroups,
        { label: '개요', link: '/' },
        {
          label: '아키텍처',
          items: [
            { label: '전체 시스템 구조', link: '/architecture/overview/' },
            { label: '이관 이야기', link: '/architecture/migration-story/' },
            { label: '설계 의사결정', link: '/architecture/decisions/' },
          ],
        },
        {
          label: 'API 및 이벤트',
          items: [
            { label: '통합 허브', link: '/api/' },
            { label: 'API Reference 안내', link: '/api/reference/' },
          ],
        },
        {
          label: 'Services',
          items: [
            {
              label: 'AI',
              items: [
                { label: 'ai-chat-service', items: [{ autogenerate: { directory: 'services/ai/ai-chat-service' } }] },
                { label: 'rag-service', items: [{ autogenerate: { directory: 'services/ai/rag-service' } }] },
              ],
            },
            {
              label: 'Identity',
              items: [
                { label: 'auth-service', items: [{ autogenerate: { directory: 'services/identity/auth-service' } }] },
                { label: 'keycloak-user-query-service', items: [{ autogenerate: { directory: 'services/identity/keycloak-user-query-service' } }] },
              ],
            },
            {
              label: 'Security',
              items: [
                { label: 'app-secret-manager', items: [{ autogenerate: { directory: 'services/security/app-secret-manager' } }] },
                { label: 'vault-unseal-service', items: [{ autogenerate: { directory: 'services/security/vault-unseal-service' } }] },
              ],
            },
            {
              label: 'Platform',
              items: [
                { label: 'storage-service', items: [{ autogenerate: { directory: 'services/platform/storage-service' } }] },
                { label: 'docker-agent', items: [{ autogenerate: { directory: 'services/platform/docker-agent' } }] },
              ],
            },
          ],
        },
        {
          label: 'Plugins',
          items: [
            {
              label: 'keycloak-kafka-spi',
              items: [{ autogenerate: { directory: 'plugins/keycloak-kafka-spi' } }],
            },
          ],
        },
      ],
    }),
    {
      name: 'starlight-mermaid-client',
      hooks: {
        'astro:config:setup': ({ injectScript }) => injectScript('page', mermaidScript),
      },
    },
  ],
})