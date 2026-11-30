<a id="readme-top"></a>

<!-- PROJECT SHIELDS -->
[![Contributors][contributors-shield]][contributors-url]
[![Forks][forks-shield]][forks-url]
[![Stargazers][stars-shield]][stars-url]
[![Issues][issues-shield]][issues-url]
[![MIT License][license-shield]][license-url]
[![LinkedIn][linkedin-shield]][linkedin-url]

<!-- TABLE OF CONTENTS -->
<details>
  <summary>Table of Contents</summary>
  <ol>
    <li>
      <a href="#about-the-project">About The Project</a>
      <ul>
        <li><a href="#description">Description</a></li>
        <li><a href="#planned-features">Planned Features</a></li>
        <li><a href="#built-with">Built With</a></li>
      </ul>
    </li>
    <li>
      <a href="#getting-started">Getting Started</a>
      <ul>
        <li><a href="#prerequisites">Prerequisites</a></li>
        <li><a href="#installation">Installation</a></li>
        <li><a href="#architecture">Architecture &amp; Local Files</a></li>
        <li><a href="#configuration">Extension Settings</a></li>
        <li><a href="#usage">Usage &amp; Commands</a></li>
        <li><a href="#security-model">Security Model</a></li>
        <li><a href="#tests">Development &amp; Tests</a></li>
      </ul>
    </li>
    <li>
      <a href="#contributing">Contributing</a>
      <ul>
        <li><a href="#license">License</a></li>
        <li><a href="#contact">Contact</a></li>
      </ul>
    </li>
  </ol>
</details>

<!-- ABOUT THE PROJECT -->
<a id="about-the-project"></a>
# 🧠 About The Project — MCP Hub

<p align="center">
  <a href="https://github.com/nlabrazi/mcp-hub">
    <img src="docs/banner.jpg" alt="MCP Hub Banner" width="100%" />
  </a>
</p>

<a id="description"></a>
### ℹ️ Description

MCP Hub is a lightweight VS Code sidebar extension to view, test, toggle, and synchronize local **Model Context Protocol (MCP)** servers across **Google Antigravity** (`~/.gemini/config/mcp_config.json`) and **OpenAI Codex** (`~/.codex/config.toml`) from a single declarative registry — with zero background daemon.

- 🧩 **Dedicated Activity Bar Panel (`MCP Hub`)**: Manage all your MCP servers directly from the VS Code left sidebar using native VS Code theme variables.
- 🔍 **Multi-Client Sync Status & Drift Detection**: Reads Antigravity (`mcp_config.json`) and OpenAI Codex (`config.toml`) directly (without spawning slow OAuth probes) and flags any drift against your central `servers.json`.
- 🎛️ **One-Click ON / OFF Toggles**: Enables or disables a server in `servers.json`, optionally runs `chezmoi re-add`, and triggers your sync command (`mcp-sync`) to update both Antigravity and Codex automatically.
- 🩺 **Live MCP Health Probes (`Test`)**: Sends real JSON-RPC `initialize` / `tools/list` probes over **Streamable HTTP** or **stdio** and displays the discovered tool count and latency in milliseconds.
- ➕ **Guided Add / Delete Workflows**: Native VS Code input wizard to register new `http` or `stdio` servers and confirmation modal to cleanly remove them from both clients.
- 🎭 **Playwright Quick Settings**: Collapsible sidebar controls to switch `PLAYWRIGHT_MCP_BROWSER` (`chrome`, `webkit`, `firefox`) and `PLAYWRIGHT_MCP_HEADLESS` (`1` / `0`) in `secrets.env` without ever exposing other secrets in the UI.
- 🐧 **WSL2 / Remote-Friendly**: Declared with `"extensionKind": ["workspace"]` so it runs on the remote Linux/WSL host where your dotfiles and CLI binaries live.

---

<a id="planned-features"></a>
## 🚀 Planned Features

- 🔌 Optional support for additional MCP client config formats beyond Antigravity and Codex.
- 📋 Inline tool list inspection modal after running a live `tools/list` probe.
- 📦 Automated VSIX release packaging via CI when versioning matures.

---

<a id="built-with"></a>
### 🏗️ Built With

* [![TypeScript][TypeScript.io]][TypeScript-url]
* [![VS Code][VSCode.io]][VSCode-url]
* [![Node.js][NodeJS.io]][NodeJS-url]
* [![esbuild][esbuild.io]][esbuild-url]
* [![MCP][MCP.io]][MCP-url]

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- GETTING STARTED -->
<a id="getting-started"></a>
# ✅ Getting Started

<a id="prerequisites"></a>
### 📋 Prerequisites

- **VS Code** `>= 1.90.0` (with `code` CLI available in `PATH`)
- **Node.js** `>= 20` and `npm`
- **Antigravity CLI (`agy`)** and/or **OpenAI Codex CLI (`codex`)** if using the default sync flow
- Optional: **`chezmoi`** if `mcpHub.chezmoiReadd` is enabled

<a id="installation"></a>
### 💻 Installation

```bash
# Clone the repository
git clone https://github.com/nlabrazi/mcp-hub.git
cd mcp-hub

# Install dependencies and install the local VSIX into VS Code
npm install
npm run install:local
```

Then reload VS Code (`Ctrl+Shift+P` → **Developer: Reload Window**) and click the **MCP Hub** icon in the left Activity Bar.

> **Note:** After toggling or adding an MCP server, reload MCP servers in Antigravity or start a new Antigravity/Codex session so the client picks up the updated toolset.

<a id="architecture"></a>
### 🏗️ Architecture & Local Files

MCP Hub is intentionally thin: it treats `~/.config/mcp/servers.json` as the single source of truth and delegates client writes to a sync script (by default `~/.local/bin/mcp-sync`).

```text
~/.config/mcp/servers.json       <── Single declarative registry (no secrets)
~/.config/mcp/secrets.env        <── Local secrets & Playwright options (chmod 600, untracked)
~/.local/bin/mcp-sync            <── Syncs servers.json to `agy mcp` and `codex mcp`
```

#### Example `~/.config/mcp/servers.json`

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

#### Example `~/.config/mcp/secrets.env` (`chmod 600`)

```dotenv
PLAYWRIGHT_MCP_BROWSER=chrome
PLAYWRIGHT_MCP_HEADLESS=1

# Optional downstream tokens (never displayed in the sidebar UI)
# GRAFANA_URL=https://grafana.example.com
# GRAFANA_SERVICE_ACCOUNT_TOKEN=
```

#### Sync Command Contract (`mcpHub.syncCommand`)

When you click **Sync** or toggle a server, the extension runs the configured sync executable (default: `~/.local/bin/mcp-sync`) with `PATH` automatically augmented for `~/.local/bin` and NVM Node binaries. Any executable that reads `~/.config/mcp/servers.json` and updates your clients (e.g. via `agy mcp add/remove` and `codex mcp add/remove`) works out of the box.

<a id="configuration"></a>
### 🧩 Extension Settings

Configure these in VS Code Settings (`Ctrl+,` → search **MCP Hub**):

| Setting | Default | Description |
|---|---|---|
| `mcpHub.serversFile` | `~/.config/mcp/servers.json` | Path to the declarative MCP servers registry JSON file. |
| `mcpHub.secretsFile` | `~/.config/mcp/secrets.env` | Path to the local `chmod 600` env file used for Playwright options and readiness checks. |
| `mcpHub.syncCommand` | `~/.local/bin/mcp-sync` | Command invoked to sync `servers.json` to Antigravity and Codex. |
| `mcpHub.chezmoiReadd` | `true` | Automatically run `chezmoi re-add` on `servers.json` after edits (ignored gracefully if `chezmoi` is not installed). |

<a id="usage"></a>
### ▶️ Usage & Commands

Available from the sidebar title bar or Command Palette (`Ctrl+Shift+P`):

- `MCP Hub: Sync Antigravity & Codex` (`mcpHub.sync`)
- `MCP Hub: Add MCP Server` (`mcpHub.addServer`)
- `MCP Hub: Refresh` (`mcpHub.refresh`)
- `MCP Hub: Open servers.json` (`mcpHub.openConfig`)
- `MCP Hub: Open secrets.env` (`mcpHub.openSecrets`)

Execution output from `mcp-sync`, `chezmoi`, and live probes is logged to **Output → MCP Hub**.

<a id="security-model"></a>
### 🔐 Security Model

- **No secrets in the Webview**: `readSecretsMeta()` only reads `PLAYWRIGHT_MCP_*` values and boolean readiness flags (`grafanaReady`, `jenkinsReady`) — tokens are never serialized to the Webview.
- **Strict `0600` permissions**: Updating Playwright settings preserves all existing lines and comments in `secrets.env` and re-applies `chmod 600`.
- **Strict Content Security Policy**: The Webview uses a per-render random nonce (`default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-...'`) and HTML-escapes all rendered strings.

<a id="tests"></a>
### 🧪 Development & Tests

Project structure:

```text
mcp-hub/
├── docs/
│   └── banner.jpg
├── media/
│   └── mcp-hub.svg          # Monochrome Activity Bar icon
├── src/
│   ├── extension.ts         # VS Code activation, commands, file watchers, Webview provider
│   ├── mcpService.ts        # Pure Node logic (registry, parsers, secrets, sync, probes)
│   └── webview.ts           # Self-contained sidebar HTML/CSS/JS
├── tests/
│   └── mcpService.test.mjs  # Node built-in unit tests
├── CHANGELOG.md
├── LICENSE
├── package.json
└── tsconfig.json
```

Scripts:

```bash
# Strict TypeScript check (tsc --noEmit)
npm run typecheck

# Bundle mcpService & run unit tests (node --test — 4 tests)
npm test

# Bundle extension to dist/extension.js via esbuild
npm run build

# Build & package mcp-hub.vsix
npm run package

# Package & install into local VS Code via `code --install-extension`
npm run install:local
```

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- CONTRIBUTING -->
<a id="contributing"></a>
# 🙌 Contributing

Contributions and forks are welcome. Keep changes focused, preserve the strict Webview security model, and back pure logic updates with unit tests in [`tests/mcpService.test.mjs`](tests/mcpService.test.mjs).

1. Fork the repository
2. Create a feature branch (`git checkout -b feat/my-feature`)
3. Commit using [Conventional Commits](https://www.conventionalcommits.org/) (`git commit -m "feat: add my feature"`)
4. Validate with `npm run typecheck`, `npm test`, and `npm run build`
5. Push your branch (`git push origin feat/my-feature`)
6. Open a Pull Request

See [`CHANGELOG.md`](CHANGELOG.md) for release history.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- LICENSE -->
<a id="license"></a>
### 📄 License

Distributed under the **MIT License**. See [`LICENSE`](LICENSE) for full terms.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- CONTACT -->
<a id="contact"></a>
### 📬 Contact

- 💼 [LinkedIn][linkedin-url]
- 📨 [Open an issue][issues-url]
- 🌐 [Portfolio](https://www.nabster.dev/)

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- MARKDOWN LINKS & IMAGES -->
[contributors-shield]: https://img.shields.io/github/contributors/nlabrazi/mcp-hub.svg?style=for-the-badge
[contributors-url]: https://github.com/nlabrazi/mcp-hub/graphs/contributors
[forks-shield]: https://img.shields.io/github/forks/nlabrazi/mcp-hub.svg?style=for-the-badge
[forks-url]: https://github.com/nlabrazi/mcp-hub/network/members
[stars-shield]: https://img.shields.io/github/stars/nlabrazi/mcp-hub.svg?style=for-the-badge
[stars-url]: https://github.com/nlabrazi/mcp-hub/stargazers
[issues-shield]: https://img.shields.io/github/issues/nlabrazi/mcp-hub.svg?style=for-the-badge
[issues-url]: https://github.com/nlabrazi/mcp-hub/issues
[license-shield]: https://img.shields.io/badge/license-MIT-green?style=for-the-badge
[license-url]: LICENSE
[linkedin-shield]: https://img.shields.io/badge/-LinkedIn-black.svg?style=for-the-badge&logo=linkedin&colorB=555
[linkedin-url]: https://www.linkedin.com/in/nabil-labrazi/
[TypeScript.io]: https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white
[TypeScript-url]: https://www.typescriptlang.org/
[VSCode.io]: https://img.shields.io/badge/VS_Code-007ACC?style=for-the-badge&logo=visualstudiocode&logoColor=white
[VSCode-url]: https://code.visualstudio.com/
[NodeJS.io]: https://img.shields.io/badge/Node.js_20+-5FA04E?style=for-the-badge&logo=nodedotjs&logoColor=white
[NodeJS-url]: https://nodejs.org/
[esbuild.io]: https://img.shields.io/badge/esbuild-FFCF00?style=for-the-badge&logo=esbuild&logoColor=black
[esbuild-url]: https://esbuild.github.io/
[MCP.io]: https://img.shields.io/badge/MCP-111827?style=for-the-badge&logo=anthropic&logoColor=white
[MCP-url]: https://modelcontextprotocol.io/
