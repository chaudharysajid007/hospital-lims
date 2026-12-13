// Keeps unsaved result values in this browser tab, so a login that runs out
// in the middle of result entry doesn't throw away what was typed.
// sessionStorage is per tab and is cleared when the tab is closed.
const PREFIX = 'lims:draft:';
const key = (userId, testId) => `${PREFIX}${userId}:${testId}`;

export const readBackup = (userId, testId) => {
  try {
    return JSON.parse(sessionStorage.getItem(key(userId, testId)));
  } catch {
    return null;
  }
};

export const writeBackup = (userId, testId, backup) => {
  try {
    sessionStorage.setItem(key(userId, testId), JSON.stringify(backup));
  } catch {
    // storage full or blocked: nothing more we can do
  }
};

export const dropBackup = (userId, testId) => {
  try {
    sessionStorage.removeItem(key(userId, testId));
  } catch {
    // ignore
  }
};

// On log out, or when someone else logs in on this tab, remove other people's values
export const dropAllBackups = (keepUserId) => {
  try {
    Object.keys(sessionStorage)
      .filter((k) => k.startsWith(PREFIX) && !(keepUserId && k.startsWith(`${PREFIX}${keepUserId}:`)))
      .forEach((k) => sessionStorage.removeItem(k));
  } catch {
    // ignore
  }
};

// Where to go after logging in: only a page inside this app, never another site
export const safeNext = (search) => {
  const next = new URLSearchParams(search).get('next') || '';
  if (!next.startsWith('/') || next.startsWith('//') || next.includes('\\') || next.startsWith('/login')) return '/';
  return next;
};
