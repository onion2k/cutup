/** Files that come as scripts, as the page may open no connection to fetch them by. See `bytes` in `vite.config.ts`. */
export async function bytesOf(text: string): Promise<Uint8Array<ArrayBuffer>> {
  const squeezed = Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));
  const whole = new Blob([squeezed]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(whole).arrayBuffer());
}

/** A model that is too much for one script: parts of it, each of which has its bytes as text. See `models` in `vite.config.ts`. */
export interface Parted {
  readonly size: number;
  readonly parts: readonly { readonly at: number; readonly get: () => Promise<{ readonly default: string }> }[];
}
/** How many parts are on their way at once. */
const LANES = 3;
/** Puts every part of one where it belongs, lets go of each as the next comes, and says how much there is, from 0 to 1. */
export async function gathered(
  { size, parts }: Parted,
  into: (part: Uint8Array, at: number) => void,
  progress: (part: number) => void,
): Promise<void> {
  const left = [...parts];
  let got = 0;
  progress(0);
  const lane = async () => {
    for (let part = left.shift(); part; part = left.shift()) {
      const letters = atob((await part.get()).default);
      const bytes = new Uint8Array(letters.length);
      for (let i = 0; i < bytes.length; i++) bytes[i] = letters.charCodeAt(i);
      into(bytes, part.at);
      got += bytes.length;
      progress(got / size);
    }
  };
  await Promise.all(Array.from({ length: LANES }, lane));
  if (got !== size) throw new Error(`The model is ${got} bytes, and ought to be ${size}.`);
}
