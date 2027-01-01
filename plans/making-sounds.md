# Cutup: a page that makes music and effects

State: landed on main at c678374, 2027-01-01.

Asked for 2027-01-01, in the owner's words: "I think that process should be integrated into Cutup, but as a separate page. When music and effects are created and approved they would be added to either the current pack or the library." Facts hold on `965b11d`. How it reaches the model, and what is on the page, was chosen by whoever built it.

## Acceptance criteria

1. On a page of its own, somebody writes how music or an effect is to sound, or begins from one that is ready-made, says how long it is and how many takes they want, and hears each.
2. A take that is good is kept in the library or in the pack that is on, by a name of their own.
3. An effect that began as one of the kinds there are is what a transition or a title sounds like, with its loudest moment on the cut.
4. There is nothing to start beside Cutup itself. Where there is no model, the page says so and what would help.
5. The model is asked by the page of Cutup on that computer alone, and nothing that is made, nor the model, is in this repository.

## Design

- **`takes.ts` (new, core):** what can be asked for, the ready-made ones, and what there is to know of an effect.
- **`build/maker.ts` and `maker.py` (new):** the server that gives out the page runs the model. A helper of its own would have been one more thing to start, at another address, which the page would have to be let out to.
- **`sounding.ts` (new, page).**

**Out of scope:** going on from a take, or changing part of it, which needs more of the model than there is; hearing a take with the video; tools for an assistant.

_Edge cases:_ under _Sounds that are made_ in `AGENTS.md`.

## Parts, in order

- [x] **1. What runs the model.** _Check: `test/takes.test.ts`, `test/maker.test.ts`._
- [x] **2. The page, and keeping, looked at.** _Check: `smoke/sounding.spec.ts`._
- [x] **3. Tried with the model itself.** _Check: by hand, on the owner's Mac._
- [x] **4. All of it on main.** _Check: the full check, but for the speed, which needs the owner's Mac._
