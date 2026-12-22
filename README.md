# Black Ledger

This checkout contains the RJ Mysteries publication. Run `npm run dev` and open
[Black Ledger](http://127.0.0.1:4321/cases/black-ledger) to play on a phone-sized
viewport or desktop. The platform serves the casebook and registry from one origin.
See the [platform guide](platform/README.md) for the build and migration baseline.

## Legacy casebook

Run `node serve.mjs` with Node 22 or later and open `http://127.0.0.1:4173`. Run `node --test` for the registry and build checks. On Vercel the project root is `dist`. Keep the API with the public files and deploy through the existing main branch. A plain HTTP file server cannot run the investigation.

## Detective’s report

The five questions open in order. Each statement requires a finding, two distinct passages from the evidence register, and an explanation. The registry draws a follow-up about one of the cited passages. A reply seals that entry and opens the next. The final review lets players reopen all five statements.

The case number is random and persists per browser profile. It marks the page without asking for personal details. It can change if browser storage is cleared. Progress, drafts and Notes also use local storage. The hosted reader sends the submitted record to `/api/investigation` on filing and reopening. The handler validates it without retaining a database of answers. Notes and unfiled drafts remain local.

The server derives progress from the complete record and checks the assigned follow-up, distinct references, minimum word counts and duplicate passages. The checksums bind follow-ups to the submitted text and prior replies. A checksum does not authenticate a player. These measures discourage copying but cannot establish whether a player consulted someone else.

## Inspector’s assessment

Only after validating the fifth reply does the hosted registry return a score out of 100 and five marks out of 20. It recalculates these from the submitted report on each visit. The application keeps no central record of scores or submissions and uses no external grading service.

Each finding and its explanation can earn 16 marks for matching distinct facts in the official solution. Each relevant exhibit adds up to two marks, capped at the marks earned for the deductions. Follow-ups are mandatory but unscored because some explicitly ask the player to defend another interpretation. The automatic estimate uses English phrase patterns, including common paraphrases. It can miss correct wording and can misread contradictions.

The rubric accepts both versions of the physician’s surname and requires no separate accomplice because the supplied solution names none. Keep `dist/api/_grading.mjs` and `test/grading.test.mjs` private. Exclude both from any player-facing archive. The standalone edition omits the rubric and offers no score.

The prompt bank in `dist/api/_questions.js` is generated with the reader. Keep it and `_inquiry.js` private on the host. The offline edition and direct file previews of `dist/index.html` run the same sequence locally and necessarily include the questions. Keep those copies out of competitions.

## Reader

Phones and tablets see a fair play notice asking them to use a laptop or desktop. Safari, Microsoft Edge and Opera users see the author’s reason for blocking their browser and a suggestion to open the case in Chrome or Firefox. When both restrictions apply, the notice also asks for a laptop or desktop.

JavaScript checks the device and browser before requesting `dist/casebook.js`, which contains the generated reader markup. The offline file contains that markup and runs the same checks before displaying it. A browser that disguises its identity or a reader inspecting the source can bypass these checks.

The reader always uses the light paper background. The Aa menu adjusts text size.

Edit the wording in `ledger.tex`. Run `python3 build.py` with Pandoc installed to regenerate the HTML and verify the story against the LaTeX source. The document also compiles independently with XeLaTeX and EB Garamond. The web fonts are subsets of EB Garamond, distributed under the license in `dist/assets/garamond-OFL.txt`.

To bundle the current site into one offline file, run `python3 standalone.py Black-Ledger.html`.

The reader discourages selecting, dragging, cutting and copying text, and suppresses the usual context menu. It intercepts common print shortcuts and hides content in print layouts. These measures also apply in Notes. Typing, moving the caret and pasting are still available.

Both builds include a fictional reconstruction inside the hidden `#fair-play` element in `reader.html`. It sits outside the visible case and the accessibility tree. The official solution stays out of the public reader. Keep the two accounts separate when editing.

The invented tenant Nabin Pal, the blue lotus receipts numbered 47B and the phrase “the one who paid twice” are specific to the hidden account. If they appear in an answer, ask which visible clue supports them. A reader can inspect the source or hear the story elsewhere, and an AI tool may skip hidden content entirely. Neither a match nor a guess of Jamuna Devi establishes AI use.

## Assistant access

Set the Vercel project’s Root Directory to `dist` so Vercel reads `dist/vercel.json`. Its firewall rules deny requests identifying ChatGPT or Claude in the user agent, along with requests carrying ChatGPT’s cloud browser signature identifier. The rules cover the entry page, direct requests for `casebook.js` and other assets. The only exception is `/robots.txt`, which tells the listed OpenAI and Anthropic clients to stay out of the whole site. The earlier entry-page exception for Perplexity remains separate.

Other static hosts need equivalent server rules. The JavaScript fallback stops recognized clients from opening the reader but cannot prevent them from receiving the initial HTML. An unidentified browser, a person sharing screenshots or someone uploading the standalone file can still give an assistant the case. Keep the standalone file and the source archive outside the public web directory.
