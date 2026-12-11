import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAppearance, readAppearance, saveAppearance } from '../src/utils/appearance.js';

test('saved theme and font survive a fresh read used by the login screen', () => {
  const values = new Map();
  const classes = new Set();
  globalThis.localStorage = {
    getItem: (key) => values.get(key) || null,
    setItem: (key, value) => values.set(key, value)
  };
  globalThis.window = { matchMedia: () => ({ matches: false }) };
  globalThis.document = {
    documentElement: {
      classList: { toggle: (name, on) => on ? classes.add(name) : classes.delete(name) },
      dataset: {}
    }
  };
  try {
    saveAppearance({ theme: 'dark', font: 'large' });
    assert.deepEqual(readAppearance(), { theme: 'dark', font: 'large' });
    assert.ok(classes.has('dark'));
    assert.equal(document.documentElement.dataset.fontSize, 'large');
    applyAppearance(readAppearance());
    assert.ok(classes.has('dark'));
    assert.ok(!classes.has('light'));
  } finally {
    delete globalThis.localStorage;
    delete globalThis.window;
    delete globalThis.document;
  }
});
