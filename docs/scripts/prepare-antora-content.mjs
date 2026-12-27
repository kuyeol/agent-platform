import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url))
const docsDirectory = path.resolve(scriptDirectory, '..')
const repositoryDirectory = path.resolve(docsDirectory, '..')
const generatedDirectory = path.join(docsDirectory, '.antora-generated')
const pagesDirectory = path.join(generatedDirectory, 'modules', 'ROOT', 'pages')

function runGit(...args) {
  try {
    return execFileSync('git', args, {
      cwd: repositoryDirectory,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
  } catch {
    return ''
  }
}

function getRepositoryUrl() {
  const remote = runGit('config', '--get', 'remote.origin.url')
  const sshRemote = remote.match(/^git@([^:]+):(.+?)(?:\.git)?$/)
  if (sshRemote) return `https://${sshRemote[1]}/${sshRemote[2]}`
  return remote.replace(/\.git$/, '')
}

function getBranchName() {
  return process.env.GITHUB_REF_NAME || runGit('branch', '--show-current') || 'main'
}

function encodePath(value) {
  return value.split('/').map(encodeURIComponent).join('/')
}

function antoraPagePath(relativePath) {
  return relativePath.replace(/^services([/\\])security([/\\])vault-unseal-service(?=[/\\])/, 'services$1security$2vault')
}

function collectMarkdown(directory, relativeDirectory = '') {
  const results = []
  const excluded = new Set(['_templates', 'scripts', 'ui', 'node_modules', '.antora-generated'])

  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === 'DOCS_GUIDE.md' || entry.name === 'package.json' || entry.name === 'antora-playbook.yml') continue
    if (entry.isDirectory() && excluded.has(entry.name)) continue

    const relativePath = path.join(relativeDirectory, entry.name)
    const fullPath = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      results.push(...collectMarkdown(fullPath, relativePath))
    } else if (entry.isFile() && entry.name.endsWith('.md') && !relativePath.startsWith(`api${path.sep}specs${path.sep}`)) {
      results.push({ fullPath, relativePath })
    }
  }

  return results
}

function escapeHtml(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

function convertMkDocsBlocks(markdown) {
  const lines = markdown.split(/\r?\n/)
  const converted = []

  for (let index = 0; index < lines.length; index += 1) {
    const admonition = lines[index].match(/^!!!\s+(\w+)(?:\s+"([^"]+)")?\s*$/)
    if (admonition) {
      const body = []
      while (index + 1 < lines.length && (/^ {4}/.test(lines[index + 1]) || lines[index + 1] === '')) {
        index += 1
        body.push(lines[index].replace(/^ {4}/, ''))
      }
      const title = admonition[2] || admonition[1]
      converted.push(`<aside class="admonition admonition-${admonition[1]}">\n<strong>${escapeHtml(title)}</strong>\n\n${body.join('\n').trim()}\n</aside>`)
      continue
    }

    const details = lines[index].match(/^\?\?\?\s+\w+\s+"([^"]+)"\s*$/)
    if (details) {
      const body = []
      while (index + 1 < lines.length && (/^ {4}/.test(lines[index + 1]) || lines[index + 1] === '')) {
        index += 1
        body.push(lines[index].replace(/^ {4}/, ''))
      }
      const code = body.join('\n').replace(/^```[^\n]*\n|\n```\s*$/g, '')
      converted.push(`<details>\n<summary>${escapeHtml(details[1])}</summary>\n<pre><code>${escapeHtml(code.trim())}</code></pre>\n</details>`)
      continue
    }

    const mermaid = lines[index].match(/^```mermaid\s*$/)
    if (mermaid) {
      const diagram = []
      while (index + 1 < lines.length && !/^```\s*$/.test(lines[index + 1])) {
        index += 1
        diagram.push(lines[index])
      }
      if (index + 1 < lines.length) index += 1
      converted.push(`<pre class="mermaid">${escapeHtml(diagram.join('\n'))}</pre>`)
      continue
    }

    converted.push(lines[index])
  }

  return converted.join('\n')
}

function replaceLocalMarkdownLinks(asciidoc) {
  return asciidoc.replace(/(?:link:|xref:)?([^\s\[\]]+)\.(md|adoc)(#[^\s\[\]]+)?\[([^\]]*)\]/g, (_match, target, extension, fragment = '', label) => {
    if (/^(?:https?:|mailto:|\/\/)/i.test(target)) return `link:${target}.${extension}${fragment}[${label}]`
    return `xref:${target}.adoc${fragment}[${label}]`
  })
}

function addEditPageLink(markdown, editUrl) {
  const lines = markdown.split(/\r?\n/)
  const titleIndex = lines.findIndex((line) => /^#\s+/.test(line))
  const link = `<aside class="page-actions"><a class="page-edit-link" href="${escapeHtml(editUrl)}" target="_blank" rel="noopener noreferrer">Edit this Page</a></aside>`
  lines.splice(titleIndex < 0 ? 0 : titleIndex + 1, 0, '', link, '')
  return lines.join('\n')
}

function makeSearchIndex(files) {
  return files.map(({ fullPath, relativePath }) => {
    const markdown = readFileSync(fullPath, 'utf8')
    const title = markdown.match(/^#\s+(.+)$/m)?.[1]?.trim() || relativePath
    const generatedPath = antoraPagePath(relativePath).replaceAll(path.sep, '/')
    const pagePath = generatedPath.replace(/(?:^|\/)index\.md$/, '/').replace(/\.md$/, '/')
    const text = markdown
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/<[^>]*>/g, ' ')
      .replace(/[\[#*_`>|]/g, ' ')
      .replace(/\s+/g, ' ')
      .toLocaleLowerCase('ko')
    return {
      title,
      section: path.dirname(relativePath).split(path.sep).join('/'),
      href: `agent-platform/1/${pagePath.replace(/^\/+/, '')}`,
      text,
    }
  })
}

function makeNavigation(files) {
  const pages = new Set(files.map(({ relativePath }) => antoraPagePath(relativePath).replaceAll(path.sep, '/').replace(/\.md$/, '.adoc')))
  const lines = []
  const link = (level, page, label) => {
    if (pages.has(page)) lines.push(`${'*'.repeat(level)} xref:${page}[${label}]`)
  }
  const group = (level, label) => lines.push(`${'*'.repeat(level)} ${label}`)

  link(1, 'index.adoc', '개요')
  group(1, '아키텍처')
  link(2, 'architecture/overview.adoc', '전체 구조')
  link(2, 'architecture/migration-story.adoc', '이관 이야기')
  link(2, 'architecture/decisions.adoc', '설계 의사결정')
  group(1, '참조')
  link(2, 'api/index.adoc', 'API 및 이벤트')
  group(2, 'Services')

  const serviceGroups = [
    ['ai', 'AI', ['ai-chat-service', 'rag-service']],
    ['identity', 'Identity', ['auth-service', 'keycloak-user-query-service']],
    ['security', 'Security', ['app-secret-manager', 'vault-unseal-service']],
    ['platform', 'Platform', ['storage-service', 'docker-agent']],
  ]
  const modulePages = [
    ['index', '요약 및 API'],
    ['internals', '내부 구현'],
    ['flow', '실행 흐름'],
    ['hardening', '하드닝'],
  ]

  for (const [directory, category, modules] of serviceGroups) {
    group(3, category)
    for (const moduleName of modules) {
      group(4, moduleName)
      const pageModuleName = moduleName === 'vault-unseal-service' ? 'vault' : moduleName
      for (const [fileName, label] of modulePages) {
        link(5, `services/${directory}/${pageModuleName}/${fileName}.adoc`, label)
      }
    }
  }

  group(2, 'Plugins')
  group(3, 'keycloak-kafka-spi')
  for (const [fileName, label] of modulePages) {
    link(4, `plugins/keycloak-kafka-spi/${fileName}.adoc`, label)
  }
  link(1, 'hardening/index.adoc', '하드닝 로드맵')
  return `${lines.join('\n')}\n`
}

const remoteUrl = getRepositoryUrl()
if (!remoteUrl.startsWith('https://github.com/')) {
  throw new Error('Edit-page URL 생성에 사용할 GitHub origin을 찾지 못했습니다.')
}

rmSync(generatedDirectory, { recursive: true, force: true })
mkdirSync(pagesDirectory, { recursive: true })

const markdownFiles = collectMarkdown(docsDirectory).sort((left, right) => left.relativePath.localeCompare(right.relativePath))
const branch = encodeURIComponent(getBranchName())
const temporaryDirectory = path.join(generatedDirectory, '.source')
mkdirSync(temporaryDirectory, { recursive: true })

for (const { fullPath, relativePath } of markdownFiles) {
  const normalizedPath = relativePath.split(path.sep).join('/')
  const generatedRelativePath = antoraPagePath(relativePath)
  const destination = path.join(pagesDirectory, generatedRelativePath.replace(/\.md$/, '.adoc'))
  const temporarySource = path.join(temporaryDirectory, relativePath)
  mkdirSync(path.dirname(destination), { recursive: true })
  mkdirSync(path.dirname(temporarySource), { recursive: true })

  const editUrl = `${remoteUrl}/edit/${branch}/docs/${encodePath(normalizedPath)}`
  const markdown = addEditPageLink(convertMkDocsBlocks(readFileSync(fullPath, 'utf8')), editUrl)
  const adjustedMarkdown = markdown
    .replace(/(\]\([^)]*?)\.md([#][^)]*)?\)/g, '$1.adoc$2')
    .replace(/(\]\([^)]*?)vault-unseal-service\//g, '$1vault/')
  writeFileSync(temporarySource, adjustedMarkdown, 'utf8')
  const converter = process.platform === 'win32' ? 'kramdoc.bat' : 'kramdoc'
  const converterArguments = [
    '--format=GFM',
    '--wrap=ventilate',
    '--no-html-to-native',
    `--attribute=page-edit-url=${editUrl}`,
    `--output=${destination}`,
    temporarySource,
  ]
  if (normalizedPath.startsWith('services/security/vault-unseal-service/')) {
    const alias = normalizedPath.replace(/\.md$/, '.adoc')
    converterArguments.push(`--attribute=page-aliases=${alias}`)
  }
  const result = spawnSync(converter, converterArguments, {
    cwd: docsDirectory,
    encoding: 'utf8',
    shell: process.platform === 'win32',
    windowsHide: true,
  })

  if (result.error || result.status !== 0) {
    throw new Error(`kramdoc 변환 실패: ${normalizedPath}\n${result.error?.message || result.stderr || `exit ${result.status}`}`)
  }

  writeFileSync(destination, replaceLocalMarkdownLinks(readFileSync(destination, 'utf8')), 'utf8')
}

writeFileSync(path.join(generatedDirectory, 'antora.yml'), [
  'name: agent-platform',
  'title: Agent Platform',
  'version: "1"',
  'start_page: ROOT:index.adoc',
  'nav:',
  '  - modules/ROOT/nav.adoc',
  '',
].join('\n'), 'utf8')
writeFileSync(path.join(generatedDirectory, 'modules', 'ROOT', 'nav.adoc'), makeNavigation(markdownFiles), 'utf8')
const supplementalDirectory = path.join(generatedDirectory, 'ui', 'js')
mkdirSync(supplementalDirectory, { recursive: true })
writeFileSync(
  path.join(supplementalDirectory, 'docs-search-index.js'),
  `window.DOCS_SEARCH_INDEX = ${JSON.stringify(makeSearchIndex(markdownFiles))};\n`,
  'utf8',
)
console.log(`Prepared ${markdownFiles.length} Antora pages.`)