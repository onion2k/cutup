# A script fitted to the plan, and the checks beside the video

State: landed on main at d309f0e, 2027-01-01.

What came of a review of the editor: a script that was written without a thought to the plan fell into one chapter, and was then
said to have no hook, no chapters and no close. And what is worth a look was only said as a video was saved, all of it alike.

- [x] 1. **Which shots could be which part.** `core/fitting.ts`: the first is the hook, the last the close, and the rest is shared out
      among the chapters of the plan by how long it takes to say. Offered in the script, to be used, adjusted or ignored. The plan is not
      changed by it, no shot is moved, and it is one step back. Proved by `test/fitting.test.ts` and `smoke/worth.spec.ts`.
- [x] 2. **Errors, warnings and suggestions.** Each check says which it is. A missing hook is a suggestion, which one press settles. Any but a
      missing file can be let be, by `core/letting.ts`, which is kept with the project, until there is more of it. `test/checks.test.ts`.
- [x] 3. **The list beside the video.** `page/worth.ts`: in the details while nothing is chosen, and again as a video is saved, with what is
      all right, and a button that plays from two seconds before to two seconds after. `smoke/worth.spec.ts`.
- [x] 4. The pass.

Out of scope: a view of its own for the checks; a check of what the words mean; changing the plan by the script.
