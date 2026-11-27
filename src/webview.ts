import * as crypto from 'node:crypto'

export function renderWebviewHtml(): string {
  const nonce = crypto.randomBytes(16).toString('hex')

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';" />
  <title>MCP Hub</title>
  <style>
    :root {
      --radius: 6px;
      --border: var(--vscode-panel-border, rgba(128, 128, 128, 0.25));
      --card-bg: var(--vscode-editorWidget-background, rgba(128, 128, 128, 0.08));
      --muted: var(--vscode-descriptionForeground);
      --green: var(--vscode-charts-green, #3fb950);
      --yellow: var(--vscode-charts-yellow, #d29922);
      --red: var(--vscode-charts-red, #f85149);
      --blue: var(--vscode-charts-blue, #58a6ff);
    }

    * {
      box-sizing: border-box;
    }

    body {
      margin: 0;
      padding: 10px;
      color: var(--vscode-foreground);
      font-family: var(--vscode-font-family);
      font-size: var(--vscode-font-size, 13px);
      line-height: 1.4;
    }

    .clients-bar {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px;
      margin-bottom: 8px;
    }

    .client-pill {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 6px 8px;
      border-radius: var(--radius);
      border: 1px solid var(--border);
      background: var(--card-bg);
      font-size: 11px;
    }

    .client-left {
      display: flex;
      align-items: center;
      gap: 6px;
      font-weight: 600;
    }

    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      display: inline-block;
      flex-shrink: 0;
      background: var(--muted);
    }

    .dot.ok { background: var(--green); }
    .dot.warn { background: var(--yellow); }
    .dot.off { background: rgba(128, 128, 128, 0.45); }

    .drift-banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 7px 9px;
      margin-bottom: 8px;
      border-radius: var(--radius);
      border: 1px solid var(--yellow);
      background: rgba(210, 153, 34, 0.12);
      font-size: 11px;
    }

    .actions-row {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
      margin-bottom: 10px;
    }

    button {
      font-family: inherit;
      font-size: 11px;
      cursor: pointer;
      border-radius: 4px;
      border: 1px solid var(--border);
      background: var(--vscode-button-secondaryBackground, rgba(128, 128, 128, 0.18));
      color: var(--vscode-button-secondaryForeground, var(--vscode-foreground));
      padding: 4px 8px;
      transition: opacity 0.12s ease;
    }

    button:hover:not(:disabled) {
      background: var(--vscode-button-secondaryHoverBackground, rgba(128, 128, 128, 0.28));
    }

    button.primary {
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      border-color: transparent;
    }

    button.primary:hover:not(:disabled) {
      background: var(--vscode-button-hoverBackground);
    }

    button.ghost {
      background: transparent;
      border-color: transparent;
      color: var(--muted);
      padding: 2px 5px;
    }

    button.ghost:hover:not(:disabled) {
      color: var(--vscode-foreground);
      background: rgba(128, 128, 128, 0.15);
    }

    button.danger:hover:not(:disabled) {
      color: var(--red);
    }

    button:disabled {
      opacity: 0.5;
      cursor: default;
    }

    .section-title {
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--muted);
      margin: 10px 0 6px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .server-list {
      display: flex;
      flex-direction: column;
      gap: 7px;
    }

    .server-card {
      border: 1px solid var(--border);
      border-radius: var(--radius);
      background: var(--card-bg);
      padding: 8px 9px;
      transition: border-color 0.15s ease;
    }

    .server-card.disabled {
      opacity: 0.72;
    }

    .server-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .server-title {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }

    .server-name {
      font-weight: 600;
      font-size: 12.5px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .badge {
      font-size: 9.5px;
      font-weight: 600;
      text-transform: uppercase;
      padding: 1px 5px;
      border-radius: 3px;
      border: 1px solid var(--border);
      color: var(--muted);
      flex-shrink: 0;
    }

    .badge.http {
      color: var(--blue);
      border-color: rgba(88, 166, 255, 0.35);
    }

    .badge.stdio {
      color: var(--green);
      border-color: rgba(63, 185, 80, 0.35);
    }

    .server-desc {
      margin: 4px 0 6px;
      font-size: 11px;
      color: var(--muted);
    }

    .server-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      flex-wrap: wrap;
    }

    .client-dots {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 10.5px;
      color: var(--muted);
    }

    .client-dot-item {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }

    .server-controls {
      display: flex;
      align-items: center;
      gap: 4px;
    }

    .probe-result {
      margin-top: 6px;
      padding: 4px 6px;
      border-radius: 4px;
      font-size: 10.5px;
      word-break: break-word;
    }

    .probe-result.ok {
      background: rgba(63, 185, 80, 0.12);
      color: var(--green);
    }

    .probe-result.err {
      background: rgba(248, 81, 73, 0.12);
      color: var(--red);
    }

    .secret-hint {
      margin-top: 5px;
      font-size: 10.5px;
      color: var(--yellow);
    }

    /* Toggle switch */
    .switch {
      position: relative;
      display: inline-block;
      width: 32px;
      height: 18px;
      flex-shrink: 0;
    }

    .switch input {
      opacity: 0;
      width: 0;
      height: 0;
    }

    .slider {
      position: absolute;
      cursor: pointer;
      inset: 0;
      background-color: rgba(128, 128, 128, 0.4);
      transition: 0.18s;
      border-radius: 18px;
    }

    .slider:before {
      position: absolute;
      content: "";
      height: 12px;
      width: 12px;
      left: 3px;
      bottom: 3px;
      background-color: #fff;
      transition: 0.18s;
      border-radius: 50%;
    }

    .switch input:checked + .slider {
      background-color: var(--vscode-button-background, #2ea043);
    }

    .switch input:checked + .slider:before {
      transform: translateX(14px);
    }

    .switch input:disabled + .slider {
      opacity: 0.5;
      cursor: default;
    }

    details.settings {
      margin-top: 12px;
      border: 1px solid var(--border);
      border-radius: var(--radius);
      background: var(--card-bg);
      padding: 7px 9px;
    }

    details.settings summary {
      cursor: pointer;
      font-size: 11.5px;
      font-weight: 600;
      user-select: none;
    }

    .settings-grid {
      margin-top: 8px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .setting-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 11.5px;
    }

    select {
      font-family: inherit;
      font-size: 11.5px;
      padding: 3px 6px;
      border-radius: 4px;
      border: 1px solid var(--vscode-dropdown-border, var(--border));
      background: var(--vscode-dropdown-background, var(--vscode-input-background));
      color: var(--vscode-dropdown-foreground, var(--vscode-foreground));
    }

    .status-footer {
      margin-top: 10px;
      padding-top: 8px;
      border-top: 1px solid var(--border);
      font-size: 10.5px;
      color: var(--muted);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }

    .status-footer.error {
      color: var(--red);
    }

    .empty {
      padding: 16px 8px;
      text-align: center;
      color: var(--muted);
      font-size: 11.5px;
    }
  </style>
</head>
<body>
  <div id="app"><div class="empty">Chargement de MCP Hub...</div></div>

  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();

    let state = {
      snapshot: null,
      busy: false,
      statusMessage: '',
      statusError: false,
      probes: {},
      probing: {},
      settingsOpen: false,
    };

    function escapeHtml(str) {
      return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function render() {
      const root = document.getElementById('app');
      const snap = state.snapshot;
      if (!snap) {
        root.innerHTML = '<div class="empty">Chargement...</div>';
        return;
      }

      const agyClass = snap.antigravity.inSync ? 'ok' : 'warn';
      const codexClass = snap.codex.inSync ? 'ok' : 'warn';

      const driftHtml = !snap.allInSync
        ? '<div class="drift-banner"><span>Desynchronisation detectee avec servers.json</span><button class="primary" data-action="sync"' +
          (state.busy ? ' disabled' : '') +
          '>Sync</button></div>'
        : '';

      const errorHtml = snap.error
        ? '<div class="probe-result err" style="margin-bottom:8px;">' + escapeHtml(snap.error) + '</div>'
        : '';

      const serversHtml = snap.servers.length === 0
        ? '<div class="empty">Aucun serveur dans servers.json.<br/>Clique sur « + Ajouter ».</div>'
        : snap.servers.map((item) => {
            const enabled = Boolean(item.spec.enabled);
            const probe = state.probes[item.name];
            const isProbing = Boolean(state.probing[item.name]);
            const transport = escapeHtml(item.spec.transport || 'stdio');
            const desc = item.spec.description
              ? '<div class="server-desc">' + escapeHtml(item.spec.description) + '</div>'
              : '';

            const secretHint = item.missingSecrets
              ? '<div class="secret-hint">Token requis dans secrets.env avant activation</div>'
              : '';

            let probeHtml = '';
            if (isProbing) {
              probeHtml = '<div class="probe-result">Test en cours...</div>';
            } else if (probe) {
              if (probe.ok) {
                const countTxt = typeof probe.toolCount === 'number' ? probe.toolCount + ' outils · ' : 'OK · ';
                probeHtml = '<div class="probe-result ok">✓ ' + countTxt + probe.latencyMs + ' ms</div>';
              } else {
                probeHtml = '<div class="probe-result err">✗ ' + escapeHtml(probe.error || 'Echec') + '</div>';
              }
            }

            return (
              '<div class="server-card' + (enabled ? '' : ' disabled') + '">' +
                '<div class="server-header">' +
                  '<div class="server-title">' +
                    '<span class="server-name" title="' + escapeHtml(item.spec.url || item.spec.command || '') + '">' + escapeHtml(item.name) + '</span>' +
                    '<span class="badge ' + transport + '">' + transport + '</span>' +
                  '</div>' +
                  '<label class="switch" title="' + (enabled ? 'Desactiver' : 'Activer') + '">' +
                    '<input type="checkbox" data-action="toggle" data-name="' + escapeHtml(item.name) + '"' +
                      (enabled ? ' checked' : '') +
                      (state.busy ? ' disabled' : '') + ' />' +
                    '<span class="slider"></span>' +
                  '</label>' +
                '</div>' +
                desc +
                '<div class="server-footer">' +
                  '<div class="client-dots">' +
                    '<span class="client-dot-item" title="Antigravity"><span class="dot ' + (item.antigravityEnabled ? 'ok' : 'off') + '"></span>AGY</span>' +
                    '<span class="client-dot-item" title="OpenAI Codex"><span class="dot ' + (item.codexEnabled ? 'ok' : 'off') + '"></span>Codex</span>' +
                  '</div>' +
                  '<div class="server-controls">' +
                    '<button class="ghost" data-action="probe" data-name="' + escapeHtml(item.name) + '"' + (isProbing ? ' disabled' : '') + '>Test</button>' +
                    '<button class="ghost danger" data-action="delete" data-name="' + escapeHtml(item.name) + '"' + (state.busy ? ' disabled' : '') + ' title="Supprimer">✕</button>' +
                  '</div>' +
                '</div>' +
                secretHint +
                probeHtml +
              '</div>'
            );
          }).join('');

      const pw = snap.secrets;
      const settingsHtml =
        '<details class="settings"' + (state.settingsOpen ? ' open' : '') + '>' +
          '<summary>Reglages Playwright (secrets.env)</summary>' +
          '<div class="settings-grid">' +
            '<div class="setting-row">' +
              '<label for="pw-browser">Moteur</label>' +
              '<select id="pw-browser" data-action="pw-browser"' + (state.busy ? ' disabled' : '') + '>' +
                '<option value="chrome"' + (pw.playwrightBrowser === 'chrome' ? ' selected' : '') + '>Chrome</option>' +
                '<option value="webkit"' + (pw.playwrightBrowser === 'webkit' ? ' selected' : '') + '>Safari (WebKit)</option>' +
                '<option value="firefox"' + (pw.playwrightBrowser === 'firefox' ? ' selected' : '') + '>Firefox</option>' +
              '</select>' +
            '</div>' +
            '<div class="setting-row">' +
              '<label for="pw-headless">Mode Headless</label>' +
              '<label class="switch">' +
                '<input id="pw-headless" type="checkbox" data-action="pw-headless"' +
                  (pw.playwrightHeadless ? ' checked' : '') +
                  (state.busy ? ' disabled' : '') + ' />' +
                '<span class="slider"></span>' +
              '</label>' +
            '</div>' +
            '<div style="font-size:10px;color:var(--muted);">Effectif au prochain redemarrage du serveur Playwright MCP.</div>' +
          '</div>' +
        '</details>';

      const footerMsg = state.busy
        ? 'Synchronisation en cours...'
        : (state.statusMessage || 'Synchro Antigravity + Codex + chezmoi');

      root.innerHTML =
        '<div class="clients-bar">' +
          '<div class="client-pill" title="Antigravity (~/.gemini/config/mcp_config.json)">' +
            '<span class="client-left"><span class="dot ' + agyClass + '"></span>Antigravity</span>' +
            '<span>' + snap.antigravity.activeCount + '</span>' +
          '</div>' +
          '<div class="client-pill" title="OpenAI Codex (~/.codex/config.toml)">' +
            '<span class="client-left"><span class="dot ' + codexClass + '"></span>Codex</span>' +
            '<span>' + snap.codex.activeCount + '</span>' +
          '</div>' +
        '</div>' +
        driftHtml +
        errorHtml +
        '<div class="actions-row">' +
          '<button class="primary" data-action="sync"' + (state.busy ? ' disabled' : '') + '>Sync</button>' +
          '<button data-action="add"' + (state.busy ? ' disabled' : '') + '>+ Ajouter</button>' +
          '<button data-action="openConfig">servers.json</button>' +
          '<button data-action="openSecrets">secrets.env</button>' +
        '</div>' +
        '<div class="section-title"><span>Serveurs (' + snap.servers.length + ')</span><button class="ghost" data-action="refresh">Rafraichir</button></div>' +
        '<div class="server-list">' + serversHtml + '</div>' +
        settingsHtml +
        '<div class="status-footer' + (state.statusError ? ' error' : '') + '">' +
          '<span>' + escapeHtml(footerMsg) + '</span>' +
          '<button class="ghost" data-action="showLogs">Logs</button>' +
        '</div>';

      const detailsEl = root.querySelector('details.settings');
      if (detailsEl) {
        detailsEl.addEventListener('toggle', () => {
          state.settingsOpen = detailsEl.open;
        });
      }
    }

    document.addEventListener('click', (event) => {
      const target = event.target.closest('[data-action]');
      if (!target || target.tagName === 'INPUT' || target.tagName === 'SELECT') return;
      const action = target.getAttribute('data-action');
      const name = target.getAttribute('data-name');
      if (action === 'probe' && name) {
        state.probing[name] = true;
        render();
      }
      vscode.postMessage({ type: action, name });
    });

    document.addEventListener('change', (event) => {
      const target = event.target;
      const action = target.getAttribute('data-action');
      if (!action) return;
      if (action === 'toggle') {
        vscode.postMessage({
          type: 'toggle',
          name: target.getAttribute('data-name'),
          enabled: Boolean(target.checked),
        });
      } else if (action === 'pw-browser' || action === 'pw-headless') {
        const browserEl = document.getElementById('pw-browser');
        const headlessEl = document.getElementById('pw-headless');
        vscode.postMessage({
          type: 'updatePlaywright',
          browser: browserEl ? browserEl.value : 'chrome',
          headless: headlessEl ? Boolean(headlessEl.checked) : true,
        });
      }
    });

    window.addEventListener('message', (event) => {
      const msg = event.data;
      if (!msg) return;
      if (msg.type === 'state') {
        state.snapshot = msg.snapshot;
        state.busy = Boolean(msg.busy);
        if (typeof msg.statusMessage === 'string') {
          state.statusMessage = msg.statusMessage;
          state.statusError = Boolean(msg.statusError);
        }
        render();
      } else if (msg.type === 'probeResult') {
        state.probing[msg.name] = false;
        state.probes[msg.name] = msg.result;
        render();
      }
    });

    vscode.postMessage({ type: 'ready' });
  </script>
</body>
</html>`
}
