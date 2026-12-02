export function renderHeader(container, state) {
  container.innerHTML = `
    <div>
      <strong>SR3 TACTICAL</strong>
    </div>
    <span class="badge">${state.ready ? `OBR ONLINE (${state.playerRole})` : 'CONNECTING...'}</span>
  `;
}
