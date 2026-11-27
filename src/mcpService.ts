import { execFile, spawn } from 'node:child_process'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

export type TransportType = 'http' | 'stdio'
export type PlaywrightBrowser = 'chrome' | 'firefox' | 'webkit'

export interface McpServerSpec {
  enabled: boolean
  transport: TransportType
  url?: string
  command?: string
  args?: string[]
  description?: string
}

export interface McpRegistry {
  servers: Record<string, McpServerSpec>
}

export interface SecretsMeta {
  exists: boolean
  perms: string | null
  playwrightBrowser: PlaywrightBrowser
  playwrightHeadless: boolean
  grafanaReady: boolean
  jenkinsReady: boolean
}

export interface ServerState {
  name: string
  spec: McpServerSpec
  antigravityEnabled: boolean
  codexEnabled: boolean
  inSync: boolean
  missingSecrets: boolean
}

export interface HubSnapshot {
  serversFile: string
  secretsFile: string
  servers: ServerState[]
  antigravity: {
    configExists: boolean
    activeCount: number
    inSync: boolean
  }
  codex: {
    configExists: boolean
    activeCount: number
    inSync: boolean
  }
  secrets: SecretsMeta
  allInSync: boolean
  error?: string
}

export interface ProbeResult {
  ok: boolean
  toolCount?: number
  sampleTools?: string[]
  latencyMs: number
  error?: string
}

export function expandHome(inputPath: string): string {
  if (!inputPath) return inputPath
  if (inputPath === '~') return os.homedir()
  if (inputPath.startsWith('~/')) {
    return path.join(os.homedir(), inputPath.slice(2))
  }
  return inputPath
}

export function buildEnv(baseEnv: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const home = os.homedir()
  const extraPaths = [path.join(home, '.local', 'bin')]
  const nvmDir = path.join(home, '.nvm', 'versions', 'node')
  if (fs.existsSync(nvmDir)) {
    try {
      const versions = fs
        .readdirSync(nvmDir)
        .filter((d) => fs.existsSync(path.join(nvmDir, d, 'bin')))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      if (versions.length > 0) {
        extraPaths.push(path.join(nvmDir, versions[versions.length - 1], 'bin'))
      }
    } catch {
      // ignore nvm lookup errors
    }
  }
  const currentPath = baseEnv.PATH ?? '/usr/local/bin:/usr/bin:/bin'
  const merged = [...extraPaths, currentPath].join(path.delimiter)
  return {
    ...baseEnv,
    PATH: merged,
    NPM_CONFIG_UPDATE_NOTIFIER: 'false',
    NO_UPDATE_NOTIFIER: '1',
  }
}

export function readRegistry(serversFile: string): McpRegistry {
  const resolved = expandHome(serversFile)
  if (!fs.existsSync(resolved)) {
    return { servers: {} }
  }
  const raw = fs.readFileSync(resolved, 'utf8')
  const parsed = JSON.parse(raw) as Partial<McpRegistry>
  if (!parsed || typeof parsed.servers !== 'object' || parsed.servers === null) {
    throw new Error(`Format invalide dans ${resolved} (cle 'servers' attendue)`)
  }
  return { servers: parsed.servers }
}

export function writeRegistry(serversFile: string, registry: McpRegistry): void {
  const resolved = expandHome(serversFile)
  fs.mkdirSync(path.dirname(resolved), { recursive: true })
  const tmpPath = `${resolved}.tmp.${process.pid}`
  fs.writeFileSync(tmpPath, `${JSON.stringify(registry, null, 2)}\n`, 'utf8')
  fs.renameSync(tmpPath, resolved)
}

export function parseAntigravityConfig(jsonText: string): Record<string, boolean> {
  if (!jsonText.trim()) return {}
  try {
    const parsed = JSON.parse(jsonText) as {
      mcpServers?: Record<string, { disabled?: boolean }>
    }
    const result: Record<string, boolean> = {}
    if (parsed.mcpServers && typeof parsed.mcpServers === 'object') {
      for (const [name, cfg] of Object.entries(parsed.mcpServers)) {
        result[name] = cfg?.disabled !== true
      }
    }
    return result
  } catch {
    return {}
  }
}

export function parseCodexConfig(tomlText: string): Record<string, boolean> {
  const result: Record<string, boolean> = {}
  let currentServer: string | null = null
  let inSubtable = false

  for (const rawLine of tomlText.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue

    if (line.startsWith('[')) {
      const topMatch = line.match(/^\[mcp_servers\.(?:"([^"]+)"|'([^']+)'|([A-Za-z0-9_-]+))\]$/)
      if (topMatch) {
        currentServer = topMatch[1] ?? topMatch[2] ?? topMatch[3]
        inSubtable = false
        if (!(currentServer in result)) {
          result[currentServer] = true
        }
        continue
      }
      const subMatch = line.match(/^\[mcp_servers\.(?:"([^"]+)"|'([^']+)'|([A-Za-z0-9_-]+))\..+\]$/)
      if (subMatch) {
        currentServer = subMatch[1] ?? subMatch[2] ?? subMatch[3]
        inSubtable = true
        if (!(currentServer in result)) {
          result[currentServer] = true
        }
        continue
      }
      currentServer = null
      inSubtable = false
      continue
    }

    if (currentServer && !inSubtable) {
      const enabledMatch = line.match(/^enabled\s*=\s*(true|false)\b/)
      if (enabledMatch) {
        result[currentServer] = enabledMatch[1] === 'true'
      }
    }
  }

  return result
}

export function parseEnvValues(content: string): Record<string, string> {
  const values: Record<string, string> = {}
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const match = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)=(.*)$/)
    if (!match) continue
    let val = match[2].trim()
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1)
    }
    values[match[1]] = val
  }
  return values
}

export function readSecretsMeta(secretsFile: string): SecretsMeta {
  const resolved = expandHome(secretsFile)
  if (!fs.existsSync(resolved)) {
    return {
      exists: false,
      perms: null,
      playwrightBrowser: 'chrome',
      playwrightHeadless: true,
      grafanaReady: false,
      jenkinsReady: false,
    }
  }
  const content = fs.readFileSync(resolved, 'utf8')
  const stat = fs.statSync(resolved)
  const perms = (stat.mode & 0o777).toString(8)
  const values = parseEnvValues(content)

  const rawBrowser = values.PLAYWRIGHT_MCP_BROWSER
  const playwrightBrowser: PlaywrightBrowser =
    rawBrowser === 'firefox' || rawBrowser === 'webkit' ? rawBrowser : 'chrome'

  const rawHeadless = values.PLAYWRIGHT_MCP_HEADLESS
  const playwrightHeadless = rawHeadless === undefined ? true : rawHeadless === '1' || rawHeadless === 'true'

  return {
    exists: true,
    perms,
    playwrightBrowser,
    playwrightHeadless,
    grafanaReady: Boolean(values.GRAFANA_URL && values.GRAFANA_SERVICE_ACCOUNT_TOKEN),
    jenkinsReady: Boolean(values.JENKINS_URL && values.JENKINS_USER && values.JENKINS_API_TOKEN),
  }
}

export function updateEnvKey(content: string, key: string, value: string): string {
  const lines = content.split(/\r?\n/)
  const activeRegex = new RegExp(`^\\s*(?:export\\s+)?${key}=`)
  const commentedRegex = new RegExp(`^\\s*#\\s*(?:export\\s+)?${key}=`)

  let replaced = false
  const updated = lines.map((line) => {
    if (!replaced && activeRegex.test(line)) {
      replaced = true
      return `${key}=${value}`
    }
    return line
  })

  if (!replaced) {
    for (let i = 0; i < updated.length; i += 1) {
      if (commentedRegex.test(updated[i])) {
        updated[i] = `${key}=${value}`
        replaced = true
        break
      }
    }
  }

  if (!replaced) {
    if (updated.length > 0 && updated[updated.length - 1] !== '') {
      updated.push('')
    }
    updated.push(`${key}=${value}`)
  }

  return `${updated.join('\n').replace(/\n*$/, '')}\n`
}

export function writePlaywrightSettings(
  secretsFile: string,
  browser: PlaywrightBrowser,
  headless: boolean,
): void {
  const resolved = expandHome(secretsFile)
  fs.mkdirSync(path.dirname(resolved), { recursive: true })
  const existing = fs.existsSync(resolved) ? fs.readFileSync(resolved, 'utf8') : ''
  let next = updateEnvKey(existing, 'PLAYWRIGHT_MCP_BROWSER', browser)
  next = updateEnvKey(next, 'PLAYWRIGHT_MCP_HEADLESS', headless ? '1' : '0')
  fs.writeFileSync(resolved, next, { encoding: 'utf8', mode: 0o600 })
  try {
    fs.chmodSync(resolved, 0o600)
  } catch {
    // best-effort chmod
  }
}

export function buildHubSnapshot(options: {
  serversFile: string
  secretsFile: string
  antigravityConfigFile?: string
  codexConfigFile?: string
}): HubSnapshot {
  const serversFile = expandHome(options.serversFile)
  const secretsFile = expandHome(options.secretsFile)
  const agyPath = expandHome(options.antigravityConfigFile ?? '~/.gemini/config/mcp_config.json')
  const codexPath = expandHome(options.codexConfigFile ?? '~/.codex/config.toml')

  const agyExists = fs.existsSync(agyPath)
  const codexExists = fs.existsSync(codexPath)
  const agyMap = agyExists ? parseAntigravityConfig(fs.readFileSync(agyPath, 'utf8')) : {}
  const codexMap = codexExists ? parseCodexConfig(fs.readFileSync(codexPath, 'utf8')) : {}
  const secrets = readSecretsMeta(secretsFile)

  let registry: McpRegistry = { servers: {} }
  let error: string | undefined
  try {
    registry = readRegistry(serversFile)
  } catch (err) {
    error = err instanceof Error ? err.message : String(err)
  }

  let agyInSync = true
  let codexInSync = true

  const servers: ServerState[] = Object.entries(registry.servers).map(([name, spec]) => {
    const expected = Boolean(spec.enabled)
    const antigravityEnabled = agyMap[name] === true
    const codexEnabled = codexMap[name] === true
    if (antigravityEnabled !== expected) agyInSync = false
    if (codexEnabled !== expected) codexInSync = false

    const missingSecrets =
      (name === 'grafana' && !secrets.grafanaReady) || (name === 'jenkins' && !secrets.jenkinsReady)

    return {
      name,
      spec,
      antigravityEnabled,
      codexEnabled,
      inSync: antigravityEnabled === expected && codexEnabled === expected,
      missingSecrets,
    }
  })

  const agyActiveCount = Object.values(agyMap).filter(Boolean).length
  const codexActiveCount = Object.values(codexMap).filter(Boolean).length

  return {
    serversFile,
    secretsFile,
    servers,
    antigravity: {
      configExists: agyExists,
      activeCount: agyActiveCount,
      inSync: agyInSync,
    },
    codex: {
      configExists: codexExists,
      activeCount: codexActiveCount,
      inSync: codexInSync,
    },
    secrets,
    allInSync: agyInSync && codexInSync,
    error,
  }
}

export async function runSyncAndChezmoi(options: {
  serversFile: string
  syncCommand: string
  chezmoiReadd: boolean
  log?: (line: string) => void
}): Promise<{ ok: boolean; output: string; error?: string }> {
  const env = buildEnv()
  const logs: string[] = []
  const writeLog = (msg: string) => {
    logs.push(msg)
    options.log?.(msg)
  }

  if (options.chezmoiReadd) {
    const resolvedServers = expandHome(options.serversFile)
    try {
      const { stdout, stderr } = await execFileAsync('chezmoi', ['re-add', resolvedServers], {
        env,
        timeout: 10_000,
      })
      writeLog(`[chezmoi] re-add OK (${resolvedServers})`)
      if (stdout.trim()) writeLog(stdout.trim())
      if (stderr.trim()) writeLog(stderr.trim())
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      writeLog(`[chezmoi] re-add ignore: ${msg}`)
    }
  }

  const syncBin = expandHome(options.syncCommand)
  try {
    const { stdout, stderr } = await execFileAsync(syncBin, [], {
      env,
      timeout: 45_000,
    })
    if (stdout.trim()) writeLog(stdout.trim())
    if (stderr.trim()) writeLog(stderr.trim())
    return { ok: true, output: logs.join('\n') }
  } catch (err) {
    const errorObj = err as { message?: string; stdout?: string; stderr?: string }
    const detail = [errorObj.stderr, errorObj.stdout, errorObj.message].filter(Boolean).join('\n').trim()
    writeLog(`[mcp-sync] ECHEC:\n${detail}`)
    return { ok: false, output: logs.join('\n'), error: detail || 'Echec de mcp-sync' }
  }
}

function parseJsonRpcPayload(text: string): { result?: { tools?: Array<{ name: string }> }; error?: { message?: string } } | null {
  const trimmed = text.trim()
  if (!trimmed) return null
  if (trimmed.startsWith('{')) {
    return JSON.parse(trimmed)
  }
  for (const line of trimmed.split(/\r?\n/)) {
    if (line.startsWith('data:')) {
      const data = line.slice(5).trim()
      if (data.startsWith('{')) {
        return JSON.parse(data)
      }
    }
  }
  return null
}

async function probeHttpServer(url: string): Promise<ProbeResult> {
  const started = Date.now()
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    }
    const resp = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/list',
        params: {},
      }),
      signal: AbortSignal.timeout(8000),
    })

    if (!resp.ok) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        error: `HTTP ${resp.status} ${resp.statusText}`,
      }
    }

    const bodyText = await resp.text()
    const payload = parseJsonRpcPayload(bodyText)
    if (payload?.result?.tools) {
      const names = payload.result.tools.map((t) => t.name)
      return {
        ok: true,
        toolCount: names.length,
        sampleTools: names.slice(0, 5),
        latencyMs: Date.now() - started,
      }
    }

    // Fallback: some Streamable HTTP servers require initialize before tools/list
    const initResp = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'mcp-hub', version: '0.1.0' },
        },
      }),
      signal: AbortSignal.timeout(8000),
    })
    if (!initResp.ok) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        error: `HTTP ${initResp.status} sur initialize`,
      }
    }
    const sessionId = initResp.headers.get('mcp-session-id')
    if (sessionId) {
      const listResp = await fetch(url, {
        method: 'POST',
        headers: { ...headers, 'Mcp-Session-Id': sessionId },
        body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }),
        signal: AbortSignal.timeout(8000),
      })
      if (listResp.ok) {
        const listPayload = parseJsonRpcPayload(await listResp.text())
        if (listPayload?.result?.tools) {
          const names = listPayload.result.tools.map((t) => t.name)
          return {
            ok: true,
            toolCount: names.length,
            sampleTools: names.slice(0, 5),
            latencyMs: Date.now() - started,
          }
        }
      }
    }

    return {
      ok: true,
      latencyMs: Date.now() - started,
    }
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      error: err instanceof Error ? err.message : String(err),
    }
  }
}

async function probeStdioServer(command: string, args: string[]): Promise<ProbeResult> {
  const started = Date.now()
  return new Promise((resolve) => {
    const child = spawn(expandHome(command), args.map(expandHome), {
      env: buildEnv(),
      stdio: ['pipe', 'pipe', 'pipe'],
    })

    let settled = false
    let stdoutBuffer = ''
    let stderrText = ''

    const finish = (result: ProbeResult) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      try {
        child.kill('SIGTERM')
      } catch {
        // ignore
      }
      resolve(result)
    }

    const timer = setTimeout(() => {
      finish({
        ok: false,
        latencyMs: Date.now() - started,
        error: stderrText.trim() || 'Timeout (15s) en attendant la reponse MCP',
      })
    }, 15_000)

    child.stderr.on('data', (chunk: Buffer) => {
      stderrText += chunk.toString('utf8')
    })

    child.on('error', (err) => {
      finish({
        ok: false,
        latencyMs: Date.now() - started,
        error: err.message,
      })
    })

    child.on('exit', (code) => {
      if (!settled) {
        finish({
          ok: false,
          latencyMs: Date.now() - started,
          error: stderrText.trim() || `Processus termine prematurement (code ${code ?? '?'})`,
        })
      }
    })

    child.stdout.on('data', (chunk: Buffer) => {
      stdoutBuffer += chunk.toString('utf8')
      const lines = stdoutBuffer.split(/\r?\n/)
      stdoutBuffer = lines.pop() ?? ''

      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed.startsWith('{')) continue
        try {
          const msg = JSON.parse(trimmed) as {
            id?: number
            result?: { tools?: Array<{ name: string }> }
            error?: { message?: string }
          }
          if (msg.id === 1 && !msg.error) {
            child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`)
            child.stdin.write(
              `${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} })}\n`,
            )
          } else if (msg.id === 2) {
            if (msg.error) {
              finish({
                ok: false,
                latencyMs: Date.now() - started,
                error: msg.error.message || 'Erreur JSON-RPC',
              })
            } else {
              const tools = (msg.result?.tools ?? []).map((t) => t.name)
              finish({
                ok: true,
                toolCount: tools.length,
                sampleTools: tools.slice(0, 5),
                latencyMs: Date.now() - started,
              })
            }
          }
        } catch {
          // ignore non-json lines
        }
      }
    })

    const initMsg = {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'mcp-hub', version: '0.1.0' },
      },
    }
    child.stdin.write(`${JSON.stringify(initMsg)}\n`)
  })
}

export async function probeServer(spec: McpServerSpec): Promise<ProbeResult> {
  if (spec.transport === 'http') {
    if (!spec.url) {
      return { ok: false, latencyMs: 0, error: 'URL manquante' }
    }
    return probeHttpServer(spec.url)
  }
  if (spec.transport === 'stdio') {
    if (!spec.command) {
      return { ok: false, latencyMs: 0, error: 'Commande manquante' }
    }
    return probeStdioServer(spec.command, spec.args ?? [])
  }
  return { ok: false, latencyMs: 0, error: `Transport inconnu: ${String(spec.transport)}` }
}
