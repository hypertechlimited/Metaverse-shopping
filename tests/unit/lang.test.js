import { describe, it, expect } from 'vitest';
import { LANG_MODES, LANG_CYCLE, DEFAULT_LANG, normalizeLang, nextLangMode, langButtonLabel } from '../../src/ui/lang.js';

describe('language modes', () => {
  it('defaults to the authored bilingual display', () => {
    expect(DEFAULT_LANG).toBe('both');
    expect(LANG_MODES.BOTH).toBe('both');
    expect(normalizeLang(undefined)).toBe('both');
    expect(normalizeLang('klingon')).toBe('both');
    expect(normalizeLang(42)).toBe('both');
  });

  it('accepts only the three known modes', () => {
    expect(normalizeLang('ne')).toBe('ne');
    expect(normalizeLang('en')).toBe('en');
    expect(normalizeLang('both')).toBe('both');
  });

  it('cycles both → ne → en → both', () => {
    expect(LANG_CYCLE).toEqual(['both', 'ne', 'en']);
    expect(nextLangMode('both')).toBe('ne');
    expect(nextLangMode('ne')).toBe('en');
    expect(nextLangMode('en')).toBe('both');
  });

  it('labels the HUD toggle for every mode', () => {
    expect(langButtonLabel('both')).toBe('ने·EN');
    expect(langButtonLabel('ne')).toBe('ने');
    expect(langButtonLabel('en')).toBe('EN');
    expect(langButtonLabel(/** @type {any} */ ('garbage'))).toBe('ने·EN');
  });
});
