import * as fs from 'node:fs'
import * as path from 'node:path'
import * as vscode from 'vscode'
import {
  type McpServerSpec,
  type PlaywrightBrowser,
  buildHubSnapshot,
  expandHome,
  probeServer,
  readRegistry,
  runSyncAndChezmoi,
  writePlaywrightSettings,
  writeRegistry,
} from './mcpService'
import { renderWebviewHtml } from './webview'

interface WebviewMessage {
  type: string
  name?: string
  enabled?: boolean
  browser?: PlaywrightBrowser
  headless?: boolean
}

class McpHubViewProvider implements vscode.WebviewViewProvider, vscode.Disposable {
  private view?: vscode.WebviewView
  private busy = false
  private watchers: fs.FSWatcher[] = []
  private debounceTimer?: NodeJS.Timeout

  constructor(private readonly output: vscode.OutputChannel) {
    this.setupWatchers()
  }

  private getConfig() {
    const cfg = vscode.workspace.getConfiguration('mcpHub')
    return {
      serversFile: cfg.get<string>('serversFile', '~/.config/mcp/servers.json'),
      secretsFile: cfg.get<string>('secretsFile', '~/.config/mcp/secrets.env'),
      syncCommand: cfg.get<string>('syncCommand', '~/.local/bin/mcp-sync'),
      chezmoiReadd: cfg.get<boolean>('chezmoiReadd', true),
    }
  }

  private setupWatchers() {
    const cfg = this.getConfig()
    const dirs = new Set([
      path.dirname(expandHome(cfg.serversFile)),
      path.dirname(expandHome('~/.gemini/config/mcp_config.json')),
      path.dirname(expandHome('~/.codex/config.toml')),
    ])

    for (const dir of dirs) {
      if (!fs.existsSync(dir)) continue
      try {
        const watcher = fs.watch(dir, (_event, filename) => {
          if (
            filename &&
            !['servers.json', 'secrets.env', 'mcp_config.json', 'config.toml'].includes(filename)
          ) {
            return
          }
          if (this.debounceTimer) clearTimeout(this.debounceTimer)
          this.debounceTimer = setTimeout(() => {
            if (!this.busy) {
              this.postState()
            }
          }, 300)
        })
        this.watchers.push(watcher)
      } catch {
        // best-effort watcher
      }
    }
  }

  public dispose() {
    if (this.debounceTimer) clearTimeout(this.debounceTimer)
    for (const w of this.watchers) {
      try {
        w.close()
      } catch {
        // ignore
      }
    }
    this.watchers = []
  }

  public resolveWebviewView(webviewView: vscode.WebviewView): void {
    this.view = webviewView
    webviewView.webview.options = {
      enableScripts: true,
    }
    webviewView.webview.html = renderWebviewHtml()

    webviewView.webview.onDidReceiveMessage(async (msg: WebviewMessage) => {
      switch (msg.type) {
        case 'ready':
        case 'refresh':
          this.postState('Etat rafraichi')
          break
        case 'sync':
          await this.syncNow()
          break
        case 'toggle':
          if (msg.name && typeof msg.enabled === 'boolean') {
            await this.toggleServer(msg.name, msg.enabled)
          }
          break
        case 'probe':
          if (msg.name) {
            await this.probe(msg.name)
          }
          break
        case 'delete':
          if (msg.name) {
            await this.deleteServer(msg.name)
          }
          break
        case 'add':
          await this.addServerWizard()
          break
        case 'openConfig':
          await this.openFile(this.getConfig().serversFile)
          break
        case 'openSecrets':
          await this.openFile(this.getConfig().secretsFile)
          break
        case 'updatePlaywright':
          if (msg.browser && typeof msg.headless === 'boolean') {
            await this.updatePlaywright(msg.browser, msg.headless)
          }
          break
        case 'showLogs':
          this.output.show(true)
          break
      }
    })
  }

  public postState(statusMessage?: string, statusError = false): void {
    if (!this.view) return
    const cfg = this.getConfig()
    const snapshot = buildHubSnapshot({
      serversFile: cfg.serversFile,
      secretsFile: cfg.secretsFile,
    })
    void this.view.webview.postMessage({
      type: 'state',
      snapshot,
      busy: this.busy,
      statusMessage,
      statusError,
    })
  }

  public async syncNow(): Promise<void> {
    if (this.busy) return
    this.busy = true
    this.postState('Synchronisation en cours...')
    const cfg = this.getConfig()
    this.output.appendLine(`\n--- [${new Date().toLocaleTimeString()}] Sync MCP ---`)

    const res = await runSyncAndChezmoi({
      serversFile: cfg.serversFile,
      syncCommand: cfg.syncCommand,
      chezmoiReadd: cfg.chezmoiReadd,
      log: (line) => this.output.appendLine(line),
    })

    this.busy = false
    if (res.ok) {
      this.postState(`Synchronise a ${new Date().toLocaleTimeString()}`)
    } else {
      this.postState('Echec synchro (voir Logs)', true)
      void vscode.window.showErrorMessage(`MCP Hub : echec de mcp-sync (${res.error ?? 'voir Output'})`)
    }
  }

  private async toggleServer(name: string, enabled: boolean): Promise<void> {
    if (this.busy) return
    const cfg = this.getConfig()
    try {
      const registry = readRegistry(cfg.serversFile)
      if (!registry.servers[name]) return
      registry.servers[name].enabled = enabled
      writeRegistry(cfg.serversFile, registry)
      await this.syncNow()
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      this.output.appendLine(`[toggle] Erreur: ${msg}`)
      this.postState(msg, true)
    }
  }

  private async probe(name: string): Promise<void> {
    if (!this.view) return
    const cfg = this.getConfig()
    try {
      const registry = readRegistry(cfg.serversFile)
      const spec = registry.servers[name]
      if (!spec) return
      this.output.appendLine(`[probe] Test de '${name}' (${spec.transport})...`)
      const result = await probeServer(spec)
      this.output.appendLine(
        `[probe] '${name}': ${result.ok ? `OK (${result.toolCount ?? '?'} outils, ${result.latencyMs}ms)` : `ECHEC: ${result.error}`}`,
      )
      void this.view.webview.postMessage({
        type: 'probeResult',
        name,
        result,
      })
    } catch (err) {
      void this.view.webview.postMessage({
        type: 'probeResult',
        name,
        result: {
          ok: false,
          latencyMs: 0,
          error: err instanceof Error ? err.message : String(err),
        },
      })
    }
  }

  private async deleteServer(name: string): Promise<void> {
    const choice = await vscode.window.showWarningMessage(
      `Supprimer le serveur MCP « ${name} » de servers.json (et le retirer d'Antigravity et Codex) ?`,
      { modal: true },
      'Supprimer',
    )
    if (choice !== 'Supprimer') return

    const cfg = this.getConfig()
    try {
      const registry = readRegistry(cfg.serversFile)
      if (!registry.servers[name]) return
      // First disable so mcp-sync removes it cleanly from both clients, then delete from registry
      registry.servers[name].enabled = false
      writeRegistry(cfg.serversFile, registry)
      await this.syncNow()
      delete registry.servers[name]
      writeRegistry(cfg.serversFile, registry)
      await this.syncNow()
      this.postState(`Serveur '${name}' supprime`)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      this.postState(msg, true)
    }
  }

  public async addServerWizard(): Promise<void> {
    const name = await vscode.window.showInputBox({
      title: 'Ajouter un serveur MCP (1/3)',
      prompt: 'Nom unique du serveur (ex: grafana, jenkins, supabase)',
      validateInput: (value) =>
        /^[a-zA-Z0-9_-]+$/.test(value.trim())
          ? undefined
          : 'Lettres, chiffres, tirets et underscores uniquement',
    })
    if (!name) return

    const transportPick = await vscode.window.showQuickPick(
      [
        { label: 'http', description: 'Serveur distant Streamable HTTP (URL https://...)' },
        { label: 'stdio', description: 'Serveur local lance en ligne de commande' },
      ],
      { title: 'Ajouter un serveur MCP (2/3) — Transport' },
    )
    if (!transportPick) return

    const spec: McpServerSpec = {
      enabled: true,
      transport: transportPick.label as 'http' | 'stdio',
    }

    if (spec.transport === 'http') {
      const url = await vscode.window.showInputBox({
        title: 'Ajouter un serveur MCP (3/3) — URL',
        prompt: 'URL Streamable HTTP (ex: https://nuxt.com/mcp)',
        validateInput: (v) =>
          /^https?:\/\/.+/.test(v.trim()) ? undefined : 'Doit commencer par http:// ou https://',
      })
      if (!url) return
      spec.url = url.trim()
    } else {
      const cmdLine = await vscode.window.showInputBox({
        title: 'Ajouter un serveur MCP (3/3) — Commande',
        prompt: 'Commande et arguments (ex: ~/.local/bin/mcp-run grafana)',
        value: '~/.local/bin/mcp-run ',
        validateInput: (v) => (v.trim().length > 0 ? undefined : 'Commande requise'),
      })
      if (!cmdLine) return
      const parts = cmdLine.trim().split(/\s+/)
      spec.command = parts[0]
      if (parts.length > 1) {
        spec.args = parts.slice(1)
      }
    }

    const description = await vscode.window.showInputBox({
      title: 'Description (optionnel)',
      prompt: 'Courte description affichee dans MCP Hub',
    })
    if (description?.trim()) {
      spec.description = description.trim()
    }

    const cfg = this.getConfig()
    try {
      const registry = readRegistry(cfg.serversFile)
      registry.servers[name.trim()] = spec
      writeRegistry(cfg.serversFile, registry)
      await this.syncNow()
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      void vscode.window.showErrorMessage(`MCP Hub : ${msg}`)
    }
  }

  private async updatePlaywright(browser: PlaywrightBrowser, headless: boolean): Promise<void> {
    const cfg = this.getConfig()
    try {
      writePlaywrightSettings(cfg.secretsFile, browser, headless)
      this.output.appendLine(
        `[playwright] Mise a jour secrets.env: browser=${browser}, headless=${headless ? '1' : '0'}`,
      )
      this.postState(`Playwright: ${browser} (${headless ? 'headless' : 'fenetre'})`)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      this.postState(msg, true)
    }
  }

  public async openFile(targetPath: string): Promise<void> {
    const resolved = expandHome(targetPath)
    if (!fs.existsSync(resolved)) {
      void vscode.window.showWarningMessage(`Fichier introuvable : ${resolved}`)
      return
    }
    const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(resolved))
    await vscode.window.showTextDocument(doc, { preview: false })
  }
}

export function activate(context: vscode.ExtensionContext): void {
  const output = vscode.window.createOutputChannel('MCP Hub')
  const provider = new McpHubViewProvider(output)

  context.subscriptions.push(
    output,
    provider,
    vscode.window.registerWebviewViewProvider('mcpHub.sidebar', provider, {
      webviewOptions: { retainContextWhenHidden: true },
    }),
    vscode.commands.registerCommand('mcpHub.refresh', () => provider.postState('Etat rafraichi')),
    vscode.commands.registerCommand('mcpHub.sync', () => provider.syncNow()),
    vscode.commands.registerCommand('mcpHub.addServer', () => provider.addServerWizard()),
    vscode.commands.registerCommand('mcpHub.openConfig', () => {
      const p = vscode.workspace.getConfiguration('mcpHub').get<string>('serversFile', '~/.config/mcp/servers.json')
      return provider.openFile(p)
    }),
    vscode.commands.registerCommand('mcpHub.openSecrets', () => {
      const p = vscode.workspace.getConfiguration('mcpHub').get<string>('secretsFile', '~/.config/mcp/secrets.env')
      return provider.openFile(p)
    }),
  )
}

export function deactivate(): void {
  // cleanup handled via context.subscriptions
}
