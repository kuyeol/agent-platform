import { spawnSync } from 'node:child_process'
import { rmSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url))
const docsDirectory = path.resolve(scriptDirectory, '..')
const generatedDirectory = path.join(docsDirectory, '.antora-generated')

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: docsDirectory,
    env: { ...process.env, CI: 'true' },
    encoding: 'utf8',
    shell: /\.(?:cmd|bat)$/i.test(command),
    stdio: 'inherit',
    windowsHide: true,
  })

  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(`${path.basename(command)} exited with status ${result.status}`)
}

try {
  run(process.execPath, ['scripts/prepare-antora-content.mjs'])
  const antora = path.join(docsDirectory, 'node_modules', '.bin', process.platform === 'win32' ? 'antora.cmd' : 'antora')
  run(antora, ['antora-playbook.yml'])
} finally {
  rmSync(generatedDirectory, { recursive: true, force: true })
}