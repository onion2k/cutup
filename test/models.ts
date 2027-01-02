/** Before every test: what is asked of Hugging Face is answered from `models/`, a piece at a time, as it would come. */
import { readFileSync } from 'node:fs';
import { modelAt, modelHere } from '../build/models';

const PIECE = 1_000_000;
const real = globalThis.fetch;
globalThis.fetch = async (asked, how) => {
  const id = typeof asked === 'string' ? modelAt(asked) : undefined;
  if (!id) return real(asked, how);
  const bytes = new Uint8Array(readFileSync(await modelHere(id)));
  let at = 0;
  return new Response(
    new ReadableStream({
      pull(to) {
        if (at >= bytes.length) return to.close();
        to.enqueue(bytes.slice(at, (at += PIECE)));
      },
    }),
  );
};
