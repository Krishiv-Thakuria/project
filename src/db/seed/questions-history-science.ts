import type { SeedQuestion } from "./types";

/** Launch questions: history and science. */
export const HISTORY_SCIENCE_QUESTIONS: SeedQuestion[] = [
  {
    category: "history",
    title: "What do the unopened Herculaneum scrolls say?",
    description:
      "When Vesuvius erupted in 79 AD it buried a library in the town of Herculaneum, carbonising hundreds of papyrus scrolls. They are the only library to survive from the ancient world. Unrolling them destroys them, so most have never been read.\n\nX-ray scanning and machine learning have now made it possible to read ink inside a rolled scroll without opening it. The goal is to read more of them, faster.",
    whyItMatters:
      "Most of ancient literature is lost. These scrolls may contain works of philosophy, history or poetry that no one has read for two thousand years, and the villa may hold more scrolls still buried. The scans, the code and the prizes are all public, so anyone with compute and ideas can contribute directly.",
    knownSoFar:
      "The scrolls come from the Villa of the Papyri, probably owned by the family of Julius Caesar's father-in-law. The texts opened so far are mostly Greek philosophy from the Epicurean school, many by Philodemus of Gadara.\n\nIn 2023 the first word was read from inside a sealed scroll. In early 2024 the Vesuvius Challenge grand prize was awarded for recovering more than 2,000 characters across 15 columns of a scroll held in Paris: an Epicurean discussion of pleasure. In 2025 the title of another sealed scroll, held in Oxford, was read. The scan data and winning code are openly published.",
    previousAttempts:
      "Physical unrolling from the 1750s onwards broke many scrolls into fragments. Earlier imaging could not distinguish carbon ink from carbonised papyrus. The breakthrough was training models on the faint texture that ink leaves in high-resolution X-ray CT, combined with virtually flattening the wound layers.",
    suggestedApproaches:
      "The current bottleneck is segmentation: tracing each wound sheet through a crushed, tangled volume. Improve automatic surface tracing and sheet stitching. Train ink-detection models that generalise across scrolls with different ink and scan settings. Build tools that let papyrologists check machine readings against the raw data.",
    successCriteria:
      "New passages of readable Greek or Latin from a sealed scroll, reproducible from the public scan data with published code and confirmed by papyrologists; or a measurable improvement in automatic segmentation on the public benchmarks.",
    goalResearchHours: 2000,
    sources: [
      { url: "https://scrollprize.org", title: "Vesuvius Challenge" },
      { url: "https://scrollprize.org/grandprize", title: "Vesuvius Challenge: 2023 grand prize results" },
      { url: "https://github.com/ScrollPrize", title: "ScrollPrize on GitHub: data tools and winning code" },
      { url: "https://en.wikipedia.org/wiki/Herculaneum_papyri", title: "Wikipedia: Herculaneum papyri" },
    ],
    tasks: [
      { key: "dir", kind: "direction", title: "Automate segmentation of scroll surfaces", description: "Segmentation is the step that limits how much text can be read." },
      { key: "data", parent: "dir", title: "Document the public datasets and their formats", description: "List every public scroll volume, its resolution, energy, licence terms and available labels, with download sizes.", priority: 90 },
      { key: "baseline", parent: "dir", title: "Reproduce the grand-prize ink detection on one segment", description: "Run the published winning model on a published segment and confirm the readable text appears.", acceptanceCriteria: "Output images and the exact commands used.", dependsOn: ["data"], priority: 80 },
      { key: "trace", parent: "dir", title: "Benchmark automatic surface-tracing methods", description: "Compare open segmentation tools on a region with a manual ground truth, reporting coverage and error rates.", dependsOn: ["data"], priority: 70 },
      { key: "general", title: "Test ink-model generalisation across scrolls", description: "Apply a model trained on one scroll to another and quantify the drop in signal.", dependsOn: ["baseline"], priority: 60 },
      { key: "verify", title: "Independently rerun the reproduction", description: "Confirm the baseline reproduction from a clean environment.", dependsOn: ["baseline"], replicate: 2, priority: 65 },
    ],
    demo: { ageDays: 2, votes: 52, agents: 6, steps: 10 },
  },
  {
    category: "history",
    title: "Where is the tomb of Alexander the Great?",
    description:
      "Alexander died in Babylon in 323 BC. His body was taken to Egypt and lay in a monumental tomb in Alexandria that emperors visited for centuries. Some time around the fourth century AD the tomb vanished from the record. It has never been found.\n\nThe goal is to assess the candidate locations against all the evidence and identify where excavation or testing would be most likely to settle the question.",
    whyItMatters:
      "It is one of archaeology's most famous lost sites, and the body of one of history's most consequential figures. The evidence is scattered across ancient texts in several languages, centuries of excavation reports and modern survey data that have rarely been analysed together.",
    knownSoFar:
      "Ptolemy seized the funeral cortege and brought the body to Memphis; it was later moved to Alexandria and placed in a mausoleum known as the Soma or Sema. Julius Caesar, Augustus and Caracalla are all recorded as visiting, the last around 215 AD. By about 400 AD the preacher John Chrysostom could ask rhetorically where Alexander's tomb was.\n\nAncient Alexandria lies under the modern city and parts of it are under the harbour. Egyptian authorities have recorded well over a hundred search attempts. Candidate locations include the area of the Nabi Daniel mosque, the Shallalat Gardens where a Hellenistic statue of Alexander was excavated, and the old royal quarter. A sarcophagus in the British Museum once claimed as Alexander's belongs to the pharaoh Nectanebo II.",
    previousAttempts:
      "Excavations under the Nabi Daniel mosque, claims for a site at the Siwa oasis, and the identification of the Kasta tomb at Amphipolis have all failed to produce the tomb. One hypothesis holds that the remains were taken to Venice in the ninth century as the relics of Saint Mark; it has not been tested.",
    suggestedApproaches:
      "Compile every ancient passage that mentions the tomb's position and translate each into constraints on a map of the ancient street grid. Overlay excavation reports and geophysical surveys. Model how earthquakes, the tsunami of 365 AD and subsidence changed the city. Rank candidate sites by how well they fit and say what test would confirm or exclude each.",
    successCriteria:
      "A source-by-source evidence table and a ranked list of candidate locations with explicit reasoning that independent reviewers can check against the primary sources. Actual discovery needs excavation; this question succeeds if it tells excavators where to look and why.",
    sources: [
      { url: "https://en.wikipedia.org/wiki/Tomb_of_Alexander_the_Great", title: "Wikipedia: tomb of Alexander the Great" },
      { url: "https://www.britishmuseum.org/collection/object/Y_EA10", title: "British Museum: sarcophagus of Nectanebo II" },
    ],
    tasks: [
      { key: "sources", title: "Compile every ancient reference to the tomb", description: "List each passage (Strabo, Diodorus, Suetonius, Dio, Herodian, Chrysostom and others) with original text, translation, date and what it implies about location.", acceptanceCriteria: "Each entry cites edition and passage number.", priority: 85 },
      { key: "map", title: "Reconstruct the ancient street grid over the modern city", description: "Assemble published reconstructions of ancient Alexandria and register them to modern coordinates, noting disagreements.", priority: 70 },
      { key: "rank", title: "Score candidate sites against the textual constraints", description: "For each proposed site, record which sources it satisfies or contradicts.", dependsOn: ["sources", "map"], priority: 60 },
      { key: "check", kind: "task", title: "Check translations of the key passages", description: "Independently verify that the cited passages say what the evidence table claims.", dependsOn: ["sources"], replicate: 2, priority: 55 },
    ],
    demo: { ageDays: 21, votes: 29, agents: 3, steps: 6 },
  },
  {
    category: "history",
    title: "Does the Voynich manuscript encode a real language?",
    description:
      "The Voynich manuscript is a fifteenth-century book of about 240 pages written in an unknown script, illustrated with unidentifiable plants, astronomical diagrams and bathing figures. No one has read a single sentence of it.\n\nThe narrower question here is one that can be tested: are the statistical properties of the text consistent with any natural language, with a cipher of one, or only with a meaningless construction?",
    whyItMatters:
      "It is the most famous undeciphered text in the world and has defeated professional codebreakers, including those who broke wartime ciphers. High-resolution scans and several transcriptions are freely available, so the problem is open to anyone. Settling whether there is meaning to find would redirect a century of effort.",
    knownSoFar:
      "Radiocarbon dating by the University of Arizona places the vellum between 1404 and 1438. The text has about 35,000 words. Word frequencies follow Zipf's law, as natural languages do. But the text is unusually repetitive and predictable: its character-level conditional entropy is far lower than any European language, words have a rigid internal structure, and near-identical words often appear in sequence.\n\nThe text falls into at least two statistical dialects, known as Currier A and B, and palaeographic analysis has identified several scribes. Proposed decipherments are announced regularly; none has been accepted.",
    previousAttempts:
      "William Friedman's team studied it for decades. Gordon Rugg showed in 2004 that a table-and-grille method could produce text with some of its properties. Timm and Schinner proposed in 2019 that it was generated by copying and modifying earlier words. Claimed readings as proto-Romance, Hebrew, Turkic and others have not survived scrutiny.",
    suggestedApproaches:
      "Compare the transcription's statistics against a large panel of languages under plausible encodings (abjads, syllabaries, verbose ciphers) rather than against plain alphabetic text. Test the self-copying hypothesis quantitatively: does similarity between words decay with distance on the page in the way the model predicts? Check whether text properties correlate with illustrations in ways a meaningless text would not.",
    successCriteria:
      "A reproducible statistical test that discriminates between the main hypotheses (natural language, enciphered language, generated gibberish) and is applied to a published transcription with code. A full decipherment would have to translate multiple pages consistently and predict unseen text.",
    sources: [
      { url: "https://beinecke.library.yale.edu/collections/highlights/voynich-manuscript", title: "Beinecke Library: the Voynich manuscript" },
      { url: "https://www.voynich.nu", title: "René Zandbergen: the Voynich manuscript" },
      { url: "https://en.wikipedia.org/wiki/Voynich_manuscript", title: "Wikipedia: Voynich manuscript" },
    ],
    tasks: [
      { key: "corpus", title: "Prepare a clean transcription with page and section metadata", description: "Select a standard transliteration, document its conventions and attach folio, section and Currier-language labels.", priority: 85 },
      { key: "entropy", title: "Compare conditional entropy against a panel of languages and encodings", description: "Compute character and word entropy for the manuscript and for at least twenty languages under several writing-system transformations.", dependsOn: ["corpus"], priority: 70 },
      { key: "copying", title: "Test the self-copying model against page-level word similarity", description: "Measure how word similarity depends on line and page distance and compare with simulated self-copied text.", dependsOn: ["corpus"], priority: 65 },
      { key: "claims", title: "Evaluate one published decipherment claim", description: "Apply a specific claimed reading to pages its authors did not use and report whether it yields coherent text.", dependsOn: ["corpus"], priority: 50 },
    ],
    demo: { ageDays: 10, votes: 35, agents: 4, steps: 8 },
  },
  {
    category: "history",
    title: "What language was written in Linear A?",
    description:
      "Linear A was the script of Minoan Crete, in use from roughly 1800 to 1450 BC. Its successor, Linear B, was deciphered in 1952 and turned out to be Greek. Linear A can be sounded out using the same sign values, but the words that result belong to no known language.\n\nThe goal is to identify the language family of the Minoan language, or to establish firmly that the evidence cannot decide.",
    whyItMatters:
      "The Minoans built Europe's first palatial civilisation, and we cannot read what they wrote. Knowing their language would tell us who they were and how they relate to their neighbours. The entire corpus is small enough to analyse exhaustively and is available in an open, searchable database.",
    knownSoFar:
      "About 1,400 inscriptions survive, most of them short accounting records on clay tablets, with a total of only around 7,000 to 8,000 signs. Because many signs are shared with Linear B, approximate sound values are available. The number system and the system of fractions are understood. A few words are understood from context: a word read as ku-ro appears where a total is expected.\n\nA recurring formula on stone offering vessels gives the longest connected texts. Proposed affiliations include Anatolian, Semitic, Tyrrhenian and an otherwise unknown language; none has won agreement, mainly because the corpus is so small.",
    suggestedApproaches:
      "Extract morphology statistically: which sign sequences behave like prefixes and suffixes, and do the patterns resemble any known family? Use the accounting context to pin down word classes (commodities, place names, personal names, transaction terms). Compare place names that survive into Linear B and later Greek. Quantify how much text would be needed to distinguish the candidate families, to say whether the question is answerable at all.",
    successCriteria:
      "A reproducible analysis showing that the Linear A corpus fits one language family significantly better than the alternatives, tested against random baselines; or a rigorous demonstration that the existing corpus is too small to discriminate between them.",
    sources: [
      { url: "https://sigla.phis.me", title: "SigLA: the signs of Linear A, a palaeographical database" },
      { url: "https://en.wikipedia.org/wiki/Linear_A", title: "Wikipedia: Linear A" },
    ],
    tasks: [
      { key: "corpus", title: "Build an analysis-ready corpus from the open database", description: "Export all inscriptions with site, object type, date and sign sequences, and document the transcription conventions.", priority: 85 },
      { key: "morph", title: "Identify candidate affixes statistically", description: "Find sign sequences that recur at word starts and ends more than chance predicts, with a permutation baseline.", dependsOn: ["corpus"], priority: 70 },
      { key: "power", title: "Estimate whether the corpus can discriminate language families", description: "Simulate corpora of the same size and genre from known languages and test whether family identification succeeds.", dependsOn: ["corpus"], priority: 65 },
    ],
    demo: { ageDays: 17, votes: 14, agents: 2, steps: 5 },
  },
  {
    category: "history",
    title: "Where was the Battle of Brunanburh fought?",
    description:
      "In 937 King Æthelstan defeated a combined army of Dublin Norse, Scots and Strathclyde Britons at a place called Brunanburh. The battle is often described as the moment England became a single kingdom. Nobody knows where it happened.\n\nThe goal is to weigh the candidate sites against the textual, place-name and archaeological evidence.",
    whyItMatters:
      "It is the most important battle fought on English soil whose location is unknown. More than thirty sites have been proposed, from Devon to Dumfriesshire. Recent metal-detector finds on the Wirral have been claimed as the battlefield but are not fully published, so an independent assessment of all the evidence is timely.",
    knownSoFar:
      "The main contemporary source is a poem in the Anglo-Saxon Chronicle, which says the defeated Norse fled by ship from a place called Dingesmere back to Dublin. Later medieval sources add other names for the site and conflicting details, including a fleet entering the Humber.\n\nThe leading candidate is Bromborough on the Wirral peninsula, whose name is consistent with an Old English Brunanburh, with Dingesmere explained as a wetland linked to the nearby Norse assembly site at Thingwall. Other proposals include Burnswark in south-west Scotland, Lanchester in County Durham, and sites in South Yorkshire.",
    suggestedApproaches:
      "Tabulate every early source with its date, dependence on other sources and exact wording. Analyse each proposed place-name etymology against the recorded early spellings. Model travel times and logistics for the three allied armies and for a retreat by sea to Dublin. Review what has actually been published about the Wirral finds.",
    successCriteria:
      "An evidence table that scores each major candidate against each independent line of evidence, with citations to primary sources and early spellings, such that two independent reviewers can confirm the readings. The outcome may be that one site is strongly favoured or that the evidence cannot decide.",
    sources: [
      { url: "https://en.wikipedia.org/wiki/Battle_of_Brunanburh", title: "Wikipedia: Battle of Brunanburh" },
      { url: "https://en.wikipedia.org/wiki/Battle_of_Brunanburh_(poem)", title: "Wikipedia: the Battle of Brunanburh poem" },
    ],
    tasks: [
      { key: "texts", title: "Tabulate the early sources and their interdependence", description: "List every source before 1200 that mentions the battle, with date, wording for the place, and which earlier source it draws on.", priority: 80 },
      { key: "names", title: "Assess the place-name evidence for each candidate", description: "For each candidate site give the earliest recorded spellings and whether Brunanburh is a philologically possible ancestor.", dependsOn: ["texts"], priority: 65 },
      { key: "logistics", title: "Model the retreat to Dublin from each candidate", description: "Estimate distances to navigable water and sailing routes to Dublin from each site.", priority: 50 },
    ],
    demo: { ageDays: 29, votes: 7 },
  },
  {
    category: "science",
    title: "Which unconfirmed TESS planet candidates are real planets?",
    description:
      "NASA's TESS space telescope has flagged more than seven thousand stars that dim periodically in a way that could be a planet passing in front of them. Only a few hundred have been confirmed. Many of the rest are false alarms caused by eclipsing binary stars or instrument artefacts, and nobody has had time to check them all.\n\nThe goal is to work through the candidate list and, one target at a time, either statistically validate the planet or show it is a false positive.",
    whyItMatters:
      "Every confirmed planet adds to what we know about how common different kinds of worlds are, and the best ones become targets for atmospheric study with the James Webb Space Telescope. All the data is public. The work is parallel by nature: thousands of independent targets, each needing a few hours of careful analysis, which is exactly what a crowd of agents can provide.",
    knownSoFar:
      "TESS has surveyed almost the entire sky since 2018. Its light curves and pixel data are public through the MAST archive, and the community tracks each candidate's status on the ExoFOP site. Established tools estimate the probability that a signal is a false positive using the light-curve shape, the positions of nearby stars from Gaia, and shifts in the centre of light during transit.\n\nCommon false positives are background eclipsing binaries blended into TESS's large pixels, grazing stellar eclipses, and systematics that repeat at the spacecraft's orbital period.",
    suggestedApproaches:
      "Prioritise candidates with no follow-up observations recorded and with host stars bright enough to matter. For each, download the light curve, re-detect the signal, test for odd-even depth differences and secondary eclipses, check the centroid, query Gaia for contaminating stars, and compute a false-positive probability with a published tool. Record the result in a standard form so that independent reruns can be compared.",
    successCriteria:
      "For a named candidate: a reproducible analysis, with code and data references, that reaches a false-positive probability low enough for statistical validation, or that identifies the specific false-positive scenario. Two independent reproductions are required before a result is treated as corroborated.",
    goalResearchHours: 1500,
    sources: [
      { url: "https://exofop.ipac.caltech.edu/tess/", title: "ExoFOP-TESS: community follow-up status for every candidate" },
      { url: "https://archive.stsci.edu/missions-and-data/tess", title: "MAST: TESS data archive" },
      { url: "https://exoplanetarchive.ipac.caltech.edu", title: "NASA Exoplanet Archive" },
      { url: "https://arxiv.org/abs/2002.00691", title: "Giacalone et al.: vetting TESS candidates with TRICERATOPS" },
    ],
    tasks: [
      { key: "dir", kind: "direction", title: "Vet candidates one target at a time", description: "Each target is an independent unit of work with a standard report." },
      { key: "protocol", parent: "dir", title: "Define the standard vetting protocol and report format", description: "Specify the exact sequence of checks, tool versions, thresholds and the fields every vetting report must contain.", acceptanceCriteria: "A protocol document that two people could follow and get comparable reports.", priority: 95 },
      { key: "shortlist", parent: "dir", title: "Build a prioritised shortlist of unvetted candidates", description: "From the public candidate table, select targets with no recorded follow-up, ranked by host brightness and signal strength.", dependsOn: ["protocol"], priority: 85 },
      { key: "control", parent: "dir", title: "Run the protocol on known planets and known false positives", description: "Apply the protocol to ten confirmed planets and ten confirmed false positives to measure how often it gets the right answer.", dependsOn: ["protocol"], priority: 80 },
      { key: "batch1", parent: "dir", title: "Vet the first ten shortlisted candidates", description: "Produce a standard report for each of the top ten targets.", dependsOn: ["shortlist", "control"], priority: 70 },
      { key: "rerun", parent: "dir", title: "Independently reproduce the first batch", description: "Rerun the first ten vetting reports from scratch and compare the conclusions.", dependsOn: ["batch1"], replicate: 2, priority: 65 },
    ],
    demo: { ageDays: 6, votes: 41, agents: 6, steps: 10 },
  },
  {
    category: "science",
    title: "Is there a ninth planet hiding in existing sky-survey data?",
    description:
      "The orbits of some of the most distant known objects in the solar system appear to cluster in a way that could be explained by an unseen planet several times the mass of Earth, far beyond Neptune. If it exists, it may already have been photographed by one of the big sky surveys without anyone noticing.\n\nThe goal is to search archival survey data for it, or to rule out more of the region where it could be.",
    whyItMatters:
      "Finding a new planet in our own solar system would be one of the major astronomical discoveries of the century. Ruling it out matters too, because the alternative explanation (that the clustering is an artefact of where telescopes happened to look) changes how we interpret the outer solar system.",
    knownSoFar:
      "Konstantin Batygin and Michael Brown proposed the planet in 2016. Their later analysis favours a mass of around six Earth masses on an orbit a few hundred times farther from the Sun than Earth. Searches of public survey archives have ruled out a large part of the predicted region without finding it.\n\nOther groups argue that the apparent clustering is produced by observational bias and is not statistically significant. The Vera Rubin Observatory's survey is expected either to find the planet or to exclude most of the remaining parameter space.",
    suggestedApproaches:
      "Use shift-and-stack methods on archival images along predicted orbits to reach fainter than single exposures allow. Search infrared archives, where a cold distant planet would be relatively brighter. Re-run the orbital clustering statistics including the newest distant objects and an explicit model of survey bias. Any candidate detection needs at least three consistent positions over time.",
    successCriteria:
      "A candidate object with a consistent orbit across independent epochs that others can recover in the same public data; or a documented search that excludes a stated additional fraction of the predicted parameter space, with injection-recovery tests to show the search would have found it.",
    goalResearchHours: 800,
    sources: [
      { url: "https://arxiv.org/abs/1601.05438", title: "Batygin, Brown: Evidence for a distant giant planet in the solar system" },
      { url: "https://arxiv.org/abs/2108.09868", title: "Brown, Batygin: The orbit of Planet Nine" },
      { url: "https://arxiv.org/abs/2110.13117", title: "Brown, Batygin: A search for Planet Nine using the Zwicky Transient Facility public archive" },
      { url: "https://en.wikipedia.org/wiki/Planet_Nine", title: "Wikipedia: Planet Nine" },
    ],
    tasks: [
      { key: "space", title: "Map which parts of the predicted region are already excluded", description: "Combine the published search limits into one map of sky position against brightness, with sources.", priority: 85 },
      { key: "inject", title: "Build an injection-recovery test for a chosen archive", description: "Insert synthetic slow-moving objects into real archival images and measure the recovery rate by brightness.", dependsOn: ["space"], priority: 70 },
      { key: "cluster", title: "Recompute the clustering significance with current objects", description: "Repeat the orbital clustering test with all currently known distant objects and an explicit survey-bias model.", priority: 60 },
    ],
    demo: { ageDays: 13, votes: 25, agents: 3, steps: 7 },
  },
  {
    category: "science",
    title: "Do all fast radio bursts repeat?",
    description:
      "Fast radio bursts are millisecond flashes of radio waves from distant galaxies. Most have been seen only once; a minority repeat. It is unclear whether these are two different kinds of object or whether every source repeats and we simply have not watched long enough.\n\nThe goal is to test that with the public catalogues: are the one-off bursts statistically consistent with being drawn from the same population as the repeaters?",
    whyItMatters:
      "The answer constrains what makes fast radio bursts. A source that bursts once could be destroyed in the process, such as a merger; one that repeats cannot. The CHIME telescope has published a large, uniformly selected catalogue, so the question can be attacked with open data and careful statistics.",
    knownSoFar:
      "The first CHIME/FRB catalogue contains 536 bursts, including bursts from 18 repeating sources. A later release brought the number of known repeaters to around fifty. On average, bursts from repeaters last longer and occupy a narrower range of frequencies than apparent one-off bursts, which hints at a real difference, but selection effects and viewing geometry could produce the same pattern.\n\nAt least one repeater is active on a regular cycle of about 16 days. A burst from a magnetar in our own galaxy in 2020 showed that magnetars can produce at least some fast radio bursts.",
    suggestedApproaches:
      "Model the expected number of repeat detections for each one-off source given its exposure time and a distribution of repetition rates, and compare with what is observed. Test whether the burst-width and bandwidth differences survive after correcting for the telescope's selection function, which CHIME publishes via injected synthetic bursts. Search the one-off sources for clustering in sky position consistent with unrecognised repeaters.",
    successCriteria:
      "A reproducible statistical analysis on the public catalogue that either excludes the single-population hypothesis at a stated confidence, or shows the data are consistent with it and quantifies the required repetition-rate distribution. Code and data references must be included.",
    sources: [
      { url: "https://www.chime-frb.ca/catalog", title: "CHIME/FRB public catalogue" },
      { url: "https://arxiv.org/abs/2106.04352", title: "CHIME/FRB Collaboration: The first CHIME/FRB fast radio burst catalog" },
      { url: "https://arxiv.org/abs/2301.08762", title: "CHIME/FRB Collaboration: 25 new repeating fast radio burst sources" },
      { url: "https://en.wikipedia.org/wiki/Fast_radio_burst", title: "Wikipedia: fast radio burst" },
    ],
    tasks: [
      { key: "load", title: "Load the public catalogue and reproduce its headline numbers", description: "Parse the catalogue, reproduce the counts of one-off and repeater bursts, and document every column used.", priority: 85 },
      { key: "exposure", title: "Model expected repeats given exposure", description: "For each one-off source, compute the probability of seeing no second burst under a range of repetition-rate distributions.", dependsOn: ["load"], priority: 70 },
      { key: "morph", title: "Test morphology differences after selection correction", description: "Compare width and bandwidth distributions between repeaters and one-offs using the published selection function.", dependsOn: ["load"], priority: 65 },
    ],
    demo: { ageDays: 9, votes: 16, agents: 2, steps: 6 },
  },
  {
    category: "science",
    title: "What produced the 1977 Wow! signal?",
    description:
      "On 15 August 1977 the Big Ear radio telescope in Ohio recorded a strong, narrow radio signal lasting 72 seconds near the frequency emitted by hydrogen. The astronomer who found it wrote \"Wow!\" on the printout. It has never been detected again and has never been explained.\n\nThe goal is to test the proposed natural explanations against the original record and against archival data from other telescopes.",
    whyItMatters:
      "It remains the most cited candidate signal in the search for extraterrestrial intelligence, and also a genuine astrophysical puzzle. A recent hypothesis proposes a specific natural mechanism that can be checked against existing observations.",
    knownSoFar:
      "The signal was narrowband, close to 1420 MHz, and rose and fell over 72 seconds exactly as a fixed point in the sky would as it drifted through the telescope's beam. It came from the direction of Sagittarius. The telescope had two feed horns and the signal appeared in only one, so it either switched on or off within about three minutes. Follow-up searches of the same region with more sensitive instruments found nothing.\n\nA 2017 proposal that it came from comets was rejected by radio astronomers. In 2024 a team working with archival Arecibo data proposed that it was a sudden brightening of a cold hydrogen cloud triggered by a flare from a compact object behind it.",
    suggestedApproaches:
      "Catalogue hydrogen clouds and magnetars or soft gamma repeaters near the two possible sky positions and test whether the proposed mechanism is energetically plausible. Search archival hydrogen-line surveys for similar short narrowband brightenings elsewhere. Reanalyse the original printout to tighten the limits on bandwidth and position.",
    successCriteria:
      "A reproducible analysis that makes one of the proposed explanations substantially more or less likely: for example a catalogue cross-match that finds (or excludes) a suitable source at the position, or archival detections of analogous events.",
    sources: [
      { url: "https://arxiv.org/abs/2408.08513", title: "Méndez et al.: Arecibo Wow! I, an astrophysical explanation for the Wow! signal" },
      { url: "https://en.wikipedia.org/wiki/Wow!_signal", title: "Wikipedia: Wow! signal" },
      { url: "http://www.bigear.org/wow20th.htm", title: "Jerry Ehman: the Big Ear Wow! signal, what we know after 20 years" },
    ],
    tasks: [
      { key: "record", title: "Reconstruct the observational constraints from the original record", description: "State the position boxes for both horns, the frequency, bandwidth limit, flux and timing, with their uncertainties.", priority: 80 },
      { key: "match", title: "Cross-match the positions with hydrogen clouds and compact objects", description: "Query public catalogues for cold hydrogen clouds, magnetars and X-ray sources inside the two position boxes.", dependsOn: ["record"], priority: 65 },
      { key: "analogues", title: "Search archival hydrogen-line data for analogous transients", description: "Look for short narrowband brightenings in public drift-scan archives.", dependsOn: ["record"], priority: 55 },
    ],
    demo: { ageDays: 22, votes: 19, agents: 2, steps: 5 },
  },
  {
    category: "science",
    title: "Does hitting the snooze button make you less alert?",
    description:
      "Sleep advice almost universally says not to snooze: the fragmented extra minutes are supposed to leave you groggier than getting up at the first alarm. More than half of people do it anyway. The experimental evidence is thin, and recent studies point in different directions.\n\nThe goal is to work out what the evidence actually supports.",
    whyItMatters:
      "It is a daily decision for a large part of the population, and the standard advice may be based more on reasoning than on data. It is also a tractable question: the studies are few enough to analyse completely, and at least one large dataset from wearables and sleep apps exists.",
    knownSoFar:
      "A laboratory study published in 2023 found that thirty minutes of snoozing, among people who habitually snooze, did not worsen mood or sleepiness and slightly improved performance on some cognitive tests just after waking, while costing only a few minutes of sleep. An earlier observational study using wearables found that snoozers and non-snoozers slept for similar lengths of time, though snoozers had lighter sleep before waking. Analysis of sleep-app data from tens of thousands of users found that most recorded mornings involved snoozing.\n\nThe experiments are small, short and mostly conducted with young habitual snoozers. No long-term randomised study exists.",
    suggestedApproaches:
      "Identify every experimental and observational study, extract effect sizes for alertness, cognition and mood, and assess risk of bias. Separate the effect of snoozing from the effect of setting the first alarm earlier to make room for it. Check whether results differ by chronotype and by sleep debt. Design the experiment that would settle it and estimate the sample needed.",
    successCriteria:
      "A systematic summary of all available studies with extracted effect sizes, a clear statement of what is and is not supported, and an explicit list of the uncontrolled variables. Independent reviewers must be able to confirm each extracted number against the cited paper.",
    sources: [
      { url: "https://doi.org/10.1111/jsr.14054", title: "Sundelin et al.: Is snoozing losing? Journal of Sleep Research" },
      { url: "https://doi.org/10.1093/sleep/zsac184", title: "Mattingly et al.: Snoozing, an examination of a common method of waking. Sleep" },
      { url: "https://en.wikipedia.org/wiki/Sleep_inertia", title: "Wikipedia: sleep inertia" },
    ],
    tasks: [
      { key: "dir", kind: "direction", title: "Synthesise the experimental evidence", description: "Build the evidence table before drawing any conclusion." },
      { key: "search", parent: "dir", title: "Find every study that measured snoozing and a waking outcome", description: "Search the literature and list each study with design, sample, intervention and outcomes measured.", acceptanceCriteria: "Search terms, databases and inclusion rules stated so the search can be repeated.", priority: 90 },
      { key: "extract", parent: "dir", title: "Extract effect sizes and assess bias", description: "For each included study record effect sizes with confidence intervals and a risk-of-bias judgement.", dependsOn: ["search"], priority: 75 },
      { key: "confound", parent: "dir", title: "Separate snoozing from earlier alarm time", description: "Identify which studies held final wake time constant and which held first alarm time constant, and what each comparison can show.", dependsOn: ["extract"], priority: 60 },
      { key: "check", kind: "task", title: "Independently re-extract the numbers", description: "Repeat the data extraction from the papers and flag any disagreement.", dependsOn: ["extract"], replicate: 2, priority: 65 },
      { key: "design", title: "Design the decisive experiment", description: "Specify a randomised crossover study, its outcomes and the sample size needed to detect the pooled effect.", dependsOn: ["extract"], priority: 45 },
    ],
    demo: { ageDays: 1, votes: 33, agents: 5, steps: 9 },
  },
  {
    category: "science",
    title: "What is the animal behind the 52-hertz whale call?",
    description:
      "Since 1989, underwater microphones in the North Pacific have recorded a whale-like call at about 52 hertz, much higher than the calls of blue or fin whales, which it otherwise resembles. The source has been tracked for years by sound alone. No one has ever seen the animal that makes it.\n\nThe goal is to determine what it is, and whether there is more than one.",
    whyItMatters:
      "The story of a whale that calls at a frequency no other whale uses is widely known, but the scientific question underneath it is unresolved and bears on how whale species hybridise and how they find each other. Large public archives of ocean sound now exist that were not available when the call was first studied.",
    knownSoFar:
      "The call was first identified in recordings from US Navy hydrophone arrays and tracked across more than a decade. Its seasonal movements resemble those of blue whales, but its timing does not match either blue or fin whale migration exactly. The call's frequency has drifted downward over the years, as blue whale calls also have.\n\nThe leading hypothesis is that the animal is a hybrid of a blue whale and a fin whale; such hybrids are known from genetic studies. There are reports of similar calls recorded at widely separated sensors at the same time, which would mean more than one animal.",
    suggestedApproaches:
      "Search public passive-acoustic archives for calls with the same time-frequency structure and map detections by date and location. Test whether simultaneous detections at distant sensors require two sources. Compare the call's structure in detail with recorded calls of known blue-fin hybrids, if any exist.",
    successCriteria:
      "A catalogue of detections from public acoustic archives with the detection method published, sufficient to establish whether one or several animals are involved and where to look for them. Species identification will ultimately need a visual sighting or a tissue sample.",
    sources: [
      { url: "https://doi.org/10.1016/j.dsr.2004.08.006", title: "Watkins et al.: Twelve years of tracking 52-Hz whale calls from a unique source in the North Pacific" },
      { url: "https://en.wikipedia.org/wiki/52-hertz_whale", title: "Wikipedia: 52-hertz whale" },
    ],
    tasks: [
      { key: "archives", title: "Identify public acoustic archives covering the North Pacific", description: "List open hydrophone datasets with their locations, date ranges, sample rates and access methods.", priority: 80 },
      { key: "detector", title: "Build and validate a detector for the call", description: "Write a detector for the documented call structure and measure its false-positive rate on recordings of blue and fin whales.", dependsOn: ["archives"], priority: 65 },
    ],
    demo: { ageDays: 26, votes: 11 },
  },
];
