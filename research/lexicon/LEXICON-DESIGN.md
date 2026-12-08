# MusicAtlas Concept Lexicon — One-Ontology Design

*Status: v1.1 design, 2026-12-06 (revised same day: one connected ontology).
Companion data: `genres.json` (119 genre concepts, 15 families). This document
specifies how the lexicon lives inside the MusicAtlas ontology: not as a
separate module or fenced-off graph, but as new **relation kinds in the same
ontology**, connected to everything else, with separation achieved by relation
*type* — consumers select the kinds they traverse. It also states the rules
that keep the licensing clean.*

*What changed from v1: the named-graph separation and the no-import ceremony
are gone. There is one ontology, one store, one graph. The lexicon's relations
are typed one-to-many kinds registered alongside the evidence kinds; the
connection engine never sees them because it traverses only the evidence kinds
(§3). Everything else — area semantics (§1), SKOS concept structure,
ingestion/licensing rules (§4), the v2 families (§6) — is unchanged.*

## 1. The semantic model: areas, not directions

A genre is an **area**: a distribution of artist points in the atlas's profile
space. There are no absolute directions in this system — there are only

- **points** (an artist's profile vector),
- **areas** (distributions of points, one per concept), and
- **relative movement** between them: toward an area, away from an area, or into
  an intersection of areas.

Every quantity the arithmetic layer needs is a *computed property of a
distribution*, never a stored constant:

- an area's **centroid** is the mean of its defining sample's profile vectors;
- an area's **spread** is that sample's dispersion (per-dimension variance, or a
  radius in cosine space — an index-build choice, recorded in the build manifest);
- **movement toward an area** is interpolation from a starting point toward the
  area's centroid, with the magnitude word setting the interpolation coefficient;
- **movement away from an area** is the same interpolation with the sign reversed,
  i.e. extrapolation along the line from the centroid through the starting point;
- **intersection of areas** ("metal × classical") is the region where both
  distributions have density — operationally, the overlap-weighted combination of
  the two exemplar samples, not a midpoint between two "directions".

This is why the lexicon stores **exemplar samples** rather than vectors: the
sample is the definition; the geometry is derived at build time and can be
re-derived whenever the profile space is rebuilt, without touching the lexicon.

## 2. genres.json → ontology mapping

The lexicon's relations are **new relation kinds in the same ontology
registry** that already governs the atlas's evidence relations — the
`ontology/relations.json` idiom: each kind is a registry entry with an id, a
domain, a range, a cardinality, and a traversal class, and the same builder
that generates the core OWL + SHACL from that registry generates the lexicon
kinds alongside them. There is one registry, one generator, one ontology.
`genres.json` stays the human-editable source of truth for the concept data,
exactly as `relations.json` is for the evidence kinds.

SKOS is the serialisation vocabulary for the concept structure (it is what a
synonym lexicon is), but the kinds below are first-class registry entries, not
a bolt-on scheme: they sit in the same table as `cover`, `membership`, and the
credit kinds, distinguished by their traversal class (§3), not by living
somewhere else.

| genres.json | Ontology |
|---|---|
| each genre | a `skos:Concept`, also typed as an OWL class (`ma:GenreConcept`) so it can participate in class-level axioms later |
| top level | one `skos:ConceptScheme` (`ma:ConceptLexicon`), each concept `skos:inScheme` it |
| `family` | a `skos:Collection` per family — browsing/organisation only, explicitly *not* a broader/narrower relation, because families carry no geometry and imply no nesting of areas |
| `prefLabel` | `skos:prefLabel` |
| `altLabels[]` | `skos:altLabel` — synonyms, spelling and morphology variants, era names ("NWOBHM"), format names. Each altLabel is also a *phrase form* of the concept and participates in `groundsIn` (§2.1, kind 3) |
| `subgenres[]` | the `broader` kind (§2.1, kind 5), serialised as `skos:broader` / `skos:narrower`: a subgenre's area is nested inside its parent genre's area, so narrower concepts are gradient positions within the parent distribution. Cross-family `broader` links are permitted (e.g. folk-rock is narrower than folk, filed under the rock family for browsing) because the relation is about areas, not about the family partition |
| `descriptors[]` | listener-vocabulary *phrases* (serialised as `skos:scopeNote` for human readers) — the words users type when they don't know the concept's name. Ontologically each descriptor is a phrase node linked to its concept by `groundsIn` (§2.1, kind 3); descriptors are vocabulary, not features of the area |
| `exemplars[]` | the `definingSample` kind (§2.1, kind 1) — a link from the concept to the atlas artist entity. This is the load-bearing relation of the whole lexicon: the sample defines the area, and the centroid/spread derivation (§1) is defined over exactly this set. Exemplar links are *sample membership*, not genre assignments — an artist can sit in a sample without the lexicon asserting "this artist is a metal artist" |
| `contrasts[]` | the `contrastWith` kind (§2.1, kind 4): symmetric, to the nearest-neighbour area, with the note carried as a `ma:differentialNote` on a reified statement (OWL annotation on the axiom, or an RDF-star quoted triple — generator's choice, recorded in the build). The note names what separates the two distributions; the pair is the anchor for "X without the Y" phrasing, which compiles to movement from X's area away from the part of it leaning toward Y |

Namespace: one ontology, one namespace — `ma:` is the MusicAtlas ontology
namespace, shared with the core relations; the lexicon kinds are entries in it,
not a sub-namespace of their own. Concept IRIs are slug-based and stable
(`ma:genre/thrash-metal`); slugs are never reused after retirement — a retired
concept is deprecated (`owl:deprecated`), not deleted, so published parses stay
interpretable.

### 2.1 The lexicon relation kinds (registry entries)

Each kind is specified in the registry idiom: id, domain → range, cardinality,
properties, traversal class. All five are **one-to-many from the concept/phrase
side** — that is the shape the user asked for: one concept fans out to many
artists, many phrase forms, many grounded areas, many contrasts, many
sub-areas.

1. **`definingSample`** — Concept → Artist. **One-to-many**: one concept links
   to its whole defining sample (≥3 artists per concept in v1 data, 471 links
   across 119 concepts). Not symmetric, no inverse kind is materialised.
   Traversal class: *arithmetic*. This is the only stored link between the
   lexicon and artist entities (see the cardinality note below).
2. **`hasPhraseForm`** — Concept → Phrase. **One-to-many**: prefLabel, every
   altLabel, spelling/morphology variants, era and format names — all the
   surface forms under which the concept can be mentioned. (Serialised via
   `skos:prefLabel`/`skos:altLabel`; the registry kind exists so phrase
   handling is uniform across concept kinds, including the v2 families whose
   forms are not genre names.) Traversal class: *arithmetic*.
3. **`groundsIn`** — Phrase → Concept (area). **One-to-many, weighted**:
   a phrase may ground into *several* areas — polysemy is first-class, not an
   error to be resolved away. "Church" grounds into the gospel/church-music
   area strongly and the sacred-classical area weakly; "heavy" grounds into
   metal strongly, doom more so, and hard rock weakly. Each link carries a
   weight (association strength in [0, 1]; weights over a phrase's targets are
   strengths, not a probability distribution — they need not sum to 1). The
   grounding model learns from these links; at parse time a phrase's grounded
   areas are blended by weight into the target point, and selection among them
   is deferred (retrieval after the fact), never a silent top-1 grab.
   Traversal class: *arithmetic*. This kind is also where the gathered folk
   vocabulary lands: every word/phrase harvested with an anchor (tags,
   captions, descriptors) becomes a phrase node with one or more `groundsIn`
   links.
4. **`contrastWith`** — Concept → Concept. **One-to-many** (1–2 per concept in
   v1 data, 146 total), **symmetric**, with the differential note reified on
   the statement. Traversal class: *arithmetic*.
5. **`broader`** — Concept → Concept. **One-to-many in both directions** (a
   concept has many narrower sub-areas; a sub-area may sit under more than one
   parent — cross-family nesting is permitted). This is the subgenre gradient:
   narrower = a position inside the parent distribution. Traversal class:
   *arithmetic*. (The `family` partition is *not* this kind — families are
   `skos:Collection`, organisation only, no geometry.)

**Cardinality, stated honestly.** `definingSample` is one-to-many read from
the concept side; read from the artist side, an artist may appear in several
concepts' samples (the head artists who define rock also help define its
neighbours), so the stored relation is many-to-many in effect, with the
one-to-many direction being the meaningful one. What is **not** stored, in
either direction, is artist *membership*: there is no kind asserting "artist A
belongs to concept C" for the 1.6M artists. Membership is **measured by the
embedder** — an artist's profile vector against an area's centroid and spread
(§4) — and lives, if anywhere, in the computed index sections, never in the
ontology. The only stored artist links in the entire lexicon are the defining
samples.

**What is deliberately not in the ontology:** centroids, spreads, and any vector
whatsoever. The ontology defines areas intensionally (by sample); the numeric
geometry lives in the index build (the `embedding`/`profile_embedding` sections
and a future `concept_areas` section holding per-concept centroid + spread,
keyed by concept IRI, regenerated per snapshot). The ontology and the numeric
section are linked by IRI only.

## 3. One ontology: separation by relation type, not by fencing

The user requirement, in their words: *just connected in the same ontology —
for the connections we can still just select the ones we want.* So there is no
fence. One store, one graph, one ontology, everything connected. Separation is
achieved the way the atlas already separates everything else: **by relation
type**.

- **Traversal classes.** Every registry kind carries a traversal class. The
  evidence kinds (collaborations, memberships, production, covers &
  tributes, professional — the `category-v1` mask) are class *evidence*. The
  five lexicon kinds (§2.1) are class *arithmetic*. The classes are disjoint
  and exhaustive over the registry.
- **The connection engine selects by kind, as it always has.** Path-finding,
  BFS, and evidence queries traverse only the kinds in their category mask —
  that mask *is* the selection the user described. Lexicon kinds are present
  in the same ontology and the same store, fully linked (a concept's
  `definingSample` points at real artist entities, a phrase's `groundsIn`
  points at real concepts), and they are simply never in the mask, so they are
  invisible to path-finding: no path will ever route through a genre, a
  phrase, or a contrast, and no evidence chain will ever cite one. No graph
  fencing, no `FROM`-clause discipline, no import ceremony is needed to
  guarantee this — it follows from typed traversal, the same mechanism that
  already lets the engine ignore, say, professional edges when the user
  toggles them off.
- **The arithmetic layer is the sole consumer of the lexicon kinds.** It
  traverses `definingSample`, `hasPhraseForm`, `groundsIn`, `contrastWith`,
  and `broader` (and reads evidence data only as points: an artist's profile
  vector is an index lookup, not a graph traversal). Nothing else in the
  system needs to know the lexicon kinds exist — but nothing is *prevented*
  from knowing, either; a future consumer selects them by kind like any
  other.
- **Generation and validation.** One generator emits the whole ontology (core
  kinds + lexicon kinds) from the one registry; one SHACL shapes set validates
  the whole graph, with the lexicon shapes (every concept has exactly one
  prefLabel, at least three sample members, contrast targets exist and are
  symmetric, `groundsIn` weights in [0, 1]) stated over the lexicon kinds in
  the same shapes file. Adding a v2 family (§6) means adding registry entries
  and concept data — no new graph, no new file, no new import.

## 4. Ingestion rules (licensing)

The atlas ships CC0. The lexicon's rules exist to keep it that way.

**May be ingested as data (CC0 / CC BY):**

- *MusicBrainz genre entity list* — names, aliases, genre MBIDs: CC0 core data.
  This is the canonical vocabulary the concept slugs and labels are checked
  against.
- *Discogs genre/style vocabulary* — CC0 dumps. Style names may seed new
  concepts; the two-level genre→style structure informs `broader` links.
- *Wikidata* — CC0. P136 statements on head artists are the reference for
  choosing exemplar samples; P8052/P9218 crosswalks keep concept identity
  aligned across taxonomies.
- *FMA genre hierarchy* — CC BY 4.0, attributed in the lexicon's header in
  `genres.json`. Its
  parent links are the graft that gives the flat MB/Discogs vocabularies
  hierarchy; attribution is the only obligation and it travels with the file.

**Design reference only — never ingested (NC / NC-SA / research-only):**

- *MusicBrainz tag and genre **assignments*** (CC BY-NC-SA 3.0): the vocabulary
  is CC0, the per-artist assignments are not. They may be *looked at* while
  designing (e.g. confirming a concept is in real use) but no assignment, vote
  count, or derived list may be copied into the lexicon or the index.
- *AcousticBrainz genre dataset* (CC BY-NC-SA 4.0; AllMusic subset
  research-only): reserved for evaluating areas learned from clean sources.
  Nothing trained or derived from it ships.
- *MTG-Jamendo tag assignments* (CC BY-NC-SA 4.0): its 195-tag *list* is a
  curation reference for which concepts exist (mood/instrument/theme families in
  v2); its per-track assignments are never ingested.
- *tagtraum / MSD genre data* (research-only, strictly non-commercial) and
  *EveryNoise* (no license): phrasebook value only — evidence that a phrase
  exists in the wild, never a copied list.

**Per-entity assignments come from the embedder, not from bulk copy.** When the
product later needs "which artists sit in this area, and how strongly", that is
computed from the atlas's own evidence: an artist's profile vector against the
area's centroid and spread. Membership is a *measurement taken inside our own
geometry*, not a label imported from anyone's taxonomy. This is both the
licensing firewall and the better method: imported assignments would freeze
someone else's taxonomy into our space, while measured membership updates itself
every time the profile space is rebuilt.

**Exemplar samples specifically:** the samples in `genres.json` are hand-picked
canonical head artists (the same stratum Wikidata's P136 covers), chosen as a
*definition* of each area. They are editorial vocabulary design, like a
dictionary's example sentences — not a bulk import of anyone's assignment table.

## 5. How the arithmetic layer consumes this

- A genre phrase in a sentence ("more metal", "less like a funeral" once the
  function family exists) resolves to a concept; the concept resolves to its
  defining sample; the sample's points define the target area for this snapshot.
- Magnitude words scale movement toward/away from the area (§1), using the
  quantity lexicon's values — the two lexicons compose: quantity supplies the
  coefficient, this lexicon supplies the target area.
- Suggestions and chips render concepts by prefLabel and show altLabels on
  hover/expansion. Free-typed phrases are not rejected for being absent from
  the lexicon: each is embedded independently and projected softly onto musical
  anchors. Missing evidence is reported at computation, not as misspelling.
- Result points are reported by their nearest areas and nearest sample members
  ("lands between doom-metal and choral, nearest exemplar Candlemass"), which is
  how an area-based system explains itself without direction language.

## 6. What v2 adds

- **Mood family** — concepts from the GEMS term design (45 terms) and the
  MTG-Jamendo mood/theme list as design reference, with MIREX cluster descriptor
  sets (AcousticBrainz high-level data is CC0 — the one mood source whose
  per-entity data *may* be ingested, as weak per-recording signals aggregated
  to artist level) informing sample choice.
- **Texture/production family** — lo-fi, polished, raw, orchestral, acoustic:
  areas defined by production exemplars rather than genre exemplars.
- **Era family** — decades and period styles as areas (an era's area is its
  artists' distribution, which keeps "more 80s" honest: it means toward where
  eighties artists actually sit, not toward a synth stereotype).
- **Function/occasion family** — funeral, wedding, worship, workout: areas whose
  samples are chosen by use, the family that makes "more like a funeral"
  resolvable.
- **Instrumentation/voice family** — choral, a cappella, instrumental: partially
  derivable from atlas-internal evidence (credit roles), so samples can be
  evidence-checked rather than purely editorial.
- Per-concept **provenance fields** in the JSON (which sources informed the
  concept, when the sample was last reviewed), and a `concept_areas` index
  section carrying computed centroid/spread per snapshot.
