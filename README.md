# MCP Hub — VS Code Extension

A lightweight VS Code sidebar extension to view, test, toggle, and synchronize local **Model Context Protocol (MCP)** servers across **Google Antigravity** (`~/.gemini/config/mcp_config.json`) and **OpenAI Codex** (`~/.codex/config.toml`) from a single declarative registry — with zero background daemon.

---

## Features

- **Dedicated Activity Bar Panel (`MCP Hub`)**: Manage all your MCP servers directly from the VS Code left sidebar using native VS Code theme variables.
- **Multi-Client Sync Status & Drift Detection**: Reads Antigravity (`mcp_config.json`) and OpenAI Codex (`config.toml`) directly (without spawning slow OAuth probes) and flags any drift against your central `servers.json`.
- **One-Click ON / OFF Toggles**: Enables or disables a server in `servers.json`, optionally runs `chezmoi re-add`, and triggers your sync command (`mcp-sync`) to update both Antigravity and Codex automatically.
- **Live MCP Health Probes (`Test`)**: Sends real JSON-RPC `initialize` / `tools/list` probes over **Streamable HTTP** or **stdio** and displays the discovered tool count and latency in milliseconds.
- **Guided Add / Delete Workflows**: Native VS Code input wizard to register new `http` or `stdio` servers and confirmation modal to cleanly remove them from both clients.
- **Playwright Quick Settings**: Collapsible sidebar controls to switch `PLAYWRIGHT_MCP_BROWSER` (`chrome`, `webkit`, `firefox`) and `PLAYWRIGHT_MCP_HEADLESS` (`1` / `0`) in `secrets.env` without ever exposing other secrets in the UI.
- **WSL2 / Remote-Friendly**: Declared with `"extensionKind": ["workspace"]` so it runs on the remote Linux/WSL host where your dotfiles and CLI binaries live.

---

## Architecture & Expected Local Files

MCP Hub is intentionally thin: it treats `~/.config/mcp/servers.json` as the single source of truth and delegates client writes to a sync script (by default `~/.local/bin/mcp-sync`).

```text
~/.config/mcp/servers.json       <── Single declarative registry (no secrets)
~/.config/mcp/secrets.env        <── Local secrets & Playwright options (chmod 600, untracked)
~/.local/bin/mcp-sync            <── Syncs servers.json to `agy mcp` and `codex mcp`
```

### Example `~/.config/mcp/servers.json`

```json
{
  "servers": {
    "context7": {
      "enabled": true,
      "transport": "http",
      "url": "https://mcp.context7.com/mcp",
      "description": "Up-to-date library and framework documentation"
    },
    "nuxt": {
      "enabled": true,
      "transport": "http",
      "url": "https://nuxt.com/mcp",
      "description": "Official Nuxt & Nitro documentation"
    },
    "playwright": {
      "enabled": true,
      "transport": "stdio",
      "command": "~/.local/bin/mcp-run",
      "args": ["playwright"],
      "description": "Multi-engine browser automation & E2E testing"
    }
  }
}
```

### Example `~/.config/mcp/secrets.env` (`chmod 600`)

```dotenv
PLAYWRIGHT_MCP_BROWSER=chrome
PLAYWRIGHT_MCP_HEADLESS=1

# Optional downstream tokens (never displayed in the sidebar UI)
# GRAFANA_URL=https://grafana.example.com
# GRAFANA_SERVICE_ACCOUNT_TOKEN=
```

### Sync Command Contract (`mcpHub.syncCommand`)

When you click **Sync** or toggle a server, the extension runs the configured sync executable (default: `~/.local/bin/mcp-sync`) with `PATH` automatically augmented for `~/.local/bin` and NVM Node binaries. Any executable that reads `~/.config/mcp/servers.json` and updates your clients (e.g. via `agy mcp add/remove` and `codex mcp add/remove`) works out of the box.

---

## Prerequisites

- **VS Code** `>= 1.90.0` (with `code` CLI available in `PATH`)
- **Node.js** `>= 20` and `npm`
- **Antigravity CLI (`agy`)** and/or **OpenAI Codex CLI (`codex`)** if using the default sync flow
- Optional: **`chezmoi`** if `mcpHub.chezmoiReadd` is enabled

---

## Installation (Local VSIX)

```bash
git clone https://github.com/nlabrazi/mcp-hub.git
cd mcp-hub
npm install
npm run install:local
```

Then reload VS Code (`Ctrl+Shift+P` → **Developer: Reload Window**) and click the **MCP Hub** icon in the left Activity Bar.

> **Note:** After toggling or adding an MCP server, reload MCP servers in Antigravity or start a new Antigravity/Codex session so the client picks up the updated toolset.

---

## Extension Settings

Configure these in VS Code Settings (`Ctrl+,` → search **MCP Hub**):

| Setting | Default | Description |
|---|---|---|
| `mcpHub.serversFile` | `~/.config/mcp/servers.json` | Path to the declarative MCP servers registry JSON file. |
| `mcpHub.secretsFile` | `~/.config/mcp/secrets.env` | Path to the local `chmod 600` env file used for Playwright options and readiness checks. |
| `mcpHub.syncCommand` | `~/.local/bin/mcp-sync` | Command invoked to sync `servers.json` to Antigravity and Codex. |
| `mcpHub.chezmoiReadd` | `true` | Automatically run `chezmoi re-add` on `servers.json` after edits (ignored gracefully if `chezmoi` is not installed). |

---

## Commands

Available from the sidebar title bar or Command Palette (`Ctrl+Shift+P`):

- `MCP Hub: Sync Antigravity & Codex` (`mcpHub.sync`)
- `MCP Hub: Add MCP Server` (`mcpHub.addServer`)
- `MCP Hub: Refresh` (`mcpHub.refresh`)
- `MCP Hub: Open servers.json` (`mcpHub.openConfig`)
- `MCP Hub: Open secrets.env` (`mcpHub.openSecrets`)

Execution output from `mcp-sync`, `chezmoi`, and live probes is logged to **Output → MCP Hub**.

---

## Security Model

- **No secrets in the Webview**: `readSecretsMeta()` only reads `PLAYWRIGHT_MCP_*` values and boolean readiness flags (`grafanaReady`, `jenkinsReady`) — tokens are never serialized to the Webview.
- **Strict `0600` permissions**: Updating Playwright settings preserves all existing lines/comments in `secrets.env` and re-applies `chmod 600`.
- **Strict Content Security Policy**: The Webview uses a per-render random nonce (`default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-...'`) and HTML-escapes all rendered strings.

---

## Project Structure & Development

```text
mcp-hub/
├── media/
│   └── mcp-hub.svg          # Monochrome Activity Bar icon
├── src/
│   ├── extension.ts         # VS Code activation, commands, file watchers, Webview provider
│   ├── mcpService.ts        # Pure Node logic (registry, parsers, secrets, sync, probes)
│   └── webview.ts           # Self-contained sidebar HTML/CSS/JS
├── tests/
│   └── mcpService.test.mjs  # Node built-in unit tests
├── package.json
└── tsconfig.json
```

### Scripts

```bash
npm run typecheck      # Strict TypeScript check (tsc --noEmit)
npm test               # Bundle mcpService & run unit tests (node --test)
npm run build          # Bundle extension to dist/extension.js via esbuild
npm run package        # Build & package mcp-hub.vsix
npm run install:local  # Package & install into local VS Code via `code --install-extension`
```

---

## License

Distributed under the [MIT License](./LICENSE).
