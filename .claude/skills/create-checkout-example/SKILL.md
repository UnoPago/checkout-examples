---
name: create-checkout-example
description: Create a new UnoPago Checkout integration example in this repository — a self-contained folder named `<stack>-<use case>-<integration>`, built only from the published documentation at documentacion.unopago.com/desarrolladores, plus its row in the root README and a report of every gap, ambiguity or contradiction found in those docs. Use when the user asks to "create an example", "add a checkout example", "new example with Express / Laravel / the SDK", "build nextjs-store-sdk", "port the store example to <stack>", "show how to integrate checkout with X", or invokes /create-checkout-example — even when they only name a stack or an integration — and before planning or implementing a new example through another workflow. Not for editing an existing example.
compatibility: Requires curl, jq and network access to documentacion.unopago.com and api.unopago.com.
---

# Create a UnoPago Checkout example

Produces one new example folder an integrator can copy and run, its row in the root
`README.md`, and a docs-gap report. An example is also a test of the public documentation: it
is built from what an outside developer can read, so every place the docs fall short has to
surface as a finding instead of being patched with inside knowledge.

Script paths below are relative to this skill's directory.

## Ground rules

- **The published docs are the only source of UnoPago facts.** That is
  `https://documentacion.unopago.com`, entered through `/desarrolladores`, plus the two OpenAPI
  definitions its reference page links. Never a local checkout of UnoPago's code or docs, the
  source of `@unopago/checkout-sdk` (under `node_modules` or anywhere else), an agent or
  connector that answers from UnoPago's systems, or what you remember about this API or about
  payment APIs in general. An integrator has only the docs: a fact from anywhere else makes the
  example work while hiding that the docs do not.
- **Nothing invented.** Every UnoPago name or value in the example — endpoint, header, field,
  enum value, event type, status code, error message, limit, test value, console label — must
  be findable in this run's snapshot. If you cannot point at where, it does not go in.
- **A gap is a finding, not an obstacle to guess around.** When the docs are silent, ambiguous
  or contradict themselves, log it (Step 3). Do not pick the likeliest reading, and do not try
  requests against the API until one works and call that the answer.
- **Sibling examples teach conventions and the app's flow, never facts.** Read them for
  layout, tone, README shape and what the app does. Their UnoPago details may come from
  sources this skill forbids, so re-derive each one from the snapshot; when a sibling does
  something the docs do not describe, that is a gap too.
- **One example, one folder.** Change nothing outside the new folder except the root
  `README.md`. Other sessions may be working in this checkout: a modified file you did not
  write is theirs, so never revert, stash or tidy it.
- **No commits, no secrets.** Never stage or commit. Never open, print or copy an env file
  that holds a key (`.env.local`), in any example. Only `up_test_` keys ever run.

## Workflow

- [ ] Step 1 — Fix the scope and the folder name
- [ ] Step 2 — Snapshot the docs and read them
- [ ] Step 3 — Trace every fact to its source and log the gaps
- [ ] Step 4 — Build the example
- [ ] Step 5 — Write its README and add it to the root README
- [ ] Step 6 — Verify
- [ ] Step 7 — Report

---

### Step 1 — Fix the scope and the folder name

Read the root `README.md` first: its "Nombres de las carpetas" section is the authority for the
name, and "Cómo está organizado un ejemplo" for what a folder holds. Today the name is
`<stack>-<caso de uso>-<integración>`, lowercase, joined by hyphens:

| Segment | What it is | Values so far |
| --- | --- | --- |
| stack | The framework, as one word | `nextjs` |
| use case | What the app is, as one English noun | `store` |
| integration | How the app talks to UnoPago | `rest-api` (plain HTTP calls), `sdk` (`@unopago/checkout-sdk`) |

- Names are English even though everything an integrator reads is Spanish:
  `nextjs-store-rest-api`, not `nextjs-tienda-api-rest`.
- Reuse one of those values exactly when the meaning is the same (`nextjs`, never `next` or
  `next-js`). Coin a new value only when none fits, and say so when you announce the name.
- A segment can contain a hyphen (`rest-api`), so never derive segments by splitting a name.
- The folder must not exist yet. Its name is also the package name in the manifest and the
  scope of the commits you suggest.

Unless the request says otherwise, the app is the closest sibling's: the same use case,
screens and steps, read from its README (the opening list and "Cómo funciona"), so a reader
can compare two examples side by side. That README says what the app does; how UnoPago behaves
comes only from Step 2. Ask only when the stack or the integration cannot be told from the
request, or when the folder already exists.

An example is complete: it runs end to end against a test environment, from creating the
charge to the app learning it was paid. It shows one way to integrate; leave the others out.
Announce, in the user's language, the folder name and the scope — the steps of the flow and
what it leaves out — and go on without waiting. If the user hands you an implementation plan
for the example, it sets the scope and the build order; the ground rules, Step 6 and Step 7
still apply.

### Step 2 — Snapshot the docs and read them

```bash
bash scripts/fetch-docs.sh <scratch dir outside the repo>/docs
```

It writes `llms.txt` (every page of the site and its path), `desarrolladores.md` (every
developer guide in full), `openapi.json` and `webhooks-openapi.json`, and prints one `page`
row per guide with its line range inside `desarrolladores.md`. If it exits non-zero, stop and
report it: there is no fallback source.

Read in full, by line range, every guide the example touches — whole pages, not search hits:
the rule that matters is often a paragraph away from the keyword. Choose pages from the
printed index. A checkout example normally starts from these:

- Always: `/desarrolladores` itself, then under it `inicio-rapido`, `autenticacion`,
  `sandbox`, `pasar-a-produccion`, `checkout/sesiones`, `webhooks/configurar`,
  `webhooks/verificar-la-firma`, `webhooks/eventos`, `conceptos/errores`,
  `conceptos/idempotencia`, `conceptos/montos-y-monedas`.
- An embedded checkout: `checkout/checkout-embebido`.
- The SDK: `checkout/sdk`, `checkout/sdk/insertar`, `checkout/sdk/webhooks`.

Then follow every link those pages make to a page you have not read, when it bears on what the
example does. The rest of the site is official too: the console's screens are under
`/instituciones` and the buyer's under `/pagadores`. Find such a page's path in `llms.txt` and
fetch it into the snapshot directory, under any file name:

```bash
curl -fsSL https://documentacion.unopago.com/<path>.md -o <snapshot dir>/<name>.md
```

Field-level facts — type, required, enum, nullable — are only in the OpenAPI files. Error
statuses are in the guides and in the OpenAPI files: read both and compare. Query the files
with `jq`:

```bash
D=<snapshot dir>
# Find an operation.
jq -r '.paths | to_entries[] | .key as $p | .value | to_entries[]
  | select(.key | test("^(get|post|put|patch|delete)$"))
  | "\(.key | ascii_upcase) \($p)\t\(.value.summary // "")"' "$D/openapi.json" | grep -i checkout
# A request body: what is required and every field name, then one field.
jq '.paths["/v1/checkout-sessions"].post.requestBody.content["application/json"].schema
  | {required, fields: (.properties | keys)}' "$D/openapi.json"
jq '.paths["/v1/checkout-sessions"].post.requestBody.content["application/json"].schema
  .properties.successUrl' "$D/openapi.json"
# The responses an operation documents.
jq '.paths["/v1/checkout-sessions"].post.responses | keys' "$D/openapi.json"
# A webhook event's payload.
jq '.webhooks.checkout_session_paid.post.requestBody.content["application/json"].schema
  | {required, fields: (.properties | keys)}' "$D/webhooks-openapi.json"
```

### Step 3 — Trace every fact to its source and log the gaps

Before writing integration code, write `sources.md` beside the snapshot directory — not
inside it, because Step 6 searches that directory, and never in the repo. Walk the flow you
announced step by step: one row per thing the example does with UnoPago — each request, each
response field it reads, each header, each event it handles, each error it reacts to, each
test value and console step its README will give. Facts one section states together can share
a row.

```markdown
| What the example does | Fact it relies on | Source |
| --- | --- | --- |
| Creates the session | `POST /v1/checkout-sessions` with a bearer key | /desarrolladores/checkout/sesiones#crear-una-sesión |
| …reads the buyer's … | … | none — G1 |
```

A source is a page and its section, or the `jq` path inside an OpenAPI file. A row you cannot
fill is a gap. These are the kinds that have come up building these examples, so look for them:

- A value or format the docs never bound: whether a URL field accepts `http://localhost`,
  whether a field is required, what a `null` means.
- A snippet with no statement of which parts are required or of what comes back: the
  attributes of an embedding `<iframe>`, the headers of a request, the options of an SDK call,
  the properties of the value it returns.
- Behavior that differs between a test environment and the real account, stated for only one.
- A console screen, menu path or button label the README has to quote and no page names.
- An error the example must handle whose status or body is not documented.
- A guide and an OpenAPI file that disagree, or one that omits what the other states; a
  snippet that disagrees with its own prose.
- In an SDK example, an export or a type that does not match its page. The compiler tells you;
  do not open the package to see what it "really" exports. The reverse holds too: a property
  that compiles but that no page mentions is a gap, not a fact.

Resolve each gap by the first of these that applies:

1. A documented way reaches the same result → use that way, even when it belongs to another
   way of integrating.
2. The scope you announced does not need the feature → leave the feature out. Never shrink
   the scope to make a gap go away.
3. Neither → the gap is blocking. Finish reading first, then ask every blocking question in
   one message, each worded so that one value or a yes/no answers it, and meanwhile build
   everything that does not depend on the answers.

Every gap goes in the report, whichever branch it took. The user's answer unblocks the build
but does not close the gap: its entry stays, marked as built on their answer. A sandbox request
may confirm what the docs state; when it shows behavior they do not state, record what you
observed in the gap's entry and resolve it like any other gap. Gaps keep turning up while you
build — a compiler error, a response that differs from the docs — and take the same branches.

### Step 4 — Build the example

Read the sibling closest in stack before writing, and mirror its layout. These conventions are
decisions, not accidents:

- **Language.** README, screens, user-facing routes (`/carrito`, `/pedidos`), code comments,
  log and error messages are in Spanish and address the reader as "tú". Identifiers, file
  names and the folder name are in English.
- **Self-contained.** Nothing is imported, extended or configured from outside the folder: no
  workspace, no shared package, no root config. Duplicate instead.
- **What every folder holds.** `README.md`; the stack's manifest and its lockfile, generated
  by the package manager and never written by hand; `.env.example` with a one-line Spanish
  comment per variable, named `UNOPAGO_API_KEY`, `UNOPAGO_WEBHOOK_SECRET` and `APP_URL` where
  the example needs them; its own `.gitignore`, because the root one only covers OS and editor
  files.
- **JavaScript stacks use pnpm**, with the `packageManager` and `engines.node` fields. Take
  every version from the registry now (`pnpm view <package> version`), not from memory or a
  sibling's manifest, and write against the framework's current docs: the installed version is
  likely newer than the one you know.
- **Deliberately absent:** lint and format config, CI, tests, a CSS framework, a UI kit. Every
  file an integrator has to read past hides the integration. Styling is plain CSS.
- **Secrets stay on the server**, and an environment variable is read when a request needs it,
  not at import: the build passes with no env file, and a missing variable fails with a
  message that names it.
- **Cite the docs in the code** where a rule comes from them, with a Spanish comment naming
  the page, as `lib/webhook-signature.ts` does in `nextjs-store-rest-api`.

For a non-JavaScript stack, use that stack's standard manifest, lockfile and env file, and
update "Cómo está organizado un ejemplo" in the root README, which today names `package.json`
and `.env.local`.

### Step 5 — Write its README and add it to the root README

Write the example's `README.md` in Spanish with the sibling's sections, in its order: what the
example shows → Requisitos → configuring the env file → running it → receiving webhooks on
your computer → paying with the test methods → Cómo funciona (a table of step, what happens,
files) → Antes de producción → Documentación (a link to every docs page the example was built
from).

- Whatever the README tells the integrator to click in the UnoPago console or to type into the
  test checkout is a UnoPago fact like any other: menu paths, button labels, test references
  and document numbers come verbatim from the snapshot. Inventing is easiest here, because a
  plausible label reads fine. Do not carry them over from the sibling's README: find each one
  again.
- File paths are inline code, not links: a path such as `app/pedidos/[orderId]/page.tsx`
  breaks a Markdown link.
- Link to another example only if its folder exists.

In the root `README.md`, add the example's row to the "Ejemplos" table —
`` | [`<folder>`](<folder>/) | <Stack> | <one sentence: what the app is, which checkout modes it uses, how it integrates> | ``
— and add to "Documentación" any page the new example leans on that is not listed yet.

### Step 6 — Verify

Run each check, fix what it finds and run it again. The report says which ones ran.

1. **Build.** Install with the stack's package manager and build with no env file present.
2. **Links.** From the repository root:

   ```bash
   bash scripts/check-doc-links.sh <folder> README.md
   ```

   A `dead` or `no-anchor` row means a page or section that was invented or has moved: go back
   to the snapshot for that fact.
3. **Literals.** List every UnoPago literal in the folder — paths, headers, fields, enum and
   status values, event types, error messages, test values, console labels — and look each one
   up in the snapshot:

   ```bash
   grep -rlF -- '<literal>' <snapshot dir>
   ```

   No file listed: remove the literal, or log the gap it was hiding.
4. **Isolation.** Compared with before you started, `git status --short` gains only the new
   folder and `README.md`. Nothing generated shows up in it (dependencies, build output, env
   files, local data), and nothing in the folder imports from `../`.
5. **Run.** Without an account you can still exercise whatever the docs specify completely —
   for instance sending your own endpoint a delivery you signed yourself the way the signature
   page describes, with a made-up secret passed as an environment variable on the command
   line. Paying a session needs the user's test key: run it only when they have put an env
   file in the new folder, and otherwise list those steps as not run.

### Step 7 — Report

Reply in the language the user writes in, and quote the docs verbatim, in Spanish:

```markdown
## Example
`<folder>` — <what it shows, in one sentence>. Root README: row added.

## Verification
| Check | Result |
| --- | --- |
| Build with no env file | passed · failed: <output> |
| Docs links | <n> checked, 0 failed |
| Literals | <n> looked up, all found |
| Isolation | clean |
| Run | <what ran> · not run: <what needs the user's test key> |

## Docs gaps
<n> found, <b> blocking. — or — None: every UnoPago fact in the example is in the docs.

### G1 · <Missing | Ambiguous | Contradiction | Broken> · <short title>
- **Where:** <URL#anchor, or "no page covers this">
- **What an integrator needs to know:** <the question, answerable in one sentence>
- **What the docs say today:** "<verbatim quote>" — or nothing
- **In the example:** <took the documented alternative: … · left the feature out · built on
  your answer: "…" · blocked>
- **Suggested change:** <which page and section should settle the question>

## Sources
| Part of the integration | Docs page |
| --- | --- |

## Suggested commits
<Conventional Commits scoped to the folder, as `git log` shows: `feat(<folder>): …`>
```

A suggested change names where the answer belongs and which question it must settle. It
supplies the answer only when the user gave it: you do not know it, and a guessed sentence
pasted into the docs is the very failure this skill exists to prevent.

## Gotchas

- **Reference pages are stubs in Markdown.** A page under `/desarrolladores/referencia/` is a
  title and one paragraph; its fields exist only in the OpenAPI files. Guides are in Spanish
  and OpenAPI descriptions in English; both are official, so when they disagree it is a
  Contradiction finding, not yours to break the tie.
- **The snapshot files are large:** `desarrolladores.md` is about 250 KB and `openapi.json`
  about 600 KB. Read the first by line range and the JSON through `jq`, selecting fields: one
  operation alone is about 45 KB.
- **Code samples come in tabs** (curl, Node.js, Python, PHP), and a tab's label does not say
  whether its sample uses the SDK: the Node.js tab calls `@unopago/checkout-sdk` on some pages
  and is hand-written on others, where the SDK has a section of its own. Check the imports,
  and take the samples that match the example's integration.
- **Do not read the docs through a fetch tool that summarizes.** A summary paraphrases names
  and drops conditions. Quote from the snapshot files.
- **A page's Markdown is its URL plus `.md`**, and a wrong path answers an HTML 404 page. Keep
  the `-f` in `curl`, so a wrong path fails instead of saving that page as if it were docs.
- **Anchors keep their accents** (`#crear-una-sesión`) and appear in the Markdown as
  `[#crear-una-sesión]` after the heading. Copy them from there.
- **`AGENTS.md` in the Next.js example is generated by `next dev`**, which writes it again
  when it is missing. It is not a conventions file: do not edit it or copy it to another
  stack. A new Next.js example gets its own on its first run; keep it as generated.
- **The repository is public and holds untracked files that are not yours** (`docs/`). They
  are internal notes that cite sources this skill forbids: read one only when the user hands
  it to you, take no UnoPago fact from it, and never move, extend, link or stage them.
- **Installing the SDK puts its source one `ls` away.** The SDK's pages are its contract: a
  type error against them is a finding, not a reason to open `node_modules/@unopago`.
