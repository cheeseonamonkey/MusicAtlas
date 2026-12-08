# Musical Arithmetic: Points, Areas, and the People in Between

*An evidence-derived geometry of musical resemblance, and an experiment in operating on it*

**Independent research preprint · December 2026 · working manuscript v0.2**

[MusicAtlas](https://github.com/cheeseonamonkey/MusicAtlas) · [Companion paper: No Path Found Is Not One Thing](CHAINS.md)

## Abstract

What would it mean to make an artist a little more like another artist, but substantially less like a genre? This requires rather more than a means of identifying artists and genres. It requires a space in which they can be compared, an interpretation of what constitutes a movement in that space, and some means of estimating its magnitude. We construct an artist geometry from the weighted relationships of 1,595,768 artists, using rows of the squared adjacency matrix as shared-neighbour profiles. Sparse top-128 truncation retains 7.27 of the reference space's ten nearest neighbours on average (RV = 0.863); the tested spectral representation retains 0.95 (RV = 0.183). We propose a compact family of symbolic expressions for resemblance, centred on the product of transformed personnel and genre affinities: $R\approx(1+\sqrt M)(1+G^3)-1+H$. With zero fitted parameters and $H=0$, this gives Spearman $\rho=0.890$ in the coupled experiment, despite very poor calibration. The original squared interaction and a subsequent apparent high-genre threshold do not survive independent construction of predictors and targets. The more general shape nevertheless retains useful ordering; a rational-saturation descendant achieves held-out candidate NDCG@10 of 0.286 versus 0.251 for trees. We distinguish the symbolic shape from its fitted scale, and both from an established mechanism of resemblance. We then distinguish the geometry from the language used to operate on it: artists are points, genres are overlapping areas, and arbitrary phrases are embedded independently rather than replaced with their nearest recognised genre. Arithmetic consists of signed, composable displacements and other explicitly defined vector operations. The browser prototype provides local 2D/3D projections and a provisional text-to-space bridge. Its semantic validity, human relevance and full-space retrieval fidelity are not established by the geometry experiments.

**Keywords:** artist resemblance; graph embeddings; shared-neighbour profiles; symbolic arithmetic; semantic grounding; musical information retrieval; construction coupling.

## 1. What, exactly, are we adding?

Consider the difference between “The Killers plus The Smiths” and “The Killers, but a little more like The Smiths.” Even if we can identify both artists perfectly, these aren't necessarily the same instruction. The former suggests a combination of two things; the latter specifies an origin, a destination, and a degree of movement toward it.

A third instruction, “The Killers, but a little more gospel,” introduces another problem. Gospel is not an artist. Nor is there an inherent gospel direction in a space of artists. From which artist, exactly, would one go in that direction?

There are four things being represented here:

1. The relationships which actually connect artists.
2. The resemblance inferred from those relationships.
3. The meaning of an arbitrary target phrase.
4. The operation requested by the user.

The first is the subject of the [companion paper](CHAINS.md) [1]. The remaining three constitute the arithmetic problem. A successful shortest path is not evidence that its endpoints sound alike; a successful embedding is not evidence that a sentence was interpreted correctly.

### 1.1 Notation

The following notation distinguishes evidence, geometry and the language compiler. In particular, $W$ has historically meant both the weighted adjacency and the word-evidence factor; the latter is qualified here to avoid having to discern which $W$ we're squaring.

| Symbol | Meaning |
|---|---|
| $\mathcal A$, $n$ | Artist identities; cardinality of the artist corpus |
| $E_c$, $w_c$ | Witnessed relationship pairs of category $c$; its geometric weight |
| $\mathbf W$ | Symmetric category-weighted adjacency, not the traversal policy |
| $p_i$, $x_i$ | Exact shared-neighbour profile; deployed hybrid artist point |
| $S_g$, $\mu_g$ | Defining artist sample and centroid of genre area $g$ |
| $R_{ij}$, $\widehat R_{ij}$ | Measured profile resemblance; prediction of that resemblance |
| $M_{ij}$, $G_{ij}$ | Personnel proxy and area-profile overlap (originally $P$ and $G$) |
| $F_{ij}$, $C_{ij}$, $W^{\rm lex}_{ij}$ | Featured, cover and shared-word evidence strengths |
| $\kappa$, $H$ | Original correction-pool floor; later additive correction |
| $e(s)$, $t(s)$ | Lexical embedding of phrase $s$; its projected musical target |
| $\alpha$, $D_\alpha$ | Signed displacement coefficient; relative movement operator |
| $\Pi_d$ | Local projection into $d$ display dimensions |

## 2. Constructing a space from relationships

The graph tells us that two artists participated in a relationship. It does not tell us that every relationship is equally informative of resemblance. A cover can be evidence of regard (or simply that a recording of a composition exists) without being particularly good evidence of stylistic proximity.

For the snapshot described in [1], let

$$
W_{ij}=\max\big(\{w_c:(i,j)\in E_c\}\cup\{0\}\big),
\qquad W_{ji}=W_{ij},\quad W_{ii}=0.
\tag{1}
$$

The weights used in the geometry are collaboration 1.0, production 0.8, membership 0.6, professional 0.4 and cover 0.25. These are priors. Multiple categories do not accumulate indiscriminately, and the weights do not modify the existence of the relationships in the traversal graph.

The choice to use the *square* of this adjacency, rather than the adjacency itself, is important:

$$
\begin{aligned}
h_i &= (\mathbf W^2)_{i,:},\\
h_{ij} &= \sum_k W_{ik}W_{kj},\\
p_i &= \frac{h_i}{\|h_i\|_2},\\
R_{ij} &= p_i^\mathsf T p_j.
\end{aligned}
\tag{2}
$$

A zero row has no defined normalised profile. It is not an artist known to resemble nobody.

For symmetric $\mathbf W$, the unnormalised Gram matrix of $h$ is $\mathbf W^4$; the Gram matrix of direct-neighbour rows is $\mathbf W^2$. Hence, despite the somewhat ambiguous use of the term “profile” in the earlier experiments,

$$
\operatorname{cos}(W_{i,:},W_{j,:})
\ \ne\
\operatorname{cos}((\mathbf W^2)_{i,:},(\mathbf W^2)_{j,:})
$$

in general. The former measures shared direct neighbours; the latter compares shared-neighbour *profiles*. The difference is measurable.

### 2.1 The price of compression

Define $T_k$ as retention of the $k$ largest entries of a row (including their original coordinate indices). The compressed profile is

$$
\widetilde p_i^{(k)}
=\frac{T_k(h_i)}{\|T_k(h_i)\|_2}.
\tag{3}
$$

This is not a dense $k$-dimensional embedding. An artist's 96 retained coordinates need not be the same 96 coordinates as another artist's. Their identities are the information.

**Table 1. Geometry preservation relative to exact profiles (2,100 degree-stratified artists; nearest-neighbour overlap within the sample).** [2, 3]

| Representation | RV | NN@10 overlap |
|---|---:|---:|
| Sparse top-128 | **0.863** | **7.27** |
| Sparse top-96 | 0.833 | 6.98 |
| Spectral v2 | 0.183 | 0.95 |
| Direct-neighbour rows | 0.547 | 4.87 |

The spectral result was initially interpreted as a problem with the embedding's usefulness for arithmetic. It turned out to be a problem with which geometry we were attempting to preserve. The spectral vectors describe a different relation. Increasing the numerical precision of the wrong representation does not resolve that.

The deployed representation is a top-96 sparse profile, quantised by row, with a small dense block of available metadata/relationship signals:

$$
x_i=\big[\operatorname{dequant}(\widetilde p_i^{(96)});\ \lambda s_i\big].
\tag{4}
$$

The scalar $\lambda$ is recorded in the snapshot's manifest. Table 1 measures the research profile geometry; it is not a measurement of the additional signal block or the production retrieval procedure. We retain the distinction between $R_{ij}$ in Eq. (2) and the cosine of the deployed $x_i,x_j$.

### 2.2 A genre is an area. A direction is relative to a point.

Let $S_g$ be a defining set of exemplar artists for area $g$. For the reference geometry, one convenient description is

$$
\mu_g=\frac{1}{|S_g|}\sum_{i\in S_g}p_i,
\qquad
b_{ig}=\operatorname{cos}(p_i,\mu_g).
\tag{5}
$$

The deployed system substitutes the hybrid points in Eq. (4) and omits anchors without usable vectors. The centroid is a convenient representative of an area, not its boundary or a definition of every member. The vector $b_i$ describes graded affiliation across areas; a softmax over it would necessarily allocate an artist somewhere, even if that artist is not particularly close to *any* area.

We used 119 authored areas and 444 name-resolved exemplars in the exact-space validation [2]. Within-area mean cosine was 0.210; between-area mean cosine was 0.045 (within-area resemblance was 4.7 times higher). Leave-one-out nearest-centroid accuracy was 32.0%, compared with 8.6% in spectral space. There is structure here, but it isn't particularly tidy.

We can also ask how much of an artist's point can be described by a small number of areas:

$$
\max_{\beta\ge 0,\ \|\beta\|_0\le 3}
\operatorname{cos}\left(p_i,\sum_g\beta_g\mu_g\right).
\tag{6}
$$

The measured median was 0.077 versus 0.0044 for a matched random-support control (approximately 17.6 times the control). The spectral comparison was 0.331 versus 0.325: a superficially higher value, and almost no separation from its control. In exact space the median for artists of degree 201+ was 0.627; at degree 1–2, it was 0.0005. Eq. (6) is a test of geometric coverage, not a proof of semantic coverage. The pooled result is degree-stratified rather than population-weighted.

## 3. PERSON × GENRE: the shape of resemblance

People are perhaps not so much members of genres as the constituents of them. A person can carry virtually no genre or descriptive word metadata and nevertheless connect quite a number of the artists that do. To the extent that genre arises from what these people do together, the distinction between the two factors is not especially clean.

The question is whether we can describe the resemblance of two artists with a relatively small expression rather than another model. A useful candidate is

$$
\boxed{R\approx(1+\sqrt M)(1+G^3)-1+H.}
$$

The interesting part is not the particular exponents (which are hypotheses), but what happens when we expand the product. There are two independent contributions and one contribution that exists only when both are present. We arrived at this form by removing a rather restrictive assumption from an earlier, even smaller expression.

The initial hypothesis was

$$
\widehat R\approx(PG)^2(\kappa+a+b+c).
\tag{7}
$$

Here $a,b,c$ initially denoted era, place and texture corrections. The subsequent testable form used relationship evidence instead, with $M$ as the operational proxy for $P$:

$$
\widehat R=(MG)^2
\left(\kappa+\frac F{15}+\frac C{35}+\frac{W^{\rm lex}}{80}\right).
\tag{8}
$$

The divisors were guesses at relative contribution, not fitted weights. The correction pool was supposed to amplify resemblance, not manufacture it.

This has a rather consequential implication:

$$
MG=0\quad\Longrightarrow\quad\widehat R=0.
$$

### 3.1 What the factors actually measure

In the continuous experiments (Tests 2–6), the personnel proxy and genre overlap are defined as

$$
M_{ij}=\operatorname{cos}(W_{i,:},W_{j,:}),\qquad
\widetilde b_i=\operatorname{unit}([b_i]_+),\qquad
G_{ij}=\widetilde b_i^\mathsf T\widetilde b_j.
\tag{8a}
$$

Here $[v]_+$ rectifies negative components. $M$ is a weighted shared-neighbour proxy for personnel, not a count of verified shared human members; it also contains other relationship categories. $G$ is a comparison of measured area-affiliation profiles, not the intersection of two sets of genre tags. Normalisation discards absolute affiliation strength, one reason to be cautious about interpreting $G$ as belonging.

For $c\in\{F,C\}$, let $n_c(i,j)$ denote the classified witness count for the pair and $n_c(i)$ the artist's total under that channel. The reported normalisation is

$$
c_{ij}=\frac{n_c(i,j)}{\sqrt{n_c(i)n_c(j)}},
\qquad
W^{\rm lex}_{ij}=\operatorname{cos}(\ell_i,\ell_j),
\tag{8b}
$$

where $\ell_i$ is the IDF-weighted anchored phrase profile. These are zero-evidence channels when no qualifying evidence exists; absence from an incomplete corpus does not imply artistic dissimilarity. Featured and cover distinctions in this experiment come from the witness-section join rather than from attempting to recover recording roles from the category-only topology. The word feature is sparse in coverage (155,934 artists in the Test 2 feature build).

### 3.2 The hypothesis was too strong

Test 1 used a no-fit, four-cell contrast,

$$
S=\bar R_{11}-\bar R_{10}-\bar R_{01}+\bar R_{00},
\tag{9}
$$

where the cells denote the experiment's people/genre presence conditions. The 90,000-pair study found $S=+0.276$ and $S=+0.362$ in an earlier split-half control. But people-only pairs already exhibited positive resemblance, contrary to Eq. (8). The control separated personnel evidence from $R$ but did not fully separate the construction of genre.

Test 2 freed the exponents,

$$
\widehat R=M^{\beta_M}G^{\beta_G}
(\kappa+w_FF+w_CC+w_WW^{\rm lex}).
\tag{10}
$$

The original form scored held-out $R^2=0.050$ in the coupled evaluation; the fitted people exponent was approximately 0.415, not 2. An additive interaction benchmark beat the freed multiplicative form. We had not found a law of resemblance. We had found a reason to question the square.

### 3.3 The product, without the veto

The squared product has an unfortunate property: either factor can veto the other. Why not retain the product but allow both factors to contribute independently?

Let the transformed evidence be $m=\sqrt M$ and $g=G^3$. The subsequent conjecture (Test 4) was

$$
\begin{aligned}
m&=\sqrt M,\qquad g=G^3,\\
\widehat R&=m+g+mg+H\\
&=(1+m)(1+g)-1+H.
\end{aligned}
\tag{11}
$$

The square root gives personnel an immediate, concave response; the cube initially makes genre rather reluctant to contribute. Their product makes each contribution dependent on the other *without making either necessary*. In the uncorrected core,

$$
\frac{\partial R}{\partial m}=1+g,\qquad
\frac{\partial R}{\partial g}=1+m,\qquad
\frac{\partial^2R}{\partial m\,\partial g}=1.
$$

If $M=0$, the core reduces to $G^3$; if $G=0$, it reduces to $\sqrt M$. This is quite a different proposition from Eq. (8). The additive $H$ now contributes independently; its form and placement are hypotheses too.

**Table 2. The price of giving the expression units (Test 4; the same 13,612 held-out pairs for both variants).** [4]

| Expression | Fitted parameters | Coupled $R^2$ | Coupled $\rho$ | Earlier partial-control $R^2$ | Partial-control $\rho$ |
|---|---:|---:|---:|---:|---:|
| $(1+m)(1+g)-1$ | 0 | −3.229 | **0.890** | −3.313 | 0.646 |
| $a+b[(1+m)(1+g)-1]$ | 2 | 0.681 | **0.890** | 0.232 | 0.646 |
| Additive OLS benchmark | 7 | 0.886 | — | 0.209 | — |

The zero-parameter core can reach 3 whereas $R$ is in $[0,1]$. It was off by quite a bit, but a single positive scale and intercept do not change its ordering. Under the earlier partial control, those two parameters ($a\approx0.033$, $b\approx0.220$) were enough to beat the seven-parameter additive benchmark on $R^2$. We had no particular reason to complicate the expression merely to correct its units. We did have reason to revisit the control.

### 3.4 Some of the geometry was predicting itself

Let $\mathcal E_A\cap\mathcal E_B=\varnothing$ be a split of the unique unordered relationship pairs, retaining all categories of a pair together. The independent target is

$$
R^A_{ij}=\operatorname{cos}\big((\mathbf W_A^2)_{i,:},
                                     (\mathbf W_A^2)_{j,:}\big).
$$

The predictor uses

$$
z^B_{ij}=(M^B_{ij},G^B_{ij},F^B_{ij},C^B_{ij},W^{\rm lex}_{ij}),
\qquad \widehat R^A_{ij}=f(z^B_{ij}).
\tag{12}
$$

Crucially, area centroids and area affiliations are reconstructed from $\mathbf W_B$, not from $\mathbf W_A$ or the union. The lexical feature is separately sourced. This is a test of relation-derived prediction, not independence from all corpus bias or independent listener judgment.

Earlier controls omitted the centroid restriction. The more elaborate interaction (the Test 3 hinge form) reached $R^2=0.332$ under that partially decoupled control. Test 5 rebuilt the areas within B and used a fresh artist-disjoint holdout (14,355 test pairs):

| Model / control | Held-out $R^2$ |
|---|---:|
| Hinge, earlier partial control | 0.332 |
| Hinge, fully decoupled | 0.074 |
| Tree benchmark, fully decoupled | 0.111 |

The additive interaction coefficient decreased from +0.580 to +0.020 (reported interval −0.025 to +0.064). The high-$G$ cliff was substantially a consequence of how we constructed $G$. There remains evidence of a personnel effect and modest genre modulation, but the strong interaction and particular exponents are not established. Pair-bootstrap intervals from earlier tests also understate dependence among pairs sharing artists.

### 3.5 Which part of the expression is actually important?

The conjecture need not commit to a cube. In particular, we can make the contribution from people alone smaller than the contribution from people *with* genre. The next compact family was

$$
\boxed{f_\phi(M,G)=\phi(G)(1+\sqrt M)+\frac{\sqrt M}{3}.}
\tag{12a}
$$

Or, put another way, $f_\phi=g+m(g+1/3)$, where $g=\phi(G)$. The $1/3$ is a relative weighting prior, not an empirical constant. The question then becomes whether we can find a particularly useful transformation of $G$, rather than add another set of interacting features.

Among the proposed transformations was a particularly simple alternative to a high-genre hinge:

$$
\phi(G)=1-\sqrt{1-G}.
\tag{12b}
$$

It has the opposite curvature to $\sqrt M$: its slope increases toward 1, whereas the people term responds rapidly near 0. Both map the unit interval onto itself. This was an appealing pair of shapes, particularly if we expected genre to become disproportionately significant in the presence of very high overlap.

**Table 3. Five genre transformations in the same ratio family, fully decoupled (Test 5).** Each core receives an affine calibration and additive secondary channels. [4]

| $\phi(G)$ | Held-out $R^2$ | Spearman $\rho$ |
|---|---:|---:|
| $G^p$, fitted $p=2.58$ | **0.0457** | 0.493 |
| $G^3$ | 0.0455 | 0.487 |
| $Ge^{k(G-1)}$, fitted $k=2.15$ | 0.0453 | 0.494 |
| $(G+G^{10})/2$ | 0.0440 | 0.501 |
| $1-\sqrt{1-G}$ | 0.0438 | **0.503** |
| Trees | 0.111 | 0.375 |

The entire transformation search spans 0.0019 $R^2$. The complementary square root is last by explained variance and first by ordering. There is little justification here for identifying the fitted power as the correct shape of genre resemblance. The intercept ($a\approx0.082$) does most of the level prediction; the core ($b\approx0.11$) contributes a small but better-ordered modulation.

The assumption that genre must rise very sharply before the people contribution is allowed to matter was also tested explicitly. Both a power gate and a logistic gate preferred their lower boundary (respectively $k=0.05$ and threshold $\tau\approx0$). The fitted people slope rises from 0.159 to 0.344 across low-to-moderate genre bands, not at the previously suspected high-$G$ threshold. The data seem rather more interested in the *presence* of some common evidence than in the particular exponent we assign to it.

### 3.6 Ordering rather than explaining levels

For an arithmetic interface, the task is ultimately to find artists near a point. It matters rather less whether an estimated resemblance is 0.63 when it ought to have been 0.67 than whether the correct artist was even retrieved.

If what matters about $M$ is largely whether it is present, perhaps $\sqrt M$ is itself the wrong transformation. One needn't increase the complexity of the model much to find out:

$$
\boxed{\psi(M)=\frac{M}{M+\varepsilon}}
$$

This is a continuous presence-like response, with $\varepsilon$ directly interpretable as the half-saturation point. We tested both the preceding ratio and this rational-saturation descendant:

$$
\begin{aligned}
\widehat R_{\rm ratio}
 &= a+b\left[\phi(G)(1+\sqrt M)+\frac{\sqrt M}{3}\right]+H,\\
\phi(G)&=G^p\quad\text{or}\quad G^3,\\[3pt]
\widehat R_{\rm sat}
 &=a+bG^q+\left(c+d\frac{G}{G+\delta}\right)\psi(M)+H,\\
\psi(M)&=\frac{M}{M+\varepsilon},
\qquad H=w_FF+w_CC+w_WW^{\rm lex}.
\end{aligned}
\tag{13}
$$

Unlike the original square, the saturation response admits resemblance from people alone. For positive $\varepsilon$, $\psi(0)=0$, $\psi(\varepsilon)=1/2$ and $\psi'(M)=\varepsilon/(M+\varepsilon)^2$. The response can be steep near zero without requiring a discontinuity. In Test 6 the independently fitted $\varepsilon$ was 0.025 (versus 0.396 coupled); this is a fit to a particular operationalisation, not a constant of musical resemblance. The independently fitted modulation is $c=0.141$, $d=0.012$, $\delta=0.0001$ (the lower bound), with $q=5.43$. Most of the personnel term is therefore independent of genre, even though the latter still contributes separately. That is a much narrower claim than the one we began with.

The three compact shapes have a useful continuity: a product with a veto, a product with independent main effects, and a softly saturating contribution. The experiments do not establish a universal functional form; they do give us a reason to prefer investigating these small, inspectable expressions rather than treating each disappointing fit as a request for more parameters.

Test 6 uses a new relationship split, a new artist split, 66,129 training pairs, and 1,050 held-out query artists with 73,137 candidate pairs. [4]

**Table 4. Per-artist ordering versus independent level prediction.** NDCG uses profile cosine as relevance; the independent $R^2$ column is on the enriched training pairs, not the retrieval panel.

| Model | Coupled NDCG@10 | Independent $R^2$ (train) | Independent NDCG@10 |
|---|---:|---:|---:|
| Rational saturation | **0.748** | 0.073 | **0.286** |
| Ratio ($G^3$) | 0.716 | 0.050 | 0.281 |
| Additive OLS | 0.744 | 0.043 | 0.282 |
| Trees | 0.747 | **0.132** | 0.251 |

The independent candidate-pair $R^2$ was negative for every model. The rational model improves independent NDCG@10 by 0.035 over trees; its coupled advantage is negligible. It would also be incorrect to claim it beats trees at every rank metric (trees retain an independent top-10 overlap advantage).

Three questions therefore remain separate: reproducing the full geometry, independently predicting a relation-derived resemblance, and ranking candidates. Neither the first nor the third alone verifies the proposed mechanism. No human listening judgment is used as relevance in Table 2.

## 4. The arithmetic itself

Let $A=x_i$ be an origin and $B$ a target in the same coordinate system. We use $D_\alpha$ to distinguish relative movement from ordinary vector addition:

$$
\boxed{D_\alpha(A,B)=A+\alpha(B-A)=(1-\alpha)A+\alpha B.}
\tag{14}
$$

| Expression | Interpretation |
|---|---|
| $D_0(A,B)=A$ | No movement |
| $D_{1/2}(A,B)=(A+B)/2$ | Halfway toward B |
| $D_1(A,B)=B$ | At the target |
| $D_{-1/2}(A,B)=(3A-B)/2$ | Away from B |
| $D_{3/2}(A,B)=(3B-A)/2$ | Beyond B |

The coefficient is signed and need not be in $[-1,1]$. It specifies relative displacement; the Euclidean distance travelled is $|\alpha|\|B-A\|$. In particular, the same 30% movement between two different pairs of points is not the same distance.

The difference vector $B-A$ depends on *both* operands. A target can be canonical without its direction being canonical.

### 4.1 Composition

For a sentence with $m$ ordered movements,

$$
\begin{aligned}
A_0&=A,\\
A_j&=D_{\alpha_j}(A_{j-1},B_j),\\
A_m&=\left[\prod_{j=1}^m(1-\alpha_j)\right]A
+\sum_{j=1}^m\left[\alpha_j\prod_{k=j+1}^m(1-\alpha_k)\right]B_j.
\end{aligned}
\tag{15}
$$

This is simply expansion of Eq. (14). The order matters. In fact,

$$
D_\beta(D_\alpha(A,B),C)
-D_\alpha(D_\beta(A,C),B)
=\alpha\beta(C-B).
\tag{16}
$$

For example, explicitly moving an artist 25% toward $B$ and then 50% away from $C$ gives $1.125A+0.375B-0.5C$. Moving twice from the *original* point and adding the displacement vectors is another operation altogether. The current compiler does not implement the latter instruction by pretending that it is sequential.

### 4.2 The symbols are overloaded in ordinary language, not in the evaluator

The symbolic surface currently distinguishes the following operations:

| Surface | Vector operation |
|---|---|
| Artist plus/minus artist | $A\pm\alpha B$ (addition/subtraction) |
| Toward/away from artist or phrase | $D_{\pm\alpha}(A,B)$ |
| Artist times scalar | $cA$ |
| Artist divided by nonzero scalar | $A/c$ |
| Artist times artist | $\mathcal N_r(A\odot B)$ |
| Artist divided by artist | $\mathcal N_r(A\oslash \operatorname{clamp}_{\epsilon}(B))$ |

Here $\odot$ and $\oslash$ are elementwise product and division, and $\mathcal N_r(v)=rv/\|v\|$ for nonzero $v$. In the implementation $r$ is the entering norm of the operation group; the zero vector stays zero. The signed denominator clamp has minimum magnitude $10^{-6}$ (zero maps to positive $10^{-6}$).

Product intersects coordinate supports. Division, somewhat less intuitively, magnifies the portion of $A$ not present in $B$ by up to $10^6$ before renormalisation. In a dense space that clamp was mostly dormant; in this sparse space it changes the *character* of the result. This is why the operator is specified rather than described merely as “divide two artists.” Its musical interpretation remains experimental. Multiplication and division by semantic areas are not currently supported. A named measured signal (e.g. popularity, if available) is the explicit exception to relative target movement; it modifies that signal coordinate.

## 5. Embedding what the user meant

“Gospel,” “church music” and “worshipful” are not the same string, and need not have the same musical target. Conversely, making them artificially different by assigning random coordinates would not make the space semantic.

We want a map

$$
s\xrightarrow{e}\mathbb R^d\xrightarrow{f}\mathcal X,
\qquad t(s)=f(e(s)),
\tag{17}
$$

where $\mathcal X$ is the artist arithmetic space. Nearby meanings should ordinarily map nearby; equivalence and distinctions are to be determined from evidence, not from presence in a suggestion menu. The target of a phrase is not the label of the closest area.

### 5.1 Evidence for such a mapping

The word harvest contains 10,258,016 phrase-to-anchor records spanning 665,311 distinct phrases. Each record retains source, licence and distribution fence (891,740 ship; 9,116,417 research; 249,859 reference). Track-derived words are provisionally weighted by

$$
w_{\rm track}=w_{\rm attribution}\cdot w_{\rm popularity}\cdot 0.85.
\tag{18}
$$

These are explicit reweightable priors, not properties of musical truth. An artist's recording need not have generated a traversal edge to supply words about that artist. [5]

A leave-one-out area-centroid retrieval experiment (436 queries, approximate exact-profile norm estimates) ranked held-out exemplars among all 1,595,768 artists: median rank 1,976, Recall@50 12.4%, versus spectral median rank 356,656 and Recall@50 1.1%. The folk-word anchor-average baseline reached Recall@50 18.6% in a different candidate universe. These experiments suggest a means of anchoring words; none evaluates arbitrary text-to-artist prediction.

### 5.2 A provisional bridge

The current browser implementation uses MinishLab Potion-base-2M, with a 29,528-row, 64-dimensional token table quantised to signed 8-bit values and per-row scales. The entire phrase is tokenised and the non-unknown token embeddings pooled and normalised:

$$
e(s)=\operatorname{unit}\left(\sum_{j\in T(s)}u_j\right).
$$

For area $g$, let $L_g$ contain its name, aliases and descriptors. The current projection is

$$
\begin{aligned}
z_g(s)&=\max_{\ell\in L_g}e(s)^\mathsf T e(\ell),\\
J(s)&=\operatorname{Top5}_g z_g(s),\\
\omega_g(s)&=\frac{\exp(8z_g(s))}
{\sum_{h\in J(s)}\exp(8z_h(s))},\\
t(s)&=\frac{\sum_{g\in J_{\rm valid}(s)}\omega_g(s)\mu_g}
{\sum_{g\in J_{\rm valid}(s)}\omega_g(s)}.
\end{aligned}
\tag{19}
$$

A coverage mass below 0.5 causes abstention. The five-area cap, temperature 8 and coverage threshold are implementation choices. These weights are not probabilities that the phrase belongs to the genres, and coverage is not semantic confidence. Distinct text vectors can still project to the same musical point; bag-of-token pooling also cannot adequately distinguish all changes in order, scope or negation. The purpose of Eq. (19) is to supply a small working bridge, not to declare the final geometry complete.

A jointly trained, evidence-anchored mapping over artists, people, words and areas remains an open research task. In particular, adding more synonyms to a fixed catalogue is not equivalent to learning that mapping.

## 6. Point and dose

The language compiler owns the structure of the instruction, not the artist geometry. A useful formal contract is

$$
\mathcal C(s)=
\big(o,\ [(r_j,\tau_j,\widehat\alpha_j,\eta_j)]_{j=1}^m\big),
\tag{20}
$$

where $o$ identifies the origin span, $r_j$ the relation, $\tau_j$ the target span, $\widehat\alpha_j$ an estimated dose and $\eta_j$ its provenance or abstention state. Grounding subsequently resolves the spans to points. Plain descriptive clauses are embedded as phrases rather than resolved as artist names; explicit likeness and symbolic artist operands permit artist resolution. Hinges such as “but,” “if” and “except” help establish roles, but need not introduce a vector operation themselves.

The proposed Lucero compiler separates span tagging, relation prediction, signed magnitude and abstention. Its synthetic corpus v1 contains 150,000 train, 15,000 development and 15,000 test records, plus 846 grounding records; there are explicit artist, concept-family and template holdouts. [6] The browser currently uses a grammar-guided parser, not the experimental trained compiler. Generating plausible synthetic paraphrases does not establish that the resulting numeric labels are human-interpretable quantities.

The compact compiler experiments illustrate this separation rather well. A 112,236-parameter candidate achieved exact span accuracy of 0.99125 on synthetic development data and 0.77875 on an origin-middle diagnostic; end-to-end graph accuracy at 0.1 dose tolerance was only 0.5025 and 0.12625, respectively. For completely extracted graphs, using explicit slot-local numeric evidence reduced exact-dose MAE from 0.15861/0.52125 to 0.0000125/0.00611 on these two sets. The deterministic evidence did better than the tested learned gate. These are inspected synthetic sets and conditional error measurements, not natural-query or human-dose validation. A separate fixture replay compiled 5,046 supported sequential graphs exactly and abstained on 954 unsupported common-origin sums. [6]

### 6.1 Thirty percent of what?

If a user writes “30% toward gospel,” the coefficient is exactly $0.30$. The destination is still $t(\text{gospel})$, an estimated point. If the user instead writes “a bit more gospel,” neither the coefficient nor the destination was supplied exactly.

The current contextual-dose heuristic balances relative and absolute movement. For nonzero operand vectors,

$$
d(A,B)=\frac{\|B-A\|}{\sqrt{\|A\|^2+\|B\|^2}},
\qquad
\widehat\alpha
=\operatorname{sgn}(r)\operatorname{clip}_{[l,h]}
\left(\frac{\alpha_0}{\sqrt{\max(d,10^{-6})}}\right).
\tag{21}
$$

Here $\operatorname{sgn}(r)$ is the direction sign, $\alpha_0$ the lexical prior, and $[l,h]$ its admissible heuristic band. The adjustment is applied only to eligible lexical/default doses with valid bands and prior magnitude between zero and one. Exact numeric and reference doses bypass it. For equal-norm orthogonal points $d=1$; closer points allow more relative movement within the band. The actual displacement still tends to zero as $B$ approaches $A$.

The coefficients and intervals are priors, not measurements of what a particular speaker means by “slightly.” The eventual learned magnitude could depend on the origin, target, predicate and context. That is a model to test, not an excuse to adapt explicitly supplied numbers.

The interface consequently preserves the phrase. A clean-looking “+30% gospel” can misrepresent both layers of the estimation.

## 7. Retrieval and the picture of the space

For a nonzero computed point $Q=A_m$, the ranking criterion is

$$
\operatorname{score}(i\mid Q)=\frac{Q^\mathsf T x_i}{\|Q\|\|x_i\|}.
\tag{22}
$$

The ranking operates on a bounded candidate set in the profile-only runtime (profile supports and direct neighbours); when precomputed neighbour sections exist, the evaluator can also use operand neighbourhoods. Its results are not guaranteed global nearest neighbours. Raw unnormalised dot-product candidate selection missed the held-out exemplar in 81.7% of the earlier top-200 retrieval queries, another reason to distinguish retrieval from scoring. [2]

The same graph viewer can display a relationship layout or a projection of the arithmetic space. This does not make those spaces equivalent. The latter starts with the actual set of displayed vectors $Y$, including the origin, target points, result and retrieved artists. For $m$ displayed points,

$$
J=I-\frac1m\mathbf1\mathbf1^\mathsf T,\quad
K=JYY^\mathsf TJ,\quad
K U_d\approx U_d\Lambda_d,\quad
\Pi_d(Y)=U_d\Lambda_d^{1/2}.
\tag{23}
$$

The browser approximates the first three components of this centered Gram matrix. The 2D view is the first two coordinates of the same 3D projection; actual witnessed relationships remain edges, and the computed displacement is separately marked. No force-directed placement is used to imply distances in this view.

This is local PCA, not a globally consistent map. Changing the displayed points changes the projection. Proximity on the screen is not the scoring function in Eq. (22).

### 7.1 A fitted lexical projection

The provisional bridge in §5 is not itself a learned map into the music
coordinates. A subsequent [coordinate-fitting experiment](../grounding/GEOMETRY-FIT.md)
used 430 published hybrid artist points and 670 authored phrases. It fit
a ridge coordinate regression and a retrieval-supervised projection into
the span of the actual artist vectors, rather than classifying genre
names. Across three artist- and stem-family-disjoint splits, mean
artist-retrieval MRR was 0.155 for the existing bridge, 0.132 for ridge,
and 0.133 for the contrastive model. The fitted models therefore do not
replace the current runtime. In a separate all-sample diagnostic, the
musical cosine of gospel and church music decreased from 0.964 to 0.817
under ridge, while happy and joyful increased from 0.543 to 0.789.
These are geometric distinctions, not independent evidence of semantic
correctness. The full word harvest was unavailable to this experiment;
the limited supervision is inherited from the authored exemplar groups.

## 8. What has been established (and what hasn't)

| Claim | Status |
|---|---|
| Sparse shared-neighbour profiles preserve the chosen reference better than tested spectral alternatives | Measured on stratified research samples |
| Areas have greater within-area than between-area resemblance | Measured; coverage is evidence-dependent |
| The squared personnel–genre law, high-$G$ cliff, and stable proposed exponents | Not supported after the stated controls |
| Small saturation expressions improve some independent candidate ranking metrics | Measured on the Test 6 panel; not calibrated or human-validated |
| Open-vocabulary targets can be encoded and evaluated by the browser | Implemented; limited fixture/smoke verification |
| Arbitrary phrase placement, human dose interpretation, globally faithful retrieval | Unestablished |
| Joint person/artist/word/genre geometry | Proposed |

What we have is a representation with a specified meaning, experiments that expose several tempting but incorrect shortcuts, and an instrument through which we can operate on the representation. What we do not yet have is evidence that all of the resulting arithmetic is musically meaningful.

The next evaluation needs phrase- and artist-disjoint grounding, hard semantic contrasts (including negation and scope), human comparisons of magnitude, candidate recall against global cosine retrieval, and actual listener judgments of the returned artists. Distinct vectors are a necessary capability; they are not the validation.

## References and experimental record

1. [No Path Found Is Not One Thing](CHAINS.md). Companion graph paper; snapshot 834dc70ca1852cf5fd6b.
2. [Geometry Validation](../geometry/GEOMETRY-VALIDATION.md). Exact profile, spectral controls, area reconstruction and exemplar retrieval.
3. [Sparse Migration Design](../geometry/SPARSE-MIGRATION-DESIGN.md). Top-96 comparisons, encoding and algebra decisions; see also the [dense-profile checks](../geometry/DENSE-FIX-CHECK.md).
4. [Personnel–Genre research record, Tests 1–6](../person-genre/README.md), especially [Test 4](../person-genre/PERSON-GENRE-TEST4-ELEGANT.md), [Test 5](../person-genre/PERSON-GENRE-TEST5-DECOUPLED.md) and [Test 6](../person-genre/PERSON-GENRE-TEST6-RANKING.md). Full parameterisations, seeds, sampling and uncertainty are reported there.
5. [Word harvest and provenance](../grounding/WORDS.md); [lexicon design](../lexicon/LEXICON-DESIGN.md).
6. [Lucero training and compiler research](../lucero/LUCERO-SFT-GUIDE.md); [structural holdouts](../lucero/SPLITS.md).
7. MinishLab, [Potion-base-2M model card](https://huggingface.co/minishlab/potion-base-2M) (MIT).
8. MusicAtlas implementation: [geometry builder](../../scripts/embeddings.py), [arithmetic evaluator](../../web/graph.js), [parser](../../web/arithmetic.js), [text bridge](../../scripts/grounding-entry.js), [evaluator fixtures](../../scripts/arithmetic-test.js).

Original research scripts and some large intermediate artifacts still require archival recovery. The results above are consolidated from the linked experiment records, not newly rerun for this revision. No assertion of peer review or independent end-to-end replication is made.
