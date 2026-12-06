// discoveryLog.js — the lamplighter's log: every find, stamped with the sol
// and the ship's clock, kept newest-first for the panel at bottom-left.

export function createLog() {
  return [];
}

// The ship's clock: each sol is 24 hours long, so Sol 4 at 14:32 reads true.
export function clockText(state) {
  const hours = Math.floor((state.solTime / state.solSeconds) * 24);
  const minutes = Math.floor((((state.solTime / state.solSeconds) * 24) - hours) * 60);
  return `SOL ${state.sol} · ${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function addLogEntry(state, text, kind = 'info') {
  state.log.unshift({ time: clockText(state), text, kind });
  if (state.log.length > 8) state.log.length = 8;
}
