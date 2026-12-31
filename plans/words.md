# How words come

State: landed on main at 69b02c5, 2026-12-31.

Agreed 2026-12-31. Facts hold on `7722637`. The words of any card, and of captions, can come on in one of several ways, by the letter, by the word or all at once. Without one they are there at once, as they were.

## What others have

- Descript has fade, slide, wipe, scale, pop, bounce and more, each by character, word, line or paragraph, in and out, with a length and an ease. Canva has them by character or word. CE.SDK says it as a style of writing and how far one piece laps over the next.
- Motion's examples begin a letter 0.03 to 0.05 s after the last, and a word 0.04 s. By a fixed step a long text takes many seconds, so here the length is that of all of it and the steps are worked out.

## Design

- `core/appearing.ts` has the ways, `Appearing` (`id`, `by`, `lasts` in frames, and `gone`, how much was over before a cut) and the sums: `turnOf`, how far on a piece is, and `poseOf`, how it lies then. No drawing in it.
- `appears` of a title is its own. `appears` of a project is that of its captions, which are in no item. Neither is there where nothing was said, so all that was saved reads as it did.
- It begins once the card has wholly come, after its transition, and a caption's as that is first seen. A caption's takes no more than half of the time it is there. A card's takes as long as it says, or a cut would change it; where the card is too short, the details say so.
- `seenAt` says `arriving` while it goes on, and nothing after, so that a card that has come is drawn once, as before.
- `draw/card.ts` lays a card once and draws it for each frame meanwhile: the ground, the marks and the picture are kept, and only words are drawn anew. Each run of words on a card (its text, its label) comes by itself, all at the same time.
- Letters are as they are seen, so an emoji or an accent is one. Scripts read from right to left come by the word, as their letters join, and a line of both directions comes whole.

## Out of scope

How words leave. Words timed to speech. A way of coming that a pack has for each of its cards.

## Parts

- [x] 1. The core: the ways, reading, edits, cuts, the fuzzer. Check: `npm run check:quick`.
- [x] 2. Drawing. Check: `smoke/words.spec.ts`: the last frame of each way is the still card, and the first is not.
- [x] 3. The details of a card, the captions' panel, and a look at it as it is chosen. Check: a step in `smoke/words.spec.ts` by the real controls.
- [x] 4. The pass, and landing.

## As measured

On the graphics card of the Mac it is meant for, two cards over a 1080p video with every letter on its way: 30 frames a second, 5 ms of work at the 95th percentile of 16, no stall.
