# Intensifier table + Actions quota — research notes (2026-12-06, ~19:35 UTC)

Two checks run against the MusicAtlas side chat's live state. Both are for that
chat, not the main chat.

## 1. Intensifier table: what the literature actually supports

The claim in `web/arithmetic.js` (lines 30–35, branch `feat/arithmetic-tab`) is
that the INTENSIFIERS values are "consensus medians, not inventions."

Verdict: OVERCLAIMED. The ordering is supported by the literature; the exact
decimals are not traceable to any published table I could access.

### Bass, Cascio & O'Connor (1974) — the amount study

- Bass, B. M., Cascio, W. F., & O'Connor, E. J. (1974). Magnitude estimations
  of expressions of frequency and amount. *Journal of Applied Psychology*,
  59(3), 313–320. https://doi.org/10.1037/h0036653
- Tech report: TR-61, 1 Apr 1973, ERIC ED 079 379 (public PDF at
  https://archive.org/download/micro_IA41153034_0027/micro_IA41153034_0027.pdf).
- Method: magnitude estimation, N=175 (130 in the quantity analysis), each
  subject's anchor normalised to 50, log-transformed; geometric means + SDs
  for 44 amount expressions, none to all. Generalisable across three
  age/education/occupation groups and invariant to important vs unimportant
  context — so a single fixed table is methodologically sound.
- Table 4 ordinal ladder (descending means), verified from the TR-61 text:
  All > exhaustive amount > almost entirely > completely > extraordinary
  amount > almost completely > extremely abundant > extreme amount > great
  amount > great deal > very much > full amount > a lot of > much >
  quite a bit of > a good bit of > considerable amount > pretty much >
  fairly much > ample amount > adequate amount > moderate amount > some >
  to some extent > to some degree > somewhat > limited amount > a little >
  small amount > comparatively little > a little bit of > not much >
  small degree > very little > slight amount > meager amount > scanty
  amount > minimum amount > trifling amount > scarcely any > trivial
  amount > insignificant amount > hardly any > none.
- PROBLEM: the mean column in the public TR-61 scan is OCR-destroyed
  (garbled strings where the numbers should be); only the SD column
  survived legibly. The exact geometric means are NOT recoverable from
  that scan. The journal version is paywalled (PsycNet abstract only).
  So there are no exact published percentages for "a bit" / "somewhat" /
  "a lot" in hand from this source.
- Check of the shipped table against the ladder: ordering holds.
  "a little bit" (.12) < "a little" (.15) matches Bass. "somewhat" (.30)
  sits below "pretty much" (.45), matching Bass. Note Bass puts "some"
  ABOVE "somewhat" — no contradiction (no "some" entry in the parser),
  but if "some" is ever added it belongs above somewhat.
- "a wee bit" / "a tiny bit": NOT among Bass's 44. Placing them below
  "a little bit" (.12) is a reasonable inference, not a published value.
- "slightly": NOT in Bass's amount list at all. It appears in Cliff (1959)
  as an intensity multiplier (see below).

### Cliff (1959) — "Adverbs as multipliers"

- Cliff, N. (1959). Adverbs as multipliers. *Psychological Review*, 66,
  27–44. Multipliers on adjective intensity, unmodified = 1.000.
- Only one value is legible in the TR-61 reprint of Cliff's Table 2:
  slightly = .538. The rest (somewhat, rather, pretty, quite, decidedly,
  unusually, very, extremely) are illegible in this scan.
- IMPORTANT: a multiplier is a different quantity from the parser's dosage.
  "slightly X" = 0.538x the intensity of "X" (a downtoner on intensity),
  NOT a 10% pull toward X. Do not cite Cliff's .538 as support for
  slightly=.10.

### Wright et al. (1994) — the "quite" trap

- Wright, D. B., Gaskell, G. D., & O'Muircheartaigh, C. A. (1994). How
  much is "quite a bit"? *Applied Cognitive Psychology*, 8(5), 479–496.
  "Quite a bit" is interpreted against self vs group norms — supports
  leaving "quite" out of the table (already done in the code).

### Simpson (1944) — not applicable

- Simpson, R. H. (1944). Frequency medians: always 99, often 78,
  sometimes 20, seldom 10, never 0. Frequency, not degree — not
  applicable to the dosage table.

### Recommended fix (small)

Reword the comment in `arithmetic.js` to "consensus-ordered seed values:
ordering from Bass et al. (1974) Table 4; exact decimals are seeds, shown
to the user in the parse chips" and add the Bass citation. No value
changes needed — the ordering is right, and the chips already display the
interpreted percentage, which is the transparency mechanism the design
relies on. Exact Bass geometric means remain unrecovered (need the journal
PDF or a cleaner scan) — flag as unrecovered, not zero.

## 2. Actions quota does not touch MusicAtlas

- Pending update in the pipeline: GitHub Actions at 90%, 181 minutes left
  until Jan 1; FML runs will keep hitting the quota wall.
- MusicAtlas repo is PUBLIC — verified 2026-12-06 19:31 UTC via a logged-out
  guest fetch of https://github.com/cheeseonamonkey/MusicAtlas
  ("Visibility: Public").
- `embeddings.yml` runs on `ubuntu-latest` (standard runner; verified in
  the workspace copy at
  /home/hatch/workspace/musicatlas-marketing/embeddings-ci/embeddings.yml,
  line 24).
- GitHub Docs, "GitHub Actions billing"
  (https://docs.github.com/en/billing/concepts/product-billing/github-actions):
  "Standard GitHub-hosted runners in public repositories" remain free
  independently and "do not reduce the included compute usage."
- Conclusion: the 45–75 min embeddings run and PR #2 CI cost $0 of the
  included compute usage. The 90% figure is the private-repo pool (FML is
  private; that is where the wall is). Nothing in the quota blocks
  merging PR #1 and firing the workflow.
- Caveats: larger runners are billed even in public repos — not the case
  here (ubuntu-latest). Artifact/cache storage is a separate meter with its
  own allowance; the embeddings artifacts' storage footprint is
  unquantified — worth a glance if the run uploads large artifacts, but it
  is not the minutes quota.
