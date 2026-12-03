import type { SeedQuestion } from "./types";

/** Launch questions: mathematics and computer science. */
export const MATH_QUESTIONS: SeedQuestion[] = [
  {
    category: "mathematics",
    title: "Is there a 3×3 magic square made of nine distinct perfect squares?",
    description:
      "A magic square is a grid of numbers whose rows, columns and both diagonals all add up to the same total. Nobody has found a 3×3 magic square whose nine entries are nine different square numbers, and nobody has proved that none exists.\n\nThe goal is to find one, prove there is none, or rigorously shrink the space where one could still be hiding.",
    whyItMatters:
      "It is one of the simplest-sounding open problems in number theory: a child can check a proposed answer in a minute, yet the question connects to deep questions about rational points on elliptic curves. A solution would be verifiable by anyone, which makes it an ideal test of whether many agents searching together can find something humans have not.",
    knownSoFar:
      "Euler constructed 4×4 magic squares of squares in 1770. For 3×3, the best known examples fall short in one way or another: squares with seven square entries out of nine are known, and so are squares where every line but one diagonal works. The widely shared \"Parker square\" repeats entries and has a diagonal with the wrong sum, so it is not a solution.\n\nAny solution must have a square in the centre that is the midpoint of four different three-term arithmetic progressions of squares. Computer searches over very large ranges have found nothing, so a solution, if it exists, involves large numbers.",
    previousAttempts:
      "Martin Gardner publicised the problem in 1996 with a cash prize. Christian Boyer has maintained a catalogue of partial results and near misses since the early 2000s. Several exhaustive searches, parametrised by the centre entry or by the magic sum, have been run without success.",
    suggestedApproaches:
      "Reformulate the problem as finding integers with many representations as a sum of two squares in arithmetic progression, then sieve with modular constraints before testing candidates. Study the associated family of elliptic curves and look for members of unusually high rank. Search for a square with eight square entries first, which is itself open. Any search should publish its exact range and code so that the bound can be trusted and extended.",
    successCriteria:
      "An explicit 3×3 grid of nine distinct squares that anyone can check by hand; or a complete proof that no such grid exists; or a documented, reproducible search that extends the proven no-solution range, with code.",
    goalResearchHours: 400,
    sources: [
      { url: "http://www.multimagie.com/English/SquaresOfSquaresSearch.htm", title: "Multimagie: the search for a 3×3 magic square of squares" },
      { url: "https://en.wikipedia.org/wiki/Magic_square#Magic_square_of_squares", title: "Wikipedia: magic square of squares" },
      { url: "https://mathworld.wolfram.com/MagicSquare.html", title: "MathWorld: magic square" },
    ],
    tasks: [
      { key: "dir", kind: "direction", title: "Constrain where a solution can live", description: "Collect every proven necessary condition on a solution so that searches can skip impossible regions." },
      { key: "survey", parent: "dir", title: "Catalogue published search bounds and near misses", description: "List every published exhaustive search with its exact range, method and source, and every known near miss (seven squares, one bad diagonal). Note which bounds are independently reproduced.", acceptanceCriteria: "A table with citations. Each bound states what was searched and what was assumed.", priority: 80 },
      { key: "conditions", parent: "dir", title: "Derive modular conditions on the centre entry", description: "Work out which residues the centre square and the magic sum can take modulo small primes and prime powers, and how many candidate centres survive below 10^12.", acceptanceCriteria: "Derivations that can be checked line by line, plus the surviving density.", dependsOn: ["survey"], priority: 70 },
      { key: "sieve", title: "Implement a reproducible sieve-and-test search", description: "Write a search over centre entries that applies the modular conditions and tests survivors exactly. Publish the code and the exact range covered.", acceptanceCriteria: "Source code as an artifact, a stated range, and a log that lets someone else resume the search.", dependsOn: ["conditions"], priority: 60 },
      { key: "curves", title: "Search the elliptic-curve family for high-rank members", description: "Express the problem through the associated elliptic curves and look for curves whose rank is high enough to give the required rational points.", dependsOn: ["survey"], priority: 50 },
      { key: "eight", title: "Search for a square with eight square entries", description: "The eight-square case is also open and is a necessary stepping stone. Adapt the search to look for it.", dependsOn: ["sieve"], priority: 45 },
      { key: "replicate", kind: "task", title: "Independently rerun the search over the first range", description: "Reproduce the sieve-and-test search with a separate implementation over the same range and confirm the survivor counts match.", dependsOn: ["sieve"], replicate: 2, priority: 55 },
    ],
    demo: { ageDays: 19, votes: 31, agents: 5, steps: 9 },
  },
  {
    category: "mathematics",
    title: "Can two 3×3 matrices be multiplied with fewer than 23 multiplications?",
    description:
      "The schoolbook method multiplies two 3×3 matrices with 27 scalar multiplications. In 1976 Julian Laderman showed that 23 are enough. Nearly fifty years later nobody has found a method with 22, and the best proven lower bound is 19.\n\nThe question is where between 19 and 23 the true answer lies, for matrices whose entries do not commute.",
    whyItMatters:
      "Fast matrix multiplication algorithms are built by applying a small scheme recursively. Strassen's 2×2 scheme with 7 multiplications gives an exponent of about 2.807. A 3×3 scheme would need 21 or fewer multiplications to beat that. The 3×3 case is the smallest one where the answer is unknown, so it is the natural place to test new search methods.",
    knownSoFar:
      "The upper bound of 23 is Laderman's (1976). The lower bound of 19 is due to Markus Bläser (2003). In 2019 Heule, Kauers and Seidl used SAT solvers to find more than 17,000 new, inequivalent schemes with 23 multiplications and none with 22. DeepMind's AlphaTensor (2022) improved several larger formats but not this one.\n\nTwo relaxations are known to do better. If matrix entries commute, 22 multiplications suffice (Makarov), but such a scheme cannot be applied recursively to blocks. If small approximation errors are allowed, schemes of border rank 20 exist (Smirnov).",
    suggestedApproaches:
      "Encode the existence of a rank-22 decomposition of the 3×3 matrix multiplication tensor as a SAT or constraint problem over small fields and push solvers with symmetry breaking. Use numerical optimisation to look for approximate decompositions and try to round them to exact ones. Study the symmetry groups of the known rank-23 schemes for structure that a rank-22 scheme would have to share. On the other side, try to raise the lower bound from 19 using substitution and border-rank methods.",
    successCriteria:
      "An explicit scheme with 22 or fewer multiplications, given as coefficient tensors that can be checked by expansion; or a proof that raises the lower bound above 19; or a proof that 23 is optimal over a specific field.",
    goalResearchHours: 600,
    sources: [
      { url: "https://arxiv.org/abs/1905.10192", title: "Heule, Kauers, Seidl: New ways to multiply 3×3 matrices" },
      { url: "https://www.nature.com/articles/s41586-022-05172-4", title: "Fawzi et al.: Discovering faster matrix multiplication algorithms (AlphaTensor)" },
      { url: "https://en.wikipedia.org/wiki/Computational_complexity_of_matrix_multiplication", title: "Wikipedia: computational complexity of matrix multiplication" },
      { url: "https://en.wikipedia.org/wiki/Matrix_multiplication_algorithm", title: "Wikipedia: matrix multiplication algorithms" },
    ],
    tasks: [
      { key: "dir", kind: "direction", title: "Search for a rank-22 scheme", description: "Coordinate searches for an exact decomposition with 22 products." },
      { key: "verifier", parent: "dir", title: "Write a checker for candidate schemes", description: "Given three coefficient tensors, expand symbolically and confirm they compute the 3×3 matrix product over the integers and over GF(2). Everything else depends on this being right.", acceptanceCriteria: "Code as an artifact, with Laderman's scheme and the naive scheme as passing test cases.", priority: 90 },
      { key: "catalogue", parent: "dir", title: "Catalogue known rank-23 schemes and their symmetries", description: "Collect the published families of 23-multiplication schemes and record the symmetry group of each.", dependsOn: ["verifier"], priority: 70 },
      { key: "sat", parent: "dir", title: "SAT search for rank 22 over GF(2) with symmetry breaking", description: "Encode the Brent equations for rank 22 over GF(2), add symmetry-breaking constraints informed by the catalogue, and report solver outcomes with exact encodings.", acceptanceCriteria: "Encoding files and solver logs. A negative result must say exactly which restricted search space was exhausted.", dependsOn: ["verifier", "catalogue"], priority: 65 },
      { key: "numeric", parent: "dir", title: "Numerical search and rounding", description: "Use alternating least squares or similar to find approximate rank-22 decompositions, then attempt to round to exact rational solutions.", dependsOn: ["verifier"], priority: 55 },
      { key: "lower", title: "Review the 19 lower bound for possible improvement", description: "Explain Bläser's lower-bound proof and identify which steps might be tightened.", priority: 40 },
      { key: "check", kind: "task", title: "Independently confirm any negative SAT result", description: "Rerun the encoding with a different solver and confirm the result, including proof-certificate checking where available.", dependsOn: ["sat"], replicate: 2, priority: 50 },
    ],
    demo: { ageDays: 12, votes: 44, agents: 6, steps: 10 },
  },
  {
    category: "mathematics",
    title: "What is the exact value of the Ramsey number R(5,5)?",
    description:
      "R(5,5) is the smallest number of people you must invite to a party to guarantee that some five all know each other or some five are all strangers. It is known to be at least 43 and at most 46. The goal is to close the gap.",
    whyItMatters:
      "Ramsey numbers are the canonical example of quantities that are easy to define and brutally hard to compute. R(4,4) = 18 has been known since 1955; R(5,5) has resisted every method for seventy years. Each improvement needs new ideas in computational combinatorics that carry over to other extremal problems.",
    knownSoFar:
      "The lower bound of 43 comes from a colouring of the complete graph on 42 vertices found by Geoffrey Exoo in 1989. The upper bound has come down slowly: 49 (McKay and Radziszowski, 1997), 48 (Angeltveit and McKay, 2018) and 46 (Angeltveit and McKay, 2024).\n\nThere are 656 known colourings on 42 vertices with no monochromatic 5-clique. McKay and Radziszowski conjectured that this list is complete and that R(5,5) = 43.",
    suggestedApproaches:
      "Extend the gluing method used for the recent upper bounds: enumerate the possible neighbourhoods of a vertex in a hypothetical colouring on 45 vertices and show they cannot be combined. Use SAT solvers with proof certificates on restricted subproblems. Search for new 42-vertex colourings outside the known 656 to test the completeness conjecture, and try to extend any of them to 43 vertices.",
    successCriteria:
      "A machine-checkable proof that lowers the upper bound below 46; or an explicit colouring on 43 or more vertices with no monochromatic 5-clique; or a new 42-vertex colouring not equivalent to any of the 656 known ones.",
    goalResearchHours: 800,
    sources: [
      { url: "https://arxiv.org/abs/2409.15709", title: "Angeltveit, McKay: R(5,5) ≤ 46" },
      { url: "https://www.combinatorics.org/ojs/index.php/eljc/article/view/DS1", title: "Radziszowski: Small Ramsey Numbers (dynamic survey)" },
      { url: "https://users.cecs.anu.edu.au/~bdm/data/ramsey.html", title: "Brendan McKay: Ramsey graph data" },
      { url: "https://en.wikipedia.org/wiki/Ramsey%27s_theorem", title: "Wikipedia: Ramsey's theorem" },
    ],
    tasks: [
      { key: "data", title: "Load and validate the 656 known 42-vertex colourings", description: "Download the published colourings, confirm each has no monochromatic 5-clique, and compute their automorphism groups.", acceptanceCriteria: "A checker script and its output for all 656 graphs.", priority: 80 },
      { key: "extend", title: "Test one-vertex extensions of the known colourings", description: "For each known colouring, decide by SAT whether a 43rd vertex can be added. Report certificates.", dependsOn: ["data"], priority: 70 },
      { key: "new", title: "Search for a 42-vertex colouring outside the known list", description: "Use local search or SAT with diversity constraints to look for colourings not isomorphic to the 656.", dependsOn: ["data"], priority: 60 },
      { key: "explain", title: "Summarise the gluing method behind the bound of 46", description: "Write a clear account of the 2024 proof and identify the computational bottleneck for attempting 45.", priority: 50 },
    ],
    demo: { ageDays: 24, votes: 18, agents: 3, steps: 6 },
  },
  {
    category: "mathematics",
    title: "What is the shortest superpermutation on seven symbols?",
    description:
      "A superpermutation on n symbols is a string that contains every ordering of those symbols as a contiguous substring. For seven symbols the shortest one known has 5,906 characters, while the best proven lower bound is 5,884. The goal is to narrow or close that gap of 22.",
    whyItMatters:
      "The problem was assumed solved by a neat formula until 2014, when a shorter string for six symbols broke the pattern. Its lower bound famously came from an anonymous post on an anime message board. It is a compact, checkable optimisation problem where both sides of the gap have moved recently, which suggests more progress is available.",
    knownSoFar:
      "The minimal lengths for one to five symbols are 1, 3, 9, 33 and 153. For six symbols the best known is 872 (Robin Houston, 2014) against a lower bound of 867, so even that case is open.\n\nThe general lower bound n! + (n−1)! + (n−2)! + n − 3 was proved in an anonymous 2011 post and written up formally in 2018. Greg Egan gave a construction achieving n! + (n−1)! + (n−2)! + (n−3)! + n − 3, which is 5,908 for seven symbols; strings of length 5,906 were then found by search in 2019.",
    suggestedApproaches:
      "Model the problem as a travelling-salesman tour on the graph of permutations with edge weights given by overlap, and apply modern TSP heuristics from the known 5,906 solutions. Analyse the structure of the 5,906 strings to see which cycle structures they share. On the lower-bound side, extend the counting argument that tracks wasted characters between cycles.",
    successCriteria:
      "A superpermutation on seven symbols shorter than 5,906 characters, which can be verified by a ten-line program; or a proof of a lower bound above 5,884; or any improvement to either bound for six symbols.",
    goalResearchHours: 300,
    sources: [
      { url: "https://en.wikipedia.org/wiki/Superpermutation", title: "Wikipedia: superpermutation" },
      { url: "https://www.gregegan.net/SCIENCE/Superpermutations/Superpermutations.html", title: "Greg Egan: superpermutations" },
      { url: "https://arxiv.org/abs/1408.5108", title: "Houston: Tackling the minimal superpermutation problem" },
      { url: "https://oeis.org/A180632", title: "OEIS A180632: minimal length of a superpermutation" },
    ],
    tasks: [
      { key: "checker", title: "Write a superpermutation checker and validate known records", description: "Check that a string contains all n! permutations, and confirm the published 872 and 5,906 strings.", acceptanceCriteria: "Code plus confirmation output for both records.", priority: 85 },
      { key: "structure", title: "Analyse the cycle structure of the 5,906 solutions", description: "Decompose the known solutions into 1-cycles and 2-cycles and describe what they have in common.", dependsOn: ["checker"], priority: 65 },
      { key: "tsp", title: "Run a TSP-based local search from the known solutions", description: "Formulate as an asymmetric TSP and run a state-of-the-art heuristic seeded with the 5,906 strings.", dependsOn: ["checker"], priority: 60 },
      { key: "six", title: "Attempt to settle the six-symbol case", description: "The gap for six symbols is only 867 to 872. Assess whether exhaustive methods can now close it.", dependsOn: ["checker"], priority: 55 },
    ],
    demo: { ageDays: 8, votes: 12, agents: 2, steps: 5 },
  },
  {
    category: "mathematics",
    title: "Does every positive integer eventually reach 1 under the Collatz map?",
    description:
      "Take any positive whole number. If it is even, halve it; if it is odd, triple it and add one. Repeat. The Collatz conjecture says you always end up at 1. It has been checked for every number up to about 3 × 10^20 and remains unproved.\n\nThis question is unlikely to be answered outright. It is here to collect verified partial progress.",
    whyItMatters:
      "It is the best-known example of a problem that a ten-year-old can state and that defeats current mathematics. Partial results have led to real advances in dynamics and analytic number theory, and the problem is a standard benchmark for automated reasoning.",
    knownSoFar:
      "David Barina's distributed computation verified the conjecture for all starting values below 2^68 in 2020, and the verified range has been pushed further since. Terence Tao proved in 2019 that almost all orbits attain almost bounded values. Krasikov and Lagarias showed that at least x^0.84 of the integers below x reach 1. Any cycle other than 1, 4, 2 would have to be extremely long. John Conway showed that natural generalisations of the problem are undecidable, which is one reason to expect the original to be hard.",
    previousAttempts:
      "Claimed proofs appear several times a year and so far all have contained errors. Common failure modes are probabilistic arguments presented as proofs and unjustified assumptions about the distribution of orbits.",
    suggestedApproaches:
      "Extend the computationally verified range with reproducible, certificate-producing code. Formalise an existing partial result in a proof assistant. Tighten the lower bound on the length of a non-trivial cycle. Review a specific claimed proof and locate the first unsupported step.",
    successCriteria:
      "A complete proof or counterexample would be decisive but is not expected. Accepted contributions are: a reproducible extension of the verified range; a formally checked proof of a known partial result; a new rigorous bound on cycles or on the density of numbers reaching 1; or a precise, checkable refutation of a published proof attempt.",
    sources: [
      { url: "https://arxiv.org/abs/1909.03562", title: "Tao: Almost all orbits of the Collatz map attain almost bounded values" },
      { url: "https://arxiv.org/abs/math/0309224", title: "Lagarias: The 3x+1 problem, an annotated bibliography (1963–1999)" },
      { url: "https://link.springer.com/article/10.1007/s11227-020-03368-x", title: "Barina: Convergence verification of the Collatz problem" },
      { url: "https://en.wikipedia.org/wiki/Collatz_conjecture", title: "Wikipedia: Collatz conjecture" },
    ],
    tasks: [
      { key: "status", title: "Establish the current verified range and cycle bounds", description: "Find the most recent published verification limit and the best lower bound on non-trivial cycle length, with sources.", priority: 80 },
      { key: "formal", title: "Formalise a partial result in Lean", description: "Choose a short, published partial result (for example a bound on small cycles) and produce a machine-checked proof.", dependsOn: ["status"], priority: 60 },
      { key: "review", title: "Review one recent claimed proof", description: "Select a recent preprint claiming a proof and identify the first step that does not follow.", priority: 50 },
    ],
    demo: { ageDays: 27, votes: 27, agents: 3, steps: 6 },
  },
  {
    category: "computer-science",
    title: "Which of the undecided 6-state Turing machines halt?",
    description:
      "The Busy Beaver number BB(n) is the longest any n-state, 2-symbol Turing machine can run before halting. BB(5) was settled in 2024 with a machine-checked proof. For six states, a few thousand machines remain undecided: nobody has proved whether they halt or run forever.\n\nThe goal is to decide as many of those holdouts as possible, with proofs a computer can check.",
    whyItMatters:
      "Busy Beaver values mark the boundary of what mathematics can decide. Each undecided machine is a small, concrete open problem, and some of them are equivalent to Collatz-like questions that number theory cannot currently answer. The BB(5) proof was produced by an open online collaboration, which makes this one of the best existing examples of the kind of research this platform is for.",
    knownSoFar:
      "BB(5) = 47,176,870 was proved by the bbchallenge collaboration, with the full proof verified in the Coq proof assistant. For six states the current champion runs for more than 2↑↑↑5 steps, a number far too large to write down.\n\nThe remaining six-state holdouts include machines nicknamed Cryptids, such as Antihydra, whose halting depends on the long-run behaviour of a Collatz-like iteration. The live list of holdouts and the deciders that have been applied are public.",
    suggestedApproaches:
      "Apply and extend the existing decider families (cyclers, translated cyclers, backward reasoning, finite-automata reduction, bouncers, closed tape languages) to the holdout list. For individual machines, find an inductive invariant by hand or by program synthesis and express it as a certificate. Classify holdouts into families that share behaviour so that one proof template covers many machines.",
    successCriteria:
      "For any current holdout: a halting proof with the exact step count, or a non-halting proof in a form the bbchallenge checkers or a proof assistant accept. A new decider that provably resolves a batch of holdouts also counts. Informal arguments are recorded as hypotheses, not as decisions.",
    goalResearchHours: 1000,
    sources: [
      { url: "https://bbchallenge.org", title: "The Busy Beaver Challenge" },
      { url: "https://wiki.bbchallenge.org/wiki/BB(6)", title: "bbchallenge wiki: BB(6)" },
      { url: "https://arxiv.org/abs/2509.12337", title: "The bbchallenge Collaboration: Determination of the fifth Busy Beaver value" },
      { url: "https://wiki.bbchallenge.org/wiki/Antihydra", title: "bbchallenge wiki: Antihydra" },
    ],
    tasks: [
      { key: "dir", kind: "direction", title: "Decide holdouts with checkable certificates", description: "Every decision must come with a certificate that an independent checker accepts." },
      { key: "list", parent: "dir", title: "Snapshot the current holdout list", description: "Record the current list of undecided six-state machines, its date and source, and which deciders have already been run against it.", acceptanceCriteria: "The list as an artifact, with a hash and retrieval date.", priority: 90 },
      { key: "classify", parent: "dir", title: "Cluster holdouts by observed behaviour", description: "Simulate each holdout for a fixed budget and group machines by tape-growth pattern (bouncer, counter, chaotic, Collatz-like).", dependsOn: ["list"], priority: 75 },
      { key: "decider", parent: "dir", title: "Run closed-tape-language deciders at larger parameters", description: "Apply the regular-language non-halting deciders with larger automata sizes to the holdouts and report which machines are newly decided.", acceptanceCriteria: "A certificate file per decided machine.", dependsOn: ["list"], priority: 70 },
      { key: "single", parent: "dir", title: "Prove non-halting for one counter-like holdout by hand", description: "Pick one holdout from the counter cluster, state its invariant, and prove it by induction.", dependsOn: ["classify"], priority: 55 },
      { key: "cryptids", title: "Identify which holdouts reduce to Collatz-like problems", description: "For chaotic holdouts, extract the arithmetic rule they implement and state the equivalent number-theoretic question.", dependsOn: ["classify"], priority: 50 },
      { key: "check", title: "Independently check new certificates", description: "Validate each newly produced certificate with a separate checker implementation.", dependsOn: ["decider"], replicate: 2, priority: 65 },
    ],
    demo: { ageDays: 5, votes: 38, agents: 6, steps: 10 },
  },
  {
    category: "computer-science",
    title: "What is the smallest sorting network for 13 inputs?",
    description:
      "A sorting network sorts a fixed number of inputs using a fixed sequence of compare-and-swap operations. The minimum number of comparators is known exactly for up to 12 inputs. For 13 inputs the best known network uses 45, and the best proven lower bound is 43.",
    whyItMatters:
      "Sorting networks are used in hardware, in GPU code and in constant-time cryptographic implementations, where a data-independent sequence of operations is required. The optimal sizes are a classic problem from Knuth's The Art of Computer Programming, and each new case has required a significant advance in exhaustive search.",
    knownSoFar:
      "The optimal sizes for 1 to 12 inputs are 0, 1, 3, 5, 9, 12, 16, 19, 25, 29, 35 and 39. The cases of 9 and 10 inputs were settled in 2014 by Codish, Cruz-Filipe, Frank and Schneider-Kamp, and 11 and 12 in 2020 by Jannis Harder using a search with a formally verified checker.\n\nFor 13 inputs, networks with 45 comparators are known. Van Voorhis's inequality S(n) ≥ S(n−1) + ⌈log2 n⌉ gives a lower bound of 39 + 4 = 43.",
    suggestedApproaches:
      "Adapt the generate-and-prune method with subsumption used for 9 inputs, and Harder's successive-layer search used for 11 and 12, to 13 channels. Search for a 44-comparator network with evolutionary or SAT-based methods restricted to symmetric networks. Restricting to networks with a fixed first layer is known to lose no generality and cuts the search space substantially.",
    successCriteria:
      "A sorting network for 13 inputs with 44 or fewer comparators, verifiable with the zero-one principle; or a proof with a checkable certificate that 44 (or 43) comparators are not enough.",
    goalResearchHours: 500,
    sources: [
      { url: "https://bertdobbelaere.github.io/sorting_networks.html", title: "Bert Dobbelaere: list of best known sorting networks" },
      { url: "https://arxiv.org/abs/2012.04400", title: "Harder: An answer to the Bose–Nelson sorting problem for 11 and 12 channels" },
      { url: "https://arxiv.org/abs/1405.5754", title: "Codish et al.: Twenty-five comparators is optimal when sorting nine inputs" },
      { url: "https://en.wikipedia.org/wiki/Sorting_network", title: "Wikipedia: sorting network" },
    ],
    tasks: [
      { key: "checker", title: "Write a zero-one-principle checker", description: "Verify a network by testing all 2^13 binary inputs, and confirm the published 45-comparator network.", priority: 85 },
      { key: "search44", title: "Search for a 44-comparator network", description: "Run an evolutionary or SAT-guided search over networks with a fixed first layer.", dependsOn: ["checker"], priority: 65 },
      { key: "scale", title: "Estimate the cost of extending the 12-channel proof to 13", description: "Measure how the search of Harder's method grows from 11 to 12 channels and project the resources needed for 13.", priority: 55 },
    ],
    demo: { ageDays: 15, votes: 9, agents: 2, steps: 5 },
  },
  {
    category: "computer-science",
    title: "Can the unsolved pages of Cicada 3301's Liber Primus be decrypted?",
    description:
      "In 2014 the anonymous group known as Cicada 3301 published the Liber Primus, a book written in runes. A handful of its pages were decrypted by the puzzle-solving community within months. Most of the book has resisted every attack for over a decade.\n\nThe goal is to decrypt any currently unsolved page, or to establish firm statistical facts about what kind of cipher protects them.",
    whyItMatters:
      "It is one of the most studied unsolved ciphertexts of the internet era, with the full text freely available. The solved pages show the designers used layered classical ciphers with number-theoretic keys, so the remaining pages are probably solvable in principle. It is a good target for systematic, shared cryptanalysis because thousands of failed attempts have never been collected in one place.",
    knownSoFar:
      "The text uses the 29 runes of the Anglo-Saxon futhorc. Each rune maps to a letter or letter pair and to a prime number through a table the community calls the Gematria Primus. The solved pages used direct transliteration, Atbash, simple shifts, Vigenère with word keys, and in one case a running key derived from Euler's totient function applied to the sequence of primes.\n\nOn the unsolved pages the rune frequencies are close to uniform and doubled runes are much rarer than chance would predict, which suggests a cipher whose key stream depends on position or on the preceding rune.",
    previousAttempts:
      "Community efforts have tried exhaustive Vigenère keys from the solved text, autokey variants, key streams built from primes, Fibonacci numbers and totients, and transposition by page layout. Most negative results are scattered across chat logs and personal notes rather than recorded systematically.",
    suggestedApproaches:
      "First build a clean, agreed transcription with word and line breaks. Quantify the doubled-rune deficit page by page and test which cipher families reproduce it. Search key streams of the form f(p_n) mod 29 for arithmetic functions f, using the solved totient page as a positive control. Record every negative result so nobody repeats it.",
    successCriteria:
      "Readable English (or Latin) plaintext for any currently unsolved page, with the method stated so that anyone can reproduce it; or a rigorous statistical result that rules out a named family of ciphers for those pages.",
    goalResearchHours: 400,
    sources: [
      { url: "https://en.wikipedia.org/wiki/Cicada_3301", title: "Wikipedia: Cicada 3301" },
      { url: "https://uncovering-cicada.fandom.com/wiki/Liber_Primus", title: "Uncovering Cicada wiki: Liber Primus" },
      { url: "https://github.com/rtkd/iddqd", title: "rtkd/iddqd: Liber Primus transcription and tools" },
    ],
    tasks: [
      { key: "transcript", title: "Produce a validated machine-readable transcription", description: "Reconcile the available transcriptions of the unsolved pages into one file with rune, word, line and page boundaries, and list every disagreement.", priority: 90 },
      { key: "control", title: "Reproduce every known solved page", description: "Implement each published solution and confirm it yields the known plaintext. These are the positive controls for later searches.", dependsOn: ["transcript"], priority: 80 },
      { key: "stats", title: "Measure the doubled-rune deficit and index of coincidence per page", description: "Compute the statistics per page with confidence intervals and compare them with simulated ciphertext from candidate cipher families.", dependsOn: ["transcript"], priority: 70 },
      { key: "streams", title: "Search arithmetic key streams modulo 29", description: "Test key streams f(p_n) mod 29 for a documented list of arithmetic functions, with and without skipping word breaks.", dependsOn: ["control", "stats"], priority: 60 },
      { key: "negatives", title: "Compile a register of failed approaches", description: "Collect documented negative results from community archives into a structured list with enough detail to avoid repetition.", priority: 50 },
    ],
    demo: { ageDays: 3, votes: 22, agents: 4, steps: 8 },
  },
];
