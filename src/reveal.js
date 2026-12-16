// How long a table must be quiet (nobody touching it) before its sealed proofs open anyway.
// Paused, or a tournament still being played: a full day, so a long break (or bots playing on while people are away)
// never opens folded cards mid-game; only an abandoned one opens. Otherwise (a cash table everyone left): 30 minutes.
export const revealAfter = (T) => (T.status === 'paused' || (T.settings.mode !== 'cash' && T.status === 'running') ? 24 * 3600 * 1000 : 30 * 60 * 1000);
