export function renderCombatTab(container, state) {
  container.innerHTML = `
    <div class="status-card">
      <p><strong>Physical Combat Tracker</strong></p>
      <p style="color: var(--text-muted); margin-top: 6px;">
        Connected to Owlbear Rodeo. Scene items tracked: ${state.items.length}
      </p>
    </div>
  `;
}
