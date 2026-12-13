// save.js — stars per maze (72 total), best score, unlocked frontier.
const KEY = 'mirrorforge-save-v1';
export function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && Array.isArray(s.stars)) return { stars: s.stars, best: s.best | 0, unlocked: s.unlocked | 0 };
  } catch {}
  return { stars: Array(24).fill(0), best: 0, unlocked: 0 };
}
export function storeSave(save) {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch {}
}
export const totalStars = (save) => save.stars.reduce((a, b) => a + b, 0);
