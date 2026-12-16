// Which games belong on the public list. A quiet game drops off after 6 hours, except:
// - a sponsored tournament: listed while sign-ups are open, until 6 hours past its start time
// - an always-open tournament nobody sits at yet: it is waiting for its first player, however long that takes
//   (with someone in a seat and 6 quiet hours, that person is gone: the Lobby opens a fresh one instead)
export const QUIET_MS = 6 * 3600 * 1000;
export const isListed = (t, now) => now - t.at < QUIET_MS
  || (!!t.sponsor && (!t.sponsor.startAt || t.sponsor.startAt > now - QUIET_MS))
  || (!!t.house && t.status === 'waiting' && !t.players);
