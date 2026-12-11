const key = 'classhub_display_preference';
const themes = new Set(['light', 'dark', 'system']);
const sizes = new Set(['small', 'normal', 'large']);

export function readAppearance(fallback = null, profileId = null) {
  try {
    const stored = profileId ? localStorage.getItem(`${key}_${profileId}`) : localStorage.getItem(key);
    const value = JSON.parse(stored || 'null') || fallback;
    return {
      theme: themes.has(value?.theme) ? value.theme : 'system',
      font: sizes.has(value?.font) ? value.font : 'normal'
    };
  } catch {
    return { theme: 'system', font: 'normal' };
  }
}

export function saveAppearance(value, profileId = null) {
  const theme = themes.has(value?.theme) ? value.theme : 'system';
  const font = sizes.has(value?.font) ? value.font : 'normal';
  try {
    const saved = JSON.stringify({ theme, font });
    localStorage.setItem(key, saved);
    if (profileId) localStorage.setItem(`${key}_${profileId}`, saved);
  } catch { /* storage unavailable */ }
  applyAppearance({ theme, font });
}

export function applyAppearance(value) {
  const theme = themes.has(value?.theme) ? value.theme : 'system';
  const font = sizes.has(value?.font) ? value.font : 'normal';
  const dark = theme === 'dark' || (theme === 'system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.classList.toggle('light', !dark);
  document.documentElement.dataset.fontSize = font;
}
