/** Writes sound of one channel as a WAV, which every browser reads and says the exact length of. */

/** How many bytes there are before the sound. */
const HEAD = 44;

/** What is louder than a file can hold is as loud as it can. */
export function writeWav(sound: Float32Array, rate: number): Uint8Array<ArrayBuffer> {
  const long = sound.length * 2;
  const bytes = new Uint8Array(HEAD + long);
  const view = new DataView(bytes.buffer);
  const text = (at: number, words: string) => [...words].forEach((one, i) => view.setUint8(at + i, one.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, HEAD - 8 + long, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  // Whole numbers, one channel, so many to a second, and so many bytes to a second and to each.
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, long, true);
  sound.forEach((value, i) =>
    view.setInt16(HEAD + i * 2, Math.round(Math.max(-1, Math.min(1, value || 0)) * 32767), true),
  );
  return bytes;
}
