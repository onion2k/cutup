/** Files that come as scripts, as the page may open no connection to fetch them by. See `bytes` in `vite.config.ts`. */
export async function bytesOf(text: string): Promise<Uint8Array<ArrayBuffer>> {
  const squeezed = Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));
  const whole = new Blob([squeezed]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(whole).arrayBuffer());
}
