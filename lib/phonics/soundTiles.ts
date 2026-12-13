// Tiles for the Sound Unscramble game: the word's sound chunks, each labelled
// with its sound in IPA (from the dictionary pronunciation aligned to the
// chunk). A chunk with no sound of its own (a silent letter, e.g. the "w" or
// "e" the aligner leaves empty in "wrist"/"shoes") is folded into a neighbour,
// so every tile is a sound — never a stray letter among the phonetic symbols.
// Words without a pronunciation fall back to the letter chunks.

import type { Word } from '../data/types';
import { splitChunks } from './splitChunks';
import { chunkPhonemes } from './chunkPhonemes';

export interface SoundTile {
  /** The spelling this tile covers (tiles' `ch` join back to the word). */
  ch: string;
  /** What the child sees: the IPA sound, or the letters when there's no pronunciation. */
  label: string;
}

export function soundTiles(word: Word): SoundTile[] {
  // Drop whitespace-only chunks (the space in a two-word phrase).
  const chunks = splitChunks(word.word).chunks.filter((c) => c.text.trim() !== '');
  const ipas = chunkPhonemes({ ...word, chunks });
  if (!ipas) return chunks.map((c) => ({ ch: c.text, label: c.text }));

  const tiles: SoundTile[] = [];
  let lead = ''; // silent chunk(s) before the first sounded one
  chunks.forEach((c, i) => {
    const ipa = (ipas[i] ?? '').replace(/·/g, '');
    if (!ipa) {
      if (tiles.length) tiles[tiles.length - 1].ch += c.text;
      else lead += c.text;
      return;
    }
    tiles.push({ ch: lead + c.text, label: ipa });
    lead = '';
  });
  if (lead) tiles.push({ ch: lead, label: lead }); // no sounded chunk at all
  return tiles;
}

/** Correct when the sounds are in order — identical-looking tiles are interchangeable. */
export function soundsInOrder(answer: SoundTile[], tiles: SoundTile[]): boolean {
  return answer.length === tiles.length && answer.every((t, i) => t.label === tiles[i].label);
}
