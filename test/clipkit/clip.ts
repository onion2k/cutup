/** The clips, in the browser, and a count of what its decoder has handed out and nobody has closed. */
export async function clip(name: string): Promise<File> {
  const answer = await fetch(new URL(`./clips/${name}`, import.meta.url));
  if (!answer.ok) throw new Error(`There is no clip ${name}.`);
  return new File([await answer.arrayBuffer()], name);
}

const given: VideoFrame[] = [];
/** How often a decoder was set up, which it is to begin and to begin again. */
export const count = { begun: 0 };
const Given = globalThis.VideoDecoder;
globalThis.VideoDecoder = class extends Given {
  constructor({ output, error }: VideoDecoderInit) {
    super({
      output(frame) {
        given.push(frame);
        output(frame);
      },
      error,
    });
  }
  override configure(config: VideoDecoderConfig) {
    count.begun++;
    super.configure(config);
  }
};
/** One that is closed has no format. */
export const open = () => given.filter(({ format }) => format !== null).length;
export const handedOut = () => given.length;

const context = new OffscreenCanvas(160, 96).getContext('2d', { willReadFrequently: true })!;
/** Which frame of its clip it is, which each says in eight bars along the top, light or dark, the least first. */
export function numberOf(picture: { width: number; height: number; data: Uint8ClampedArray }): number {
  const { width, height, data } = picture;
  let number = 0;
  for (let bit = 0; bit < 8; bit++)
    if (data[(Math.floor(height / 6) * width + Math.floor(((bit + 0.5) * width) / 8)) * 4]! > 128) number |= 1 << bit;
  return number;
}
export function numberIn(frame: VideoFrame): number {
  context.drawImage(frame, 0, 0, 160, 96);
  return numberOf(context.getImageData(0, 0, 160, 96));
}
