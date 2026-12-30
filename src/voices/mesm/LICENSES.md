# Licences of what is in this bundle

| files | origin | licence |
|---|---|---|
| `engine/` (pdn v5), `paradee.mjs`, `paradee-worker.mjs`, `player.mjs`, `player-worklet.js`, `frontend/plx3.mjs`, `frontend/plx3_nn.wasm`, `frontend/misaki_lite.mjs`, `frontend/espeak_chain.mjs`, `frontend/tokenizer.mjs`, `check.mjs`, `example.html` | this project | Apache-2.0 (as this repository) |
| `models/v59_hq.pdn5`, `models/v59_turbo.pdn5` | Heart v5.9 weights | Apache-2.0 (as this repository) |
| `frontend/us_neon.plx3` | compact lossless encoding of misaki 0.9.4 (github.com/hexgrad/misaki) `us_gold.json` + `us_silver.json` with built-in OOV G2P | Apache-2.0 |
| `frontend/tokenizer.json` | the release's `tokenizer.json`, unchanged | Apache-2.0 |
| `frontend/misaki.js` | Paradee repository, `web/misaki.js` | Apache-2.0 |
| `frontend/kokoro-phonemize.mjs` | kokoro.js `src/phonemize.js` (github.com/hexgrad/kokoro), optional eSpeak NG adapter | Apache-2.0 |

**Built-in OOV G2P, no eSpeak NG required.** An optional `espeakUrl` / `espeak` loader is still supported if you wish to provide one.
