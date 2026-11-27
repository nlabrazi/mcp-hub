import assert from 'node:assert/strict'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import test from 'node:test'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const svc = require('../dist/mcpService.cjs')

test('parseAntigravityConfig handles enabled and disabled servers', () => {
  const map = svc.parseAntigravityConfig(
    JSON.stringify({
      mcpServers: {
        context7: { disabled: false, serverUrl: 'https://mcp.context7.com/mcp' },
        nuxt: { serverUrl: 'https://nuxt.com/mcp' },
        grafana: { disabled: true, command: '/home/user/.local/bin/mcp-run' },
      },
    }),
  )
  assert.deepEqual(map, { context7: true, nuxt: true, grafana: false })
})

test('parseCodexConfig parses sections, subtables, and enabled flags', () => {
  const toml = `
[projects."/home/user/code"]
trust_level = "trusted"

[mcp_servers.context7]
url = "https://mcp.context7.com/mcp"

[mcp_servers.playwright]
command = "/home/user/.local/bin/mcp-run"
args = ["playwright"]

[mcp_servers.playwright.env]
FOO = "bar"

[mcp_servers.grafana]
command = "/home/user/.local/bin/mcp-run"
enabled = false
`
  const map = svc.parseCodexConfig(toml)
  assert.deepEqual(map, { context7: true, playwright: true, grafana: false })
})

test('writePlaywrightSettings preserves secrets and enforces 0600', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mcp-hub-test-'))
  try {
    const secretsPath = path.join(dir, 'secrets.env')
    fs.writeFileSync(
      secretsPath,
      [
        '# Comment',
        '# PLAYWRIGHT_MCP_BROWSER=chrome',
        '# PLAYWRIGHT_MCP_HEADLESS=1',
        'GRAFANA_URL=https://grafana.example.com',
        'GRAFANA_SERVICE_ACCOUNT_TOKEN=fake-test-token',
      ].join('\n'),
      { mode: 0o644 },
    )

    svc.writePlaywrightSettings(secretsPath, 'webkit', false)
    const content = fs.readFileSync(secretsPath, 'utf8')
    assert.match(content, /^PLAYWRIGHT_MCP_BROWSER=webkit$/m)
    assert.match(content, /^PLAYWRIGHT_MCP_HEADLESS=0$/m)
    assert.match(content, /^GRAFANA_SERVICE_ACCOUNT_TOKEN=fake-test-token$/m)

    const mode = fs.statSync(secretsPath).mode & 0o777
    assert.equal(mode, 0o600)

    const meta = svc.readSecretsMeta(secretsPath)
    assert.equal(meta.playwrightBrowser, 'webkit')
    assert.equal(meta.playwrightHeadless, false)
    assert.equal(meta.grafanaReady, true)
    assert.equal(meta.jenkinsReady, false)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('buildHubSnapshot detects sync vs drift across Antigravity and Codex', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mcp-hub-snap-'))
  try {
    const serversFile = path.join(dir, 'servers.json')
    const secretsFile = path.join(dir, 'secrets.env')
    const agyFile = path.join(dir, 'mcp_config.json')
    const codexFile = path.join(dir, 'config.toml')

    svc.writeRegistry(serversFile, {
      servers: {
        nuxt: { enabled: true, transport: 'http', url: 'https://nuxt.com/mcp' },
        grafana: { enabled: false, transport: 'stdio', command: '~/.local/bin/mcp-run', args: ['grafana'] },
      },
    })
    fs.writeFileSync(agyFile, JSON.stringify({ mcpServers: { nuxt: { disabled: false } } }))
    fs.writeFileSync(codexFile, '[mcp_servers.nuxt]\nurl = "https://nuxt.com/mcp"\n')

    const snapOk = svc.buildHubSnapshot({
      serversFile,
      secretsFile,
      antigravityConfigFile: agyFile,
      codexConfigFile: codexFile,
    })
    assert.equal(snapOk.allInSync, true)
    assert.equal(snapOk.servers.find((s) => s.name === 'grafana').missingSecrets, true)

    fs.writeFileSync(codexFile, '')
    const snapDrift = svc.buildHubSnapshot({
      serversFile,
      secretsFile,
      antigravityConfigFile: agyFile,
      codexConfigFile: codexFile,
    })
    assert.equal(snapDrift.allInSync, false)
    assert.equal(snapDrift.antigravity.inSync, true)
    assert.equal(snapDrift.codex.inSync, false)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
