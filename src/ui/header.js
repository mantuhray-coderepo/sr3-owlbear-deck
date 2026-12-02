export function renderHeader(container, state) {
  const roleBadge = state.ready
    ? `${state.playerRole} • ${state.playerName || 'Connected'}`
    : 'CONNECTING...';

  container.innerHTML = `
    <div style="display: flex; align-items: center; gap: 8px;">
      <strong style="letter-spacing: 0.04em;">SR3 TACTICAL</strong>
    </div>
    <span class="badge">${roleBadge}</span>
  `;
}
