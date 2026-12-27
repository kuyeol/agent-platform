import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const docsDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outputDirectory = path.join(docsDirectory, 'dist')
const repository = process.env.GITHUB_REPOSITORY ?? 'kuyeol/agent-platform-v2'
const [repositoryOwner, repositoryName] = repository.split('/')
const siteOrigin = `https://${repositoryOwner}.github.io`
const basePath = repositoryName.toLowerCase() === `${repositoryOwner.toLowerCase()}.github.io`
  ? '/'
  : `/${repositoryName}/`
const htmlFiles = []
const publicMarkdownPaths = new Set()

function collectHtml(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const filePath = path.join(directory, entry.name)
    if (entry.isDirectory()) collectHtml(filePath)
    else if (entry.isFile() && entry.name.endsWith('.html')) htmlFiles.push(filePath)
  }
}

function collectPublicMarkdown(directory, relativeDirectory = '') {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const relativePath = path.posix.join(relativeDirectory, entry.name)
    if (entry.isDirectory()) {
      if (!['_templates', 'hardening', 'node_modules', 'scalar-api', 'src', '.astro'].includes(entry.name)) {
        collectPublicMarkdown(path.join(directory, entry.name), relativePath)
      }
    } else if (entry.isFile() && entry.name.endsWith('.md') && entry.name !== 'DOCS_GUIDE.md' && entry.name !== 'hardening.md') {
      publicMarkdownPaths.add(relativePath)
    }
  }
}

function routeFromMarkdown(sourcePath) {
  return sourcePath.replace(/\.md$/i, '').replace(/(^|\/)index$/i, '')
}

function getPageUrl(filePath) {
  const relativePath = path.relative(outputDirectory, filePath).split(path.sep).join('/')
  if (relativePath === 'index.html') return new URL(basePath, siteOrigin)
  if (relativePath.endsWith('/index.html')) {
    return new URL(`${basePath}${relativePath.slice(0, -'index.html'.length)}`, siteOrigin)
  }
  return new URL(`${basePath}${relativePath}`, siteOrigin)
}

function getOutputPath(url) {
  let pathname = decodeURIComponent(url.pathname)
  if (pathname === basePath.slice(0, -1)) pathname = basePath
  if (!pathname.startsWith(basePath)) return undefined
  if (pathname === `${basePath}404/`) return path.join(outputDirectory, '404.html')

  const relativePath = pathname.slice(basePath.length)
  const outputPath = path.resolve(outputDirectory, relativePath)
  if (!outputPath.startsWith(`${outputDirectory}${path.sep}`) && outputPath !== outputDirectory) return undefined

  if (pathname.endsWith('/')) return path.join(outputPath, 'index.html')
  if (existsSync(outputPath)) return outputPath
  return path.join(outputPath, 'index.html')
}

function decodeHtmlAttribute(value) {
  return value
    .replaceAll('&amp;', '&')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
}

function collectIds(html) {
  return new Set([...html.matchAll(/\b(?:id|name)=["']([^"']+)["']/g)].map((match) => match[1]))
}

if (!existsSync(outputDirectory)) throw new Error('Build output is missing; run `npm run build` first.')
collectHtml(outputDirectory)
collectPublicMarkdown(docsDirectory)
if (htmlFiles.length < publicMarkdownPaths.size + 3) {
  throw new Error(`Expected output for ${publicMarkdownPaths.size} public Markdown pages and the API entry, found ${htmlFiles.length} HTML files.`)
}

const fileContent = new Map(htmlFiles.map((filePath) => [filePath, readFileSync(filePath, 'utf8')]))
const idsByFile = new Map([...fileContent].map(([filePath, html]) => [filePath, collectIds(html)]))
const failures = []

for (const sourcePath of publicMarkdownPaths) {
  const route = routeFromMarkdown(sourcePath)
  const outputPath = route ? path.join(outputDirectory, route, 'index.html') : path.join(outputDirectory, 'index.html')
  if (!existsSync(outputPath)) failures.push(`${sourcePath}: Starlight page was not generated`)
}

for (const [filePath, html] of fileContent) {
  const relativePath = path.relative(outputDirectory, filePath).split(path.sep).join('/')
  if (/xref:|!!!\s+info|\?\?\?\s+note|redoc-api-reference|<iframe\b/i.test(html)) {
    failures.push(`${relativePath}: legacy markup or embedded API renderer found`)
  }
  if (/\b(?:href|src)=["'][^"']+\.md(?:[#?][^"']*)?["']/i.test(html)) {
    failures.push(`${relativePath}: a browser link still targets a Markdown source file`)
  }

  const pageUrl = getPageUrl(filePath)
  for (const [, attribute, rawValue] of html.matchAll(/\b(href|src)=["']([^"']+)["']/gi)) {
    const value = decodeHtmlAttribute(rawValue)
    if (/^(?:#|data:|mailto:|tel:|javascript:|blob:)/i.test(value)) {
      if (value.startsWith('#')) {
        const fragment = decodeURIComponent(value.slice(1))
        if (fragment && !idsByFile.get(filePath)?.has(fragment)) {
          failures.push(`${relativePath}: missing in-page anchor #${fragment}`)
        }
      }
      continue
    }

    let targetUrl
    try {
      targetUrl = new URL(value, pageUrl)
    } catch {
      failures.push(`${relativePath}: invalid ${attribute} URL ${value}`)
      continue
    }
    if (targetUrl.origin !== siteOrigin) continue

    const targetPath = getOutputPath(targetUrl)
    if (!targetPath || !existsSync(targetPath)) {
      failures.push(`${relativePath}: missing local target ${targetUrl.pathname}`)
      continue
    }

    if (targetUrl.hash && targetPath.endsWith('.html')) {
      const fragment = decodeURIComponent(targetUrl.hash.slice(1))
      if (fragment && !idsByFile.get(targetPath)?.has(fragment)) {
        failures.push(`${relativePath}: ${targetUrl.pathname} is missing anchor #${fragment}`)
      }
    }
  }
}

const apiOperationPath = path.join(outputDirectory, 'api', 'openapi', 'operations', 'sampleoperation', 'index.html')
const apiOperation = fileContent.get(apiOperationPath) ?? ''
if (!apiOperation.includes('sl-openapi-operation-method-badge')) failures.push('API method badge is missing.')
if (!apiOperation.includes('data-openapi-snippet-id="shell:curl"')) failures.push('REST curl example is missing.')
if (!apiOperation.includes('sl-openapi-key-required') || !apiOperation.includes('sampleId')) {
  failures.push('Required API parameter rendering is missing.')
}
if (!apiOperation.includes('>limit</strong>') || !apiOperation.includes('sl-openapi-type')) {
  failures.push('Optional parameter or schema type rendering is missing.')
}
if ([...apiOperation.matchAll(/data-openapi-snippet-id=/g)].length !== 1) {
  failures.push('API operation must render exactly one REST example.')
}
if (!existsSync(path.join(outputDirectory, 'pagefind', 'pagefind.js'))) failures.push('Pagefind search output is missing.')
if (!existsSync(path.join(outputDirectory, 'api', 'openapi', 'index.html'))) failures.push('starlight-openapi reference page is missing.')

if (failures.length) {
  console.error(failures.join('\n'))
  process.exitCode = 1
} else {
  console.log(`Validated ${htmlFiles.length} HTML files, local links and anchors, API Reference, and Pagefind.`)
}