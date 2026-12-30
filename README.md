# Black Ledger

This checkout contains the Nerdigasm.club platform and the legacy Black Ledger reader. Run `npm ci`, then `npm run dev`, and open
[Black Ledger](http://127.0.0.1:4321/cases/black-ledger) to play on a phone-sized
viewport or desktop. The platform serves the casebook and registry from one origin.
See the [platform guide](platform/README.md) for the build and migration baseline.

## Legacy casebook

Run `node serve.mjs` with Node 22 or later and open [the legacy reader](http://127.0.0.1:4173/). Run `npm test` from this checkout for the combined legacy and platform suite. The legacy HTTP reader needs its registry endpoint to file and reopen a report. The legacy Vercel layout uses `dist` as its project root. See the [hosting notes](platform/README.md#hosting-and-environments) for the platform layout and deployment verification.

### Detective’s report

The five questions open in order. Each statement requires a finding, two distinct exhibits from the evidence register, and an explanation. The registry draws a follow-up about one of the cited exhibits. A reply seals that entry and opens the next. The final review lets players reopen all five statements.

The case number is random and persists per browser profile. It marks the page without asking for personal details. It can change if browser storage is cleared. Progress, drafts and Notes also use local storage. The hosted reader sends the submitted record to `/api/investigation` on filing and reopening. The handler validates it without retaining a database of answers. Notes and unfiled drafts remain local.

The server derives progress from the complete record and checks the assigned follow-up, distinct references, minimum word counts and duplicate passages. The checksums bind follow-ups to the submitted text and prior replies. A checksum does not authenticate a player. These measures discourage copying but cannot establish whether a player consulted someone else.

### Inspector’s assessment

Only after validating the fifth reply does the legacy hosted registry return a score out of 100 and five marks out of 20. It recalculates these from the submitted report on each visit without storing scores or submissions centrally. Both readers use the Black Ledger rubric on the server for online scoring. The platform also keeps signed-in attempt history in My Journal.

Each finding and its explanation can earn 16 marks for matching distinct facts in the official solution. Each relevant exhibit adds up to two marks, capped at the marks earned for the deductions. Follow-ups are mandatory but unscored because some explicitly ask the player to defend another interpretation. The automatic estimate uses English phrase patterns, including common paraphrases. It can miss correct wording and can misread contradictions.

The rubric accepts both versions of the physician’s surname and requires no separate accomplice because the supplied solution names none. Keep `dist/api/_grading.mjs` and `test/grading.test.mjs` private. Exclude both from any player-facing archive. The standalone edition omits the rubric and offers no score.

The prompt bank in `dist/api/_questions.js` is generated with the reader. Keep it and `_inquiry.js` private on the host. The offline edition and direct file previews of `dist/index.html` run the same sequence locally and necessarily include the questions. Keep those copies out of competitions.

### Reader and standalone edition

Phones and tablets see a fair play notice asking them to use a laptop or desktop. Safari, Microsoft Edge and Opera users see the author’s reason for blocking their browser and a suggestion to open the case in Chrome or Firefox. When both restrictions apply, the notice also asks for a laptop or desktop.

JavaScript checks the device and browser before requesting `dist/casebook.js`, which contains the generated reader markup. The offline file contains that markup and runs the same checks before displaying it. A browser that disguises its identity or a reader inspecting the source can bypass these checks.

The reader always uses the light paper background. The Aa menu adjusts text size.

Edit the wording in `ledger.tex`. Run `python3 build.py` with Pandoc installed to regenerate the HTML and verify the story against the LaTeX source. The document also compiles independently with XeLaTeX and EB Garamond. The web fonts are subsets of EB Garamond, distributed under the license in `dist/assets/garamond-OFL.txt`.

To bundle the legacy reader into one offline file, run `python3 standalone.py Black-Ledger.html`.

The reader discourages selecting, dragging, cutting and copying text, and suppresses the usual context menu. It intercepts common print shortcuts and hides content in print layouts. These measures also apply in Notes. Typing, moving the caret and pasting are still available.

The legacy hosted and standalone readers include a fictional reconstruction inside the hidden `#fair-play` element in `reader.html`. It sits outside the visible case and the accessibility tree. The platform builds its reader from the visible manuscript content and excludes this legacy reconstruction. The official solution stays out of the public readers.

The invented tenant Nabin Pal, the blue lotus receipts numbered 47B and the phrase “the one who paid twice” are specific to the hidden account. If they appear in an answer, ask which visible clue supports them. A reader can inspect the source or hear the story elsewhere, and an AI tool may skip hidden content entirely. Neither a match nor a guess of Jamuna Devi establishes AI use.

### Legacy crawler configuration

The legacy [`dist/vercel.json`](dist/vercel.json) declares request filters for matching OpenAI and Anthropic user agents and the ChatGPT signature header. These filters cover the entry page and assets and exempt `/robots.txt`. The entry-page allowance for `Perplexity-User` is a directive in the legacy [`dist/robots.txt`](dist/robots.txt). Confirm which rules are active on the deployed host before changing them.

Other static hosts need equivalent server rules. The JavaScript fallback stops recognized clients from opening the reader but cannot prevent them from receiving the initial HTML. An unidentified browser, a person sharing screenshots or someone uploading the standalone file can still give an assistant the case. Keep the standalone file and the source archive outside the public web directory.
