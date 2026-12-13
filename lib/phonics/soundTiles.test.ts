import { describe, it, expect } from 'vitest';
import type { Word } from '../data/types';
import { soundTiles, soundsInOrder } from './soundTiles';

const w = (word: string, pronMw?: string): Word =>
  ({ id: word, word, def: '', sentence: '', tricky: false, chunks: [], pronMw }) as Word;

const labels = (word: Word) => soundTiles(word).map((t) => t.label);
const spelling = (word: Word) => soundTiles(word).map((t) => t.ch).join('');

describe('soundTiles', () => {
  it('labels each chunk with its sound', () => {
    expect(labels(w('quilt', 'ˈkwilt'))).toEqual(['kw', 'ɪ', 'lt']);
  });

  it('folds a silent letter into its neighbour instead of showing a letter tile', () => {
    // the aligner gives /r/ to the silent "w" and nothing to "r"
    expect(labels(w('wrist', 'ˈrist'))).toEqual(['r', 'ɪ', 'st']);
    expect(labels(w('shoes', 'ˈshüz'))).toEqual(['ʃ', 'u', 'z']);
  });

  it('keeps the spelling intact across tiles', () => {
    expect(spelling(w('wrist', 'ˈrist'))).toBe('wrist');
    expect(spelling(w('shoes', 'ˈshüz'))).toBe('shoes');
  });

  it('shows a plain schwa for the superscript one', () => {
    expect(labels(w('metal', 'ˈme-tᵊl'))).toContain('ə');
  });

  it('falls back to letter chunks without a pronunciation', () => {
    expect(labels(w('blonde'))).toEqual(soundTiles(w('blonde')).map((t) => t.ch));
  });
});

describe('soundsInOrder', () => {
  it('accepts identical-looking tiles in either order', () => {
    const tiles = [
      { ch: 'a', label: 'x' },
      { ch: 'b', label: 'y' },
      { ch: 'c', label: 'x' },
    ];
    expect(soundsInOrder([tiles[2], tiles[1], tiles[0]], tiles)).toBe(true);
    expect(soundsInOrder([tiles[1], tiles[0], tiles[2]], tiles)).toBe(false);
  });
});
