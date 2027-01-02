/**
 * The models that are too much to keep with the code: what says each voice but Heart, and what hears words. Each is fetched by
 * the browser from Hugging Face, where its makers give it out, once it is wanted, and by the tests. It is of one commit there
 * and held to its checksum, so that it is the very one that was tried. A new one goes in here, and nowhere else.
 */
export interface Model {
  readonly url: string;
  readonly size: number;
  readonly sha256: string;
}
type Row = readonly [from: string, sha256: string, size: number];

const KOKORO = 'onnx-community/Kokoro-82M-v1.0-ONNX-timestamped/resolve/dd4401a9add81ac692d20e240d22ec9dda82cc29';
const [ALL, EACH] = [
  'gradium/phonon-31m-en/resolve/a924866d9e6e2ad91fc3c797d3ef28587f021026',
  'gradium/phonon-voices/resolve/48cc4f312168a83651a71485b58640f09ad4bc36/voices',
];
const MESM = 'mesmertech/mesm-tts/resolve/ddaed5ab13f595e2913afa1915325c9ee3c14ed0/web/voices';

/** The large ones, each fetched once for all that go by it. */
const LARGE = {
  /** What hears words. */
  ears: ['ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-base.en-q5_1.bin', '4baf70dd0d7c4247ba2b81fafd9c01005ac77c2f9ef064e00dcf195d0e2fdd2f', 59_721_011], // prettier-ignore
  /** What says all of the full voices, as Gradium gives it out. */
  full: [`${ALL}/model.q8.gguf`, 'a7d9aad2cd6dc66473f24a08bc6d2939030ef4d751ef82349361fbef3272dbae', 64_512_352],
  /** What says the voices of Kokoro, and how long each sound lasts. */
  kokoro: [`${KOKORO}/onnx/model_quantized.onnx`, 'c0c02b3299fd97c34ea92a98e6d41eaa1a739c8f77bf685aac34bd7b34c1132c', 92_361_055], // prettier-ignore
} as const;
/** The small voices beside Heart, some 6 MB each. */
const SMALL = {
  wren: ['9a48ecf23b295d7d1c6f5f59d87bcf88fa0b8d43b88d2f04bc77530e4b6b6340', 5753308],
  everly: ['a3a06359a091039a0e4a18822a93b9da7819b87e8ec8ef7be30cae32ad7b05ec', 5753308],
  hadley: ['585aea65fef7f6b7482b738da9810c60424c41d2ded416e558a21911ab01b4d4', 5753308],
  miles: ['6a7d64b949e11cc03d6997f723c6cc4c431a9d8e337efc41e0e7c796d89db54e', 5753308],
  trevor: ['44423ad1ebf9bbcd50fd10abc5b7718d26edecf2a7875eed0b32dfbbd4129055', 5753308],
  bryony: ['78e91f5027a260912d360632f7e72f5e1121b69f3a371a3b520a48c893e25c32', 5753308],
  maeve: ['ae22f81f29eef92d9908fff3b57ee1a293fd3a32de558bedc8768905005b4b90', 5753308],
  edwin: ['504402db4acb29f69e73247a8782b13d9ef22a881de94f53c2f6802c51f5d38c', 6914412],
  hugh: ['4d6e7ec992c973ef097fbc08b838367160708f6f1a1ce0ddc31eef086f94e328', 5753308],
} as const;
/** What the full voices go by beside their model: how each sounds, a quarter of a megabyte or half of one, and what is the same for all. */
const MORE = {
  'full-config': [`${ALL}/config.json`, 'b5d0f88353638370d94035b7d73d7d6577c0554d78f8d7ecfd40490aae39ae85', 4634],
  'full-letters': [
    `${ALL}/tokenizer.json`,
    '691a00068fa7b989f2f3e5ae5daa2d1a5bb319f2d5360deafcfb19a8bb6e7936',
    277_967,
  ],
  'hadley-full': [`${EACH}/bXwrkHhURL1VFJdG.safetensors`, 'a879938aa9a2df0a8220bdadef88137929f71e887bd91e7db205bd5fa11661d2', 256_136], // prettier-ignore
  'harper-full': [`${EACH}/4SZHfMpw-p46Ywgs.safetensors`, '6b3da6e2d796a20c51af892c482bd6509fb88267a221aff83c870843dee2a123', 256_136], // prettier-ignore
  'easton-full': [`${EACH}/LMDIYE0Oa377Qh6Z.safetensors`, '45c582673cb20edb04ddcca2b5a8865ddfb0a82599efadb269021e87d20fbdd4', 256_136], // prettier-ignore
  'miles-full': [`${EACH}/d9XCyhjo4JhkHF1d.safetensors`, 'eab20e4f159b48cfbc01b1885804e24f681f80e7a64f909182763a4e3361bee8', 256_136], // prettier-ignore
  'tilly-full': [`${EACH}/4rdlkbxRv4m3UQTW.safetensors`, '1825368996affd46d115dc77a8e3b0b07dbc375e86109f8e3db44897d842c079', 256_136], // prettier-ignore
  'maeve-full': [`${EACH}/6PWnV0Nq4wu7RVBT.safetensors`, '56494ee67d533ad227ff0dfd0b1c13ff5aa91f1ad6e596e66c2986ba3005e844', 256_136], // prettier-ignore
  'bryony-full': [`${EACH}/gfP44RlHwr2kEwk7.safetensors`, 'bcc207a73b7885e45b49ab633d3377a10158292e3a7cef9cd6764ad107f1cb9b', 256_136], // prettier-ignore
  'freya-full': [`${EACH}/GgfEkEJtxZR7gnpy.safetensors`, 'eb3cd47418349e618408c16bea7153988b3ad04b41a6033039dd474a9a4dcd23', 256_136], // prettier-ignore
  'imogen-full': [`${EACH}/gDT1nz7Ie36ZhL-C.safetensors`, '1980ab3c35fa98a25b5f3b5e643fd852e14ca8a12a4a26b06aaf1abf2a8c68b1', 256_136], // prettier-ignore
  'elodie-rose-full': [`${EACH}/y9bQqIDnyxwqK01t.safetensors`, '21eade9d83b2e66b9364e1b6cd999a3a6704c000a71f27f34e05ace5cdfd58bb', 256_136], // prettier-ignore
  'lottie-full': [`${EACH}/m9MxpY6IUGXtWp76.safetensors`, 'a906ebf17e43fded12b3d6bd077abb2df33bc86eff51c1beeb82e5d416527db3', 256_136], // prettier-ignore
  'spencer-full': [`${EACH}/JOW0vchyswkQUMDS.safetensors`, 'cc9ac1107b0ffce282374a19beb7bfa95847724e6b7afbac991b4ae4277d5e6d', 256_136], // prettier-ignore
  'toby-full': [`${EACH}/dME3IWyZBvmh1n1q.safetensors`, '09ab315c7f4b72b4d71e66cb756184cedfb1f14d222d096e115bf95bfe7b29dc', 256_136], // prettier-ignore
  'alfie-full': [`${EACH}/X6NceqF285Gr04gb.safetensors`, '4de75497fff3030168e8aa6dca23ffeb332b1bc8c25d0bf3507ceadac953ae9c', 256_136], // prettier-ignore
  'hugh-full': [`${EACH}/YyKcxPG7iIgS3jsK.safetensors`, '3169d74b47a54d1eb15e4c243f56393abe9fe90c7e1c308ecf96ee67618b152a', 256_136], // prettier-ignore
  'edwin-full': [`${EACH}/zUCxzrOrugTSis03.safetensors`, 'ff1d0735b8b45710462b1d1f846da040f970c6eb62c7c2f36dbfb8e5bde74f1e', 256_136], // prettier-ignore
  'teddy-full': [`${EACH}/Zn7g6NxLqXlJb7Qi.safetensors`, 'baea0ea9506f3237a5ebfc61afb7c72dbd189c5603b199ef42fbb00dbda379e0', 256_136], // prettier-ignore
  emma: [`${KOKORO}/voices/bf_emma.bin`, '669fe0647f9dd04fcab92f1439a40eeb4c8b4ab1f82e4996fe3d918ce4a63b73', 522_240],
  lily: [`${KOKORO}/voices/bf_lily.bin`, '5e0ee32ebe64a467124976b14e69590746f1c4ce41a12b587a50c862edfea335', 522_240],
  lewis: [`${KOKORO}/voices/bm_lewis.bin`, 'b8f671cef828c30e66fdf0b0756a76bba58f6bb3398cbbf27058642acbcedb97', 522_240],
  fable: [`${KOKORO}/voices/bm_fable.bin`, 'f889083196807b4adb15e9204252165f503b8d33d3982e681c52443c49d798f1', 522_240],
} as const;

export type ModelId = keyof typeof LARGE | keyof typeof SMALL | keyof typeof MORE;
const rows: readonly (readonly [string, Row])[] = [
  ...Object.entries(LARGE),
  ...Object.entries(SMALL).map(([id, [sha256, size]]) => [id, [`${MESM}/${id}.pdn`, sha256, size]] as const),
  ...Object.entries(MORE),
];
export const MODELS = Object.fromEntries(
  rows.map(([id, [from, sha256, size]]) => [id, { url: `https://huggingface.co/${from}`, sha256, size }]),
) as Readonly<Record<ModelId, Model>>;
