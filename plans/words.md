# How words come

State: landed on main at d52c830, 2027-01-01.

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

## Moving for as long as the card is there

- Seven more ways in: from the right, flying in from either edge of the frame, zoom, spin, wipe, flicker.
- Six ways that go on `throughout`, in `core/going.ts`: across the screen, along in one line, rolling up, one part at a time, a slow drift, a slow growth. They move all the words as one, by how much of the card is over, so its length is how fast it goes. They have no use for by what or how long, which are kept for going back to another way. Captions have none of them.
- On a card with nothing behind it the marks go along, so a name strip slides whole.
- A cut keeps `whole`, how long the card was, on both parts, so nothing jumps. Choosing a way again drops it.
- A card `list`, Rolling credits: `Filmed by: Ada`, a line each, laid by `core/listing.ts` in two columns where there is room, and rolling from the start. A card `ticker`, Running line, along the top, as captions are at the bottom. Neither can be left out by a pack, as those that were made before them say nothing of it.
- Both come long enough to be read. One that is too brief says so, with a button that gives it the time.
- Rolling credits go last, before still ones, and what is added later goes before both.

## Leaving, more ways, loops and packs

- `leaves` of a title is as `appears`, by the same ways. `leavingAt` says of `into` how much is still to come, so a way out is its way in, run backwards, and `pieceAt` turns what it does about: it goes on in the way it was going, the first to come going first. What was typed is taken back from its end. A way with no `goes` is none to leave by, as a bounce.
- It is over before the card becomes what is next. Where words are coming and leaving at once they come. What goes on throughout does not leave. What lies over a video goes with the last of its words.
- On a cut the first of the two has as `gone` how much of the leaving is after it.
- Eight more ways in: numbers that count up, letters found out one by one, out of a blur, flipped up, stretched, gathered from all over, a glitch, out of a bar of colour. What looks like chance is worked out from which piece it is, so a frame is always the same. `says` of a way is what a piece says meanwhile.
- Four that loop, `keeps` of a way: a wave, a pulse, a sway and a wobble. They go by frames and not by how long the card is, piece by piece.
- The start of a card in a pack has `appears` and `leaves`, which a card has from then on as if they had been chosen for it. An assistant can say them, as the text for one tells.

## Out of scope

How captions leave. What plays as a way is chosen in the pack editor, which draws its cards still.

## Parts

- [x] 1. The core: the ways, reading, edits, cuts, the fuzzer. Check: `npm run check:quick`.
- [x] 2. Drawing. Check: `smoke/words.spec.ts`: the last frame of each way is the still card, and the first is not.
- [x] 3. The details of a card, the captions' panel, and a look at it as it is chosen. Check: a step in `smoke/words.spec.ts` by the real controls.
- [x] 4. The pass, and landing.
- [x] 5. The ways that go on throughout, and credits as a list. Check: `test/going.test.ts`.
- [x] 6. Drawing them, the two cards and the controls. Check: `smoke/words.spec.ts`.
- [x] 7. The pass, and landing.
- [x] 8. Leaving, the new ways in and the loops, in the core and drawn. Check: `test/appearing.test.ts`, `smoke/words.spec.ts`.
- [x] 9. The controls, packs and assistants. Check: `smoke/words.spec.ts`, `smoke/packmaker.spec.ts`, `test/brief.test.ts`.
- [x] 10. The pass.
- [x] 11. Landing.

## As measured

On the graphics card of the Mac it is meant for, two cards over a 1080p video with every letter on its way: 30 frames a second, 5 ms of work at the 95th percentile of 16, no stall.

Credits that roll and a strip that slides, over the same video: 30 frames a second, 1.6 ms of work at the 95th percentile, no stall.

Words that come into focus by the letter and leave so: 30 frames a second, 2 to 6 ms of work at the 95th percentile, no stall. With a blur for each letter by itself it was 42 ms and 25 frames a second, so those about as blurred as each other are blurred as one. A few frames take 25 ms all the same, which nobody has looked into.
