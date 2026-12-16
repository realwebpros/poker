// How long a table must be quiet (nobody touching it) before its sealed proofs open anyway.
// A cash table: 30 minutes, the game is over. A tournament that is paused or still being played: a full day, so a
// long break (or bots playing on while people are away) never opens folded cards mid-game; only an abandoned one opens.
export const revealAfter = (T) => (T.settings.mode !== 'cash' && (T.status === 'running' || T.status === 'paused') ? 24 * 3600 * 1000 : 30 * 60 * 1000);
