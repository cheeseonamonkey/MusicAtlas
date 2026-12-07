# PERSON × GENRE — research bundle

Does resemblance between artists decompose as an interaction between shared
people and shared genre? This directory holds the hypothesis and the six tests
run against it, in order. All measurements are on the exact W² profile geometry
of the atlas snapshot, degree-stratified, with split-half decoupling controls.

| File | Contents | Status |
|---|---|---|
| [PERSON-GENRE-HYPOTHESIS.md](PERSON-GENRE-HYPOTHESIS.md) | The hypothesis, the symbolised theorem, fitting protocol, falsification conditions, and the running status record (updated through Test 5). | Living document |
| [PERSON-GENRE-TEST1.md](PERSON-GENRE-TEST1.md) | No-fit 2×2 superadditivity test (90,000 pairs). | Not falsified: S = +0.276; split-half decoupled S = +0.362; genre-only cell ≈ 0.000. |
| [PERSON-GENRE-TEST2-FITTED.md](PERSON-GENRE-TEST2-FITTED.md) | First fitted test of R̂ = (M×G)²·(κ + F/15 + C/35 + W/80) with staged constraint release. | Squared core falsified as written (held-out R² = 0.050); β_M ≈ 0.415; pool is its floor (κ ≈ 1.03); features real (w_F ≈ 0.195); covers ≈ 0. |
| [PERSON-GENRE-TEST3-COUPLING.md](PERSON-GENRE-TEST3-COUPLING.md) | Coupling-function search: transformed-additive hinge form vs product forms, links, trees. | Best closed form on the old control (R² 0.930 coupled / 0.332 decoupled) — later shown by Test 5 to lean on residual coupling in the high-G corner. |
| [PERSON-GENRE-TEST4-ELEGANT.md](PERSON-GENRE-TEST4-ELEGANT.md) | The elegant candidate R ≈ m + g + m·g + H (m = √M, g = G³), incl. corrections (2026-12-07). | Shape right, units wrong: pure form R² < 0 on scale alone, but Spearman 0.890 coupled (reconstruction) at zero fitted parameters; one rescale beats the additive benchmark decoupled. |
| [PERSON-GENRE-TEST5-DECOUPLED.md](PERSON-GENRE-TEST5-DECOUPLED.md) | Fully decoupled genre (areas rebuilt inside the predictor half), fresh holdout, φ-transformation and gate families. | The genre cliff was substantially construction (hinge R² 0.332 → 0.074; M×G coefficient +0.580 → +0.020 n.s.); no high-G phase transition; gates sit at the origin. |
| [PERSON-GENRE-TEST6-RANKING.md](PERSON-GENRE-TEST6-RANKING.md) | Per-artist ranking fidelity (NDCG@k, Recall@k, concordance, top-k overlap) as the primary criterion, three questions kept separate: reconstruction / independent prediction / operational utility. | Small interpretable forms beat trees at decoupled per-artist ordering (NDCG@10 0.280–0.286 vs 0.251); rational saturation ψ(M) = M/(M+ε), ε = 0.025, is the best interpretable form. |

## Current verdict

- **People are the dominant independent channel** for resemblance (tree importance M 0.107 vs G 0.048 on the clean footing).
- **Genre is a monotone level effect that modulates the people-slope ≈ 2×**, as a soft step at low-to-moderate G — not a cliff, not a gate at high G.
- **Covers and features carry no positive resemblance weight** once people are accounted for (a cover evidences regard, not resemblance).
- **Ordering over levels**: for neighbourhood discovery — the product's actual job — small interpretable expressions preserve per-artist ordering better than considerably more flexible predictors on independent data, even though every form's absolute level prediction is weak under full decoupling.
- The squared working form and the (√, ³) exponents are not stable laws; the interaction itself, in weakened gated form, has survived every control thrown at it.
