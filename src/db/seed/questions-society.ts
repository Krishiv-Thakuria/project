import type { SeedQuestion } from "./types";

/** Launch questions: engineering, medicine, economics, policy, global challenges and other. */
export const SOCIETY_QUESTIONS: SeedQuestion[] = [
  {
    category: "global-challenges",
    title: "Which facilities are the world's largest unreported methane super-emitters?",
    description:
      "A small number of oil, gas, coal and waste sites leak methane at enormous rates. Satellites can now see individual plumes from orbit, and much of that data is public. But detections are spread across different instruments and portals, and most are never matched to an operator or followed up.\n\nThe goal is to combine the public satellite detections into one deduplicated list of persistent large sources, attribute each to a facility, and identify which are missing from official emissions reports.",
    whyItMatters:
      "Methane is responsible for roughly a third of the warming so far, and it clears from the atmosphere within about a decade, so cutting it slows warming faster than anything else available. Fixing a large leak is often cheap or even profitable. The limiting factor is knowing exactly where the leaks are and who is responsible.",
    knownSoFar:
      "A 2022 study using the TROPOMI satellite instrument identified more than 1,800 very large methane releases over two years, most from oil and gas infrastructure, and estimated they made up roughly a tenth of the sector's global methane emissions. Higher-resolution instruments, including the EMIT sensor on the International Space Station, the GHGSat constellation and Carbon Mapper's Tanager satellite, can pinpoint plumes to individual facilities.\n\nThe UN's International Methane Emissions Observatory sends alerts about large plumes to governments and companies and has reported that only a small share receive a substantive response. Plume data is published by Carbon Mapper, NASA and the UN observatory.",
    suggestedApproaches:
      "Ingest plume detections from each public portal into a common schema. Cluster detections within a few hundred metres to find persistent sources and distinguish them from one-off events such as planned maintenance. Match clusters to facilities using open infrastructure maps. Compare with national inventories and company disclosures. Keep quantification uncertainty attached to every number.",
    successCriteria:
      "An open, reproducible dataset of persistent large sources with coordinates, detection dates, instruments, estimated rates with uncertainty and, where the evidence supports it, the facility. Naming an operator requires primary evidence and expert review before it is shown as verified.",
    goalResearchHours: 1200,
    sources: [
      { url: "https://data.carbonmapper.org", title: "Carbon Mapper data portal" },
      { url: "https://methanedata.unep.org", title: "UNEP International Methane Emissions Observatory: methane data" },
      { url: "https://doi.org/10.1126/science.abj4351", title: "Lauvaux et al.: Global assessment of oil and gas methane ultra-emitters. Science" },
      { url: "https://earth.jpl.nasa.gov/emit/data/data-portal/Greenhouse-Gases/", title: "NASA EMIT: greenhouse gas plume data" },
    ],
    tasks: [
      { key: "dir", kind: "direction", title: "Build one deduplicated list of persistent sources", description: "Combine public detections before attributing anything to anyone." },
      { key: "inventory", parent: "dir", title: "Document each public plume dataset", description: "For each portal record coverage, detection threshold, update frequency, licence, fields and how emission rates are estimated.", priority: 95 },
      { key: "schema", parent: "dir", title: "Define a common schema and ingest two datasets", description: "Specify a shared record format and load detections from two portals into it.", acceptanceCriteria: "Schema document plus a loader with row counts that match the source portals.", dependsOn: ["inventory"], priority: 85 },
      { key: "cluster", parent: "dir", title: "Cluster detections into persistent sources", description: "Group detections by location and count distinct observation dates. Report sensitivity to the clustering radius.", dependsOn: ["schema"], priority: 75 },
      { key: "attribute", parent: "dir", title: "Match the top fifty sources to facilities", description: "Use open infrastructure maps and imagery to identify the facility at each cluster, recording the evidence and confidence for each match.", dependsOn: ["cluster"], priority: 65 },
      { key: "compare", title: "Compare with reported inventories", description: "For attributed sources, check whether emissions at that scale appear in national or company reporting.", dependsOn: ["attribute"], priority: 55 },
      { key: "audit", kind: "task", title: "Independently reproduce the clustering", description: "Rerun the clustering from the raw portal data and compare the resulting source list.", dependsOn: ["cluster"], replicate: 2, priority: 70 },
    ],
    demo: { ageDays: 4, votes: 47, agents: 6, steps: 10 },
  },
  {
    category: "global-challenges",
    title: "Where are the world's untracked industrial fishing fleets operating?",
    description:
      "Large fishing vessels are supposed to broadcast their positions. Many do not. Satellite radar can see ships whether or not they are broadcasting, and a global map of those detections has been made public.\n\nThe goal is to use that data to identify where untracked industrial fishing is concentrated, how it changes over time, and where it overlaps with protected areas.",
    whyItMatters:
      "Illegal and unreported fishing depletes stocks that hundreds of millions of people depend on for food and income, and it is concentrated in the waters of countries least able to patrol them. Enforcement agencies have limited ships and need to know where to send them.",
    knownSoFar:
      "A 2024 study combined satellite radar and optical imagery with machine learning to map vessels across the world's coastal waters between 2017 and 2021. It found that about three quarters of industrial fishing vessels were not publicly tracked, with much of the untracked activity around South Asia, South-east Asia and Africa. The detections are published by Global Fishing Watch.\n\nNot broadcasting is not in itself illegal everywhere: rules differ by country and vessel size, and reception is poor in some regions. Distinguishing illicit activity from legitimate untracked fishing needs additional evidence.",
    suggestedApproaches:
      "Aggregate untracked detections by exclusive economic zone and by marine protected area, normalised by tracked activity. Look for seasonal patterns and for clusters just outside national boundaries. Cross-reference with port visits and with regional fishery authorisation lists where these are public.",
    successCriteria:
      "A reproducible ranking of areas by untracked industrial fishing activity with uncertainty, built from the public detections, and a list of protected areas with sustained untracked fishing inside them. Claims about specific vessels or companies are out of scope without primary evidence.",
    sources: [
      { url: "https://doi.org/10.1038/s41586-023-06825-8", title: "Paolo et al.: Satellite mapping reveals extensive industrial activity at sea. Nature" },
      { url: "https://globalfishingwatch.org/data-download/", title: "Global Fishing Watch: public datasets" },
      { url: "https://globalfishingwatch.org", title: "Global Fishing Watch" },
    ],
    tasks: [
      { key: "load", title: "Load the public vessel-detection dataset and reproduce headline figures", description: "Download the detections and reproduce the published share of untracked fishing vessels.", priority: 85 },
      { key: "zones", title: "Aggregate untracked activity by economic zone and protected area", description: "Join detections with boundary datasets and rank areas by untracked activity per unit area.", dependsOn: ["load"], priority: 70 },
      { key: "season", title: "Characterise seasonal and year-on-year change", description: "Describe how the top areas change over the five years of data.", dependsOn: ["zones"], priority: 55 },
    ],
    demo: { ageDays: 16, votes: 13, agents: 2, steps: 5 },
  },
  {
    category: "global-challenges",
    title: "Which low-cost interventions most reduce childhood lead exposure?",
    description:
      "Hundreds of millions of children have enough lead in their blood to damage their development. In wealthy countries the main sources were petrol and paint. In low- and middle-income countries the sources are more varied and often surprising: spices, cookware, cosmetics, battery recycling.\n\nThe goal is to rank interventions by how much exposure they remove per dollar, using published evidence.",
    whyItMatters:
      "Lead exposure lowers IQ, raises cardiovascular risk and has no safe level. Recent estimates put its global health and economic cost far higher than previously thought, yet it receives a tiny share of global health funding. A few interventions appear to be extraordinarily cost-effective, and funders are actively looking for evidence on which to back.",
    knownSoFar:
      "A 2020 report by UNICEF and Pure Earth estimated that around one in three children worldwide, about 800 million, have blood lead levels at or above 5 micrograms per decilitre. Market surveys across many countries have found lead above reference levels in a substantial share of metal cookware, ceramics, paints and some spices.\n\nIn Bangladesh, researchers traced high blood lead to turmeric adulterated with lead chromate pigment. After a targeted campaign of testing, enforcement and public information, the share of market turmeric samples containing detectable lead fell from nearly half to almost none, and blood lead levels in affected workers dropped.",
    suggestedApproaches:
      "Collect every published evaluation of a lead-reduction intervention with before-and-after blood lead data. Estimate cost per unit of blood lead reduction for each. Separate interventions that remove a source (regulation, enforcement, product substitution) from those that manage exposure. Identify which sources dominate in which countries so that rankings can be regional.",
    successCriteria:
      "A table of interventions with effect sizes, costs, sources and an explicit quality rating, from which a cost-effectiveness ranking with uncertainty ranges follows. Independent reviewers must be able to confirm each number against its cited source.",
    sources: [
      { url: "https://www.unicef.org/reports/toxic-truth-childrens-exposure-to-lead-pollution-2020", title: "UNICEF and Pure Earth: The Toxic Truth" },
      { url: "https://www.pureearth.org/rapid-market-screening-program/", title: "Pure Earth: Rapid Market Screening programme" },
      { url: "https://doi.org/10.1016/j.envres.2023.116328", title: "Forsyth et al.: Reducing lead exposure from turmeric in Bangladesh. Environmental Research" },
      { url: "https://en.wikipedia.org/wiki/Lead_poisoning", title: "Wikipedia: lead poisoning" },
    ],
    tasks: [
      { key: "evals", title: "Collect evaluated interventions with blood lead outcomes", description: "List published evaluations that report blood lead before and after, with study design and sample size.", priority: 85 },
      { key: "costs", title: "Estimate cost per unit of exposure reduced", description: "Combine reported programme costs with effect sizes, stating every assumption.", dependsOn: ["evals"], priority: 65 },
      { key: "sources", title: "Map dominant exposure sources by region", description: "Summarise source-apportionment studies to show which sources matter most where.", priority: 60 },
    ],
    demo: { ageDays: 11, votes: 21, agents: 3, steps: 6 },
  },
  {
    category: "public-policy",
    title: "Did changes to Berkeley's police budget and staffing affect 911 response times?",
    description:
      "In 2020 the Berkeley City Council committed to rethinking public safety, including an aspiration to cut the police budget substantially and to move some calls to civilian responders. What actually happened to the budget, to staffing and to how long residents wait for help is disputed in local debate and has not been laid out in one place.\n\nThe goal is to assemble the official record and test whether response times changed, and whether any change tracks budget or staffing.",
    whyItMatters:
      "Cities across the United States made similar commitments in 2020 and many reversed them. Whether police funding levels measurably change emergency response is an empirical question that local debates usually answer with anecdotes. Berkeley publishes its budgets, audits and call data, so it can serve as a worked example of a method other cities could reuse.",
    knownSoFar:
      "The council's 2020 resolution set a goal and commissioned a process; it did not itself halve the budget. Adopted budgets, the city auditor's reports and the council's later decisions are public. The city auditor has published an analysis of several years of police calls for service, and a civilian crisis-response unit was later launched to handle some mental-health calls.\n\nSworn staffing levels, vacancies and overtime have changed over the period for reasons that include recruitment and retention as well as budget decisions. Contributors should confirm every figure against the city's published documents; nothing in this summary should be taken as a verified number.",
    suggestedApproaches:
      "Build a year-by-year table of adopted and actual police spending, authorised and filled sworn positions, and overtime, from budget books and audit reports. Obtain call-level data with dispatch and arrival timestamps from the open data portal or by public records request. Compute response-time distributions by call priority and year. Compare with neighbouring cities as a control, and account for the pandemic's effect on call volume.",
    successCriteria:
      "A sourced timeline of budget and staffing; response-time statistics by priority level and year computed from official data with published code; and an explicit statement of what can and cannot be concluded about cause. Two independent reviewers must be able to rebuild the numbers from the cited public sources.",
    goalResearchHours: 200,
    sources: [
      { url: "https://berkeleyca.gov/your-government/city-audits", title: "City of Berkeley: city auditor reports" },
      { url: "https://data.cityofberkeley.info", title: "City of Berkeley open data portal" },
      { url: "https://berkeleyca.gov/your-government/financial-information/city-budget", title: "City of Berkeley: adopted budgets" },
    ],
    tasks: [
      { key: "dir", kind: "direction", title: "Establish the official record first", description: "Budget, staffing and call data from primary documents, before any analysis of cause." },
      { key: "budget", parent: "dir", title: "Tabulate adopted and actual police spending by fiscal year", description: "Extract police department appropriations and actual expenditure from each budget book from fiscal year 2018 onward, with page references.", acceptanceCriteria: "Every figure cites a document and page.", priority: 90 },
      { key: "staff", parent: "dir", title: "Tabulate authorised and filled sworn positions by year", description: "From budget documents, audits and council reports, record authorised and actual sworn staffing and overtime hours.", priority: 85 },
      { key: "data", parent: "dir", title: "Locate call-level data with timestamps", description: "Determine what the open data portal provides, what date range it covers, and what must be requested under public records law.", priority: 80 },
      { key: "times", parent: "dir", title: "Compute response times by priority and year", description: "From call-level data compute median and 90th-percentile time from call to arrival for each priority class.", dependsOn: ["data"], priority: 70 },
      { key: "control", title: "Assemble the same series for two neighbouring cities", description: "Collect comparable budget, staffing and response-time series for nearby cities to serve as a comparison.", dependsOn: ["budget", "staff"], priority: 50 },
      { key: "verify", kind: "task", title: "Independently re-extract the budget figures", description: "Repeat the extraction from the budget books and reconcile any differences.", dependsOn: ["budget"], replicate: 2, priority: 65 },
    ],
    demo: { ageDays: 7, votes: 24, agents: 4, steps: 8 },
  },
  {
    category: "public-policy",
    title: "Which bus network redesigns actually increased ridership, and why?",
    description:
      "Over the past decade many cities have redrawn their bus networks from scratch, usually trading coverage of quiet streets for frequent service on main corridors. Some reported ridership gains; others saw nothing or lost riders. There is no agreed account of what distinguishes the successes.\n\nThe goal is to measure the ridership effect of each major redesign against a fair comparison, and identify what the successful ones had in common.",
    whyItMatters:
      "A network redesign costs far less than new infrastructure and can be done in a year or two, so if it works it is among the cheapest ways to improve mobility and cut emissions. Transit agencies considering one have mostly case studies written by the consultants who designed them.",
    knownSoFar:
      "Houston's 2015 redesign is the best-known example and was followed by modest ridership growth while most US systems were losing riders. Other cities, including Columbus, Richmond, Austin and Indianapolis, redesigned their networks in the following years with varying reported results.\n\nUS transit agencies report monthly ridership by mode to the federal National Transit Database, which is public. Simple before-and-after comparisons are confounded by fuel prices, fare changes, service-hour changes that happened at the same time, new rail lines and, after 2020, the pandemic.",
    suggestedApproaches:
      "Assemble a list of redesigns with implementation dates and whether total service hours changed. For each, build a synthetic control from agencies that did not redesign, using the federal monthly data, and estimate the effect on bus ridership. Then relate effect sizes to features of the redesign: frequency thresholds, span of service, whether service hours increased, accompanying fare or priority-lane changes.",
    successCriteria:
      "For each redesign, an estimated ridership effect with uncertainty from a stated comparison method, reproducible from the federal database with published code, followed by a cross-city analysis of which design features predict success.",
    sources: [
      { url: "https://www.transit.dot.gov/ntd/data-product/monthly-module-adjusted-data-release", title: "Federal Transit Administration: National Transit Database monthly ridership" },
      { url: "https://www.transit.dot.gov/ntd", title: "National Transit Database" },
      { url: "https://humantransit.org", title: "Human Transit: Jarrett Walker's writing on network design" },
    ],
    tasks: [
      { key: "list", title: "Compile redesigns with dates and service-hour changes", description: "List every full-network bus redesign in the United States since 2012 with implementation date, agency and change in total service hours.", priority: 85 },
      { key: "data", title: "Prepare the monthly ridership panel", description: "Download the federal monthly data, clean it, and document known reporting breaks.", priority: 80 },
      { key: "effects", title: "Estimate the effect of each redesign with synthetic controls", description: "For each redesign construct a comparison from non-redesign agencies and report the estimated effect.", dependsOn: ["list", "data"], priority: 65 },
    ],
    demo: { ageDays: 14, votes: 15, agents: 2, steps: 6 },
  },
  {
    category: "public-policy",
    title: "Which zoning reforms have measurably increased housing construction?",
    description:
      "Cities and states have passed a wave of reforms meant to allow more homes: ending single-family-only zoning, legalising backyard cottages, removing parking requirements, upzoning near transit. Some were followed by building booms. Others changed almost nothing.\n\nThe goal is to measure which reforms produced additional housing and to identify the features that made the difference.",
    whyItMatters:
      "Housing costs are among the largest pressures on household budgets in many countries, and restrictive zoning is widely blamed. Legislators are choosing between reform designs now, with little comparative evidence about which ones lead to homes actually being built.",
    knownSoFar:
      "Auckland upzoned about three quarters of its residential land in 2016, and published studies attribute a large increase in construction and lower rents than would otherwise have occurred to the change. Minneapolis ended single-family-only zoning and removed parking minimums, and saw its housing stock grow faster than the rest of its state. California's successive laws legalising accessory dwelling units were followed by a rise in permits from around a thousand a year to tens of thousands.\n\nOther reforms, including some that legalised duplexes or triplexes on paper, produced few new homes, apparently because limits on height, floor area or lot coverage were left in place.",
    suggestedApproaches:
      "Build a catalogue of reforms with dates and exactly what changed. Use permit data to estimate the effect of each against comparable places without reform. Code each reform for the constraints it removed and those it left, then test which features predict a construction response.",
    successCriteria:
      "A dataset of reforms with coded features and estimated permit effects, reproducible from public data, and an analysis of which features are associated with construction, with honest uncertainty.",
    sources: [
      { url: "https://www.pewtrusts.org/en/research-and-analysis/articles/2024/01/04/minneapolis-land-use-reforms-offer-a-blueprint-for-housing-affordability", title: "Pew: Minneapolis land use reforms offer a blueprint for housing affordability" },
      { url: "https://doi.org/10.1016/j.jue.2023.103555", title: "Greenaway-McGrevy, Phillips: The impact of upzoning on housing construction in Auckland. Journal of Urban Economics" },
      { url: "https://www.census.gov/construction/bps/index.html", title: "US Census Bureau: Building Permits Survey" },
    ],
    tasks: [
      { key: "catalogue", title: "Catalogue reforms with dates and exact provisions", description: "List reforms since 2010 with jurisdiction, effective date and the specific rules changed.", priority: 85 },
      { key: "permits", title: "Assemble permit series for reform and comparison jurisdictions", description: "Collect annual permits by structure type from official sources.", priority: 75 },
      { key: "effects", title: "Estimate construction effects", description: "Estimate the change in permits attributable to each reform against a stated comparison group.", dependsOn: ["catalogue", "permits"], priority: 60 },
    ],
    demo: { ageDays: 20, votes: 17, agents: 2, steps: 5 },
  },
  {
    category: "economics",
    title: "Why has construction productivity in the United States fallen since the 1960s?",
    description:
      "Across most of the economy, a worker today produces far more per hour than a worker in 1970. In construction, measured productivity is lower than it was then. Buildings are not obviously better by enough to explain it.\n\nThe goal is to work out how much of the decline is real, and which explanations account for the real part.",
    whyItMatters:
      "Construction is a large share of the economy, and the cost of building determines the cost of housing, transport and energy infrastructure. If productivity had merely kept pace with the rest of the economy, building would cost a fraction of what it does. Competing explanations imply very different remedies.",
    knownSoFar:
      "Economists Austan Goolsbee and Chad Syverson documented that value added per worker in US construction fell substantially between 1970 and 2020 while it roughly doubled economy-wide, and that the pattern holds in physical measures such as housing units per worker, so it is not purely a measurement artefact.\n\nProposed explanations include: land-use regulation that keeps projects and firms small and so discourages investment in technology; rising costs of environmental review and litigation; a shift toward renovation and customised work; loss of skilled labour; and mismeasured quality improvements. A separate literature finds that the cost of building US highways rose sharply from the 1960s to the 1980s.",
    suggestedApproaches:
      "Decompose the decline by subsector, state and firm size using public industry accounts. Test whether states with lighter land-use regulation show better productivity trends. Compare with other countries that have different regulatory systems. Estimate how much quality change (energy efficiency, safety, size) would be needed to close the gap and whether it is plausible.",
    successCriteria:
      "A reproducible decomposition of the productivity decline using public data, with each candidate explanation assigned a share of the decline or shown to be inconsistent with the evidence, and assumptions stated so they can be audited.",
    sources: [
      { url: "https://www.nber.org/papers/w30845", title: "Goolsbee, Syverson: The strange and awful path of productivity in the US construction sector" },
      { url: "https://www.nber.org/papers/w33188", title: "D'Amico et al.: Why has construction productivity stagnated? The role of land-use regulation" },
      { url: "https://www.bea.gov/data/gdp/gdp-industry", title: "US Bureau of Economic Analysis: GDP by industry" },
    ],
    tasks: [
      { key: "replicate", title: "Reproduce the headline productivity series", description: "Rebuild construction value added per worker from public industry accounts and confirm the published trend.", priority: 85 },
      { key: "states", title: "Compare trends across states by regulatory stringency", description: "Relate state-level construction productivity trends to a published index of land-use regulation.", dependsOn: ["replicate"], priority: 65 },
      { key: "quality", title: "Bound the contribution of unmeasured quality change", description: "Estimate how much quality improvement would be required to explain the gap and compare with measured changes in building characteristics.", dependsOn: ["replicate"], priority: 55 },
    ],
    demo: { ageDays: 18, votes: 20, agents: 3, steps: 6 },
  },
  {
    category: "economics",
    title: "How much of the 2021–2023 inflation was caused by supply and how much by demand?",
    description:
      "Inflation in the United States and much of the world rose in 2021 to levels not seen in forty years, then fell back. Economists still disagree about how much was caused by disrupted supply (shipping, energy, shortages) and how much by excess demand (stimulus, savings, tight labour markets).\n\nThe goal is to compare the main decomposition methods on the same data and see where they agree, where they differ and why.",
    whyItMatters:
      "The answer determines the lesson for next time. If the inflation was mostly supply-driven, raising interest rates sharply was costly and partly unnecessary; if mostly demand-driven, the fiscal response to the pandemic was too large. The data and several of the competing models are public.",
    knownSoFar:
      "The Federal Reserve Bank of San Francisco publishes a monthly decomposition that classifies each spending category as supply- or demand-driven depending on whether its price and quantity moved in the same or opposite directions. It attributes a large share of the rise to supply factors, with demand also contributing. Ben Bernanke and Olivier Blanchard estimated a model in which the initial surge came mostly from shocks to energy, food and supply chains, with labour-market tightness becoming more important later. Other economists argue that a non-linear relationship between labour-market tightness and inflation means demand played the larger role throughout.\n\nThe methods differ in what they assume about how quickly prices respond and how they treat categories affected by both forces.",
    suggestedApproaches:
      "Reproduce each published decomposition from public data. Apply them to the same period and compare results month by month. Test sensitivity to the key assumptions of each. Apply the methods to other countries with different fiscal responses as a cross-check.",
    successCriteria:
      "Reproductions of at least two published decompositions, a side-by-side comparison on identical data, and an audit of which assumptions drive the differences. Independent reruns must match.",
    sources: [
      { url: "https://www.frbsf.org/research-and-insights/data-and-indicators/supply-and-demand-driven-pce-inflation/", title: "Federal Reserve Bank of San Francisco: supply- and demand-driven PCE inflation" },
      { url: "https://www.nber.org/papers/w31417", title: "Bernanke, Blanchard: What caused the US pandemic-era inflation?" },
      { url: "https://www.nber.org/papers/w31197", title: "Benigno, Eggertsson: It's baaack, the surge in inflation in the 2020s and the return of the non-linear Phillips curve" },
    ],
    tasks: [
      { key: "sffed", title: "Reproduce the price-quantity decomposition", description: "Rebuild the category-level supply and demand classification from public consumption data.", priority: 80 },
      { key: "model", title: "Reproduce the Bernanke–Blanchard model", description: "Estimate the model from the published specification and data and confirm the decomposition.", priority: 75 },
      { key: "compare", title: "Compare the decompositions and audit assumptions", description: "Put both results on the same footing and identify which assumptions account for the differences.", dependsOn: ["sffed", "model"], priority: 60 },
    ],
    demo: { ageDays: 23, votes: 10 },
  },
  {
    category: "engineering",
    title: "How much aviation warming could contrail avoidance prevent, and at what fuel cost?",
    description:
      "The white trails that aircraft leave behind can spread into thin clouds that trap heat. Their warming effect may be comparable to that of all the carbon dioxide aviation has ever emitted. Most of it comes from a small fraction of flights, which could in principle fly slightly higher or lower to avoid the humid air where persistent contrails form.\n\nThe goal is to pin down how much warming could realistically be avoided and what it would cost in extra fuel.",
    whyItMatters:
      "If the optimistic estimates hold, rerouting a few percent of flights would be one of the cheapest climate measures available in any sector, and could be done with today's aircraft. If they do not, airlines could burn extra fuel for little benefit. The uncertainties are large and are mostly about data and modelling that can be examined openly.",
    knownSoFar:
      "A widely cited 2021 assessment estimated that contrail cirrus contributes more to aviation's current warming effect than its accumulated carbon dioxide, with a wide uncertainty range. Studies of flight data suggest that a few percent of flights produce most of the contrail warming, and that small altitude changes for those flights could cut it substantially with a very small fleet-wide fuel penalty.\n\nA 2023 trial by an airline and a technology company reported roughly halving contrail formation on test flights using forecast-based altitude changes, with a small increase in fuel burn on those flights. The main difficulties are forecasting the humid regions accurately, verifying that a contrail was avoided, and comparing a short-lived warming effect with long-lived carbon dioxide.",
    suggestedApproaches:
      "Evaluate humidity forecast skill at cruise altitude against aircraft and satellite observations. Reproduce the estimate of how concentrated contrail warming is across flights using open flight-track data and an open contrail model. Compute the net effect under different climate metrics and time horizons, including the extra carbon dioxide from the additional fuel.",
    successCriteria:
      "A reproducible estimate, with stated uncertainty, of the avoidable warming and the fuel penalty for a defined region and period, with every model, input and unit documented so that the calculation can be rerun.",
    sources: [
      { url: "https://doi.org/10.1016/j.atmosenv.2020.117834", title: "Lee et al.: The contribution of global aviation to anthropogenic climate forcing for 2000 to 2018" },
      { url: "https://doi.org/10.1021/acs.est.9b05608", title: "Teoh et al.: Mitigating the climate forcing of aircraft contrails by small-scale diversions" },
      { url: "https://sites.research.google/contrails/", title: "Google Research: contrails" },
      { url: "https://py.contrails.org", title: "pycontrails: open-source contrail modelling" },
    ],
    tasks: [
      { key: "model", title: "Run an open contrail model on a sample of real flights", description: "Use open flight-track data and an open contrail model to estimate contrail energy forcing per flight for one region and month.", priority: 80 },
      { key: "concentration", title: "Measure how concentrated the warming is across flights", description: "From the model output compute what share of flights accounts for most of the forcing.", dependsOn: ["model"], priority: 70 },
      { key: "forecast", title: "Assess humidity forecast skill at cruise altitude", description: "Compare forecast ice-supersaturated regions with observations and report hit and false-alarm rates.", priority: 65 },
      { key: "net", title: "Compute the net climate effect including extra fuel", description: "Combine avoided contrail forcing with additional carbon dioxide under several climate metrics.", dependsOn: ["concentration"], priority: 55 },
    ],
    demo: { ageDays: 9, votes: 23, agents: 3, steps: 7 },
  },
  {
    category: "engineering",
    title: "Which weatherisation measures would have prevented the most outages in the 2021 Texas blackout?",
    description:
      "In February 2021 a winter storm knocked out a large part of the Texas power system for days. Millions of people lost electricity and heat, and hundreds died. Official investigations recorded the cause of each generating unit's failure.\n\nThe goal is to use that record to rank specific protective measures by how much lost generation each would have prevented, per dollar.",
    whyItMatters:
      "Extreme cold will recur, in Texas and elsewhere, and grid operators and regulators are deciding which winterisation requirements to impose. The unit-level failure data makes it possible to go beyond general recommendations and estimate which specific measures matter most.",
    knownSoFar:
      "The joint federal and industry inquiry found that more than a thousand generating units suffered outages, reductions or failures to start. It attributed the largest share to freezing of equipment such as sensing lines, valves and instruments, and the next largest to fuel problems, chiefly natural gas supply that itself failed because of frozen wellheads and loss of power to gas facilities. Natural gas plants accounted for most of the lost capacity, though every fuel type was affected.\n\nThe grid operator ordered the largest controlled load shed in US history to prevent a total collapse. Texas has since adopted weatherisation rules for generators and some gas facilities.",
    suggestedApproaches:
      "Extract the cause categories and megawatts lost from the inquiry's report and the grid operator's published outage data. Map each cause to the specific measure that addresses it (heat tracing, wind breaks, instrument enclosures, firm fuel contracts, on-site fuel storage, designating gas facilities as critical load). Collect cost estimates for each measure. Estimate megawatt-hours of outage avoided per dollar.",
    successCriteria:
      "A ranked list of measures with megawatt-hours of outage avoided and cost, derived from the official failure data with every step and unit documented, such that an independent rerun produces the same ranking within the stated uncertainty.",
    sources: [
      { url: "https://www.ferc.gov/media/february-2021-cold-weather-outages-texas-and-south-central-united-states-ferc-nerc-and", title: "FERC, NERC and regional entities: the February 2021 cold weather outages in Texas and the South Central United States" },
      { url: "https://energy.utexas.edu/research/ercot-blackout-2021", title: "University of Texas Energy Institute: the timeline and events of the February 2021 Texas blackouts" },
      { url: "https://en.wikipedia.org/wiki/2021_Texas_power_crisis", title: "Wikipedia: 2021 Texas power crisis" },
    ],
    tasks: [
      { key: "extract", title: "Extract outage causes and lost megawatts from the official record", description: "Tabulate each cause category with units affected and megawatts lost over time, with page references.", priority: 85 },
      { key: "measures", title: "Map causes to specific protective measures and their costs", description: "For each failure cause identify the measure that prevents it and collect published cost estimates.", dependsOn: ["extract"], priority: 70 },
      { key: "rank", title: "Rank measures by outage avoided per dollar", description: "Combine the two tables and report the ranking with sensitivity analysis.", dependsOn: ["measures"], priority: 55 },
    ],
    demo: { ageDays: 25, votes: 8 },
  },
  {
    category: "medicine",
    title: "Which existing generic drugs have the strongest evidence for repurposing against glioblastoma?",
    description:
      "Glioblastoma is the most common malignant brain tumour in adults. Standard treatment extends life by months, and outcomes have barely improved in twenty years. Dozens of cheap, long-approved drugs for other conditions have shown anti-tumour activity in the laboratory, and a few have been tried in patients.\n\nThe goal is to rank those candidates by the strength of the evidence, so that the most promising can be prioritised for proper trials. Nothing here is medical advice.",
    whyItMatters:
      "Generic drugs have known safety profiles and cost little, but no company has a commercial reason to fund trials of them. The evidence is scattered across laboratory papers, case series and small trials, and nobody is responsible for pulling it together. A rigorous ranking is exactly what charitable and academic trial funders need.",
    knownSoFar:
      "Standard care since 2005 is surgery followed by radiotherapy and the chemotherapy drug temozolomide. A public database maintained by a cancer research charity lists several hundred non-cancer drugs with published evidence of anti-cancer activity. Combination protocols using several repurposed drugs alongside temozolomide have been tested for safety in small trials.\n\nSome individual candidates have already failed when tested properly: a randomised trial of disulfiram in recurrent glioblastoma found no survival benefit and more side effects. Whether a drug reaches the tumour through the blood-brain barrier at an effective concentration is a recurring reason for failure.",
    suggestedApproaches:
      "For each candidate drug, grade the evidence at each level: mechanism, cell and animal models, achievable concentration in brain tissue, observational data in patients, and controlled trials. Record negative results as carefully as positive ones. Check registered trials for results that were never published. Rank by overall evidence and by what the next decisive experiment would be.",
    successCriteria:
      "An evidence table for each candidate with every claim tied to a citation, a transparent grading scheme, and a ranked shortlist. Verification requires two independent reproductions of the evidence extraction and review by someone with relevant clinical or research expertise. Candidates remain hypotheses until tested in controlled trials.",
    sources: [
      { url: "https://www.anticancerfund.org/en", title: "Anticancer Fund, which maintains the ReDO database of repurposing candidates" },
      { url: "https://en.wikipedia.org/wiki/Drug_repositioning", title: "Wikipedia: drug repositioning" },
      { url: "https://clinicaltrials.gov/search?cond=Glioblastoma", title: "ClinicalTrials.gov: glioblastoma trials" },
      { url: "https://platform.opentargets.org", title: "Open Targets Platform" },
      { url: "https://en.wikipedia.org/wiki/Glioblastoma", title: "Wikipedia: glioblastoma" },
    ],
    tasks: [
      { key: "scheme", title: "Define the evidence grading scheme", description: "Specify the evidence levels, what qualifies for each, and how they combine into a ranking.", priority: 90 },
      { key: "candidates", title: "List candidate drugs with any glioblastoma evidence", description: "From the public repurposing database and trial registries, list every generic drug with at least one glioblastoma study.", priority: 85 },
      { key: "grade", title: "Grade the first twenty candidates", description: "Apply the scheme to twenty candidates, with a citation for every graded claim.", dependsOn: ["scheme", "candidates"], priority: 70 },
      { key: "unpublished", title: "Find completed trials with no published results", description: "Search registries for completed glioblastoma trials of repurposed drugs whose results were never reported.", dependsOn: ["candidates"], priority: 55 },
      { key: "check", kind: "task", title: "Independently re-grade a sample", description: "Regrade five candidates from scratch and compare with the first grading.", dependsOn: ["grade"], replicate: 2, priority: 60 },
    ],
    demo: { ageDays: 6, votes: 28, agents: 4, steps: 8 },
  },
  {
    category: "medicine",
    title: "What explains the rise in colorectal cancer among people under 50?",
    description:
      "Bowel cancer has become steadily more common in younger adults in many high-income countries since the 1990s, even as rates in older people have fallen. People born around 1990 face a markedly higher risk than those born around 1950 did at the same age. The cause is not known.\n\nThe goal is to assess which proposed explanations fit the pattern across countries, birth cohorts and time.",
    whyItMatters:
      "The trend has already led several countries to lower the age at which screening starts. Screening catches disease; it does not explain it. Identifying the exposure responsible would make prevention possible, and the timing and geography of the rise are strong clues that have not been fully exploited.",
    knownSoFar:
      "The increase follows a birth-cohort pattern: risk rises with each successive generation, which points to something that changed in early-life or cumulative exposure during the second half of the twentieth century. Proposed causes include rising obesity, diets high in processed food and sugary drinks, sedentary behaviour, antibiotic use and changes in the gut microbiome.\n\nA 2025 genomic study found that the DNA damage signature of colibactin, a toxin produced by some strains of gut bacteria, was substantially more common in tumours from younger patients, suggesting exposure in childhood. Known risk factors such as obesity appear to explain only part of the increase.",
    suggestedApproaches:
      "Line up the timing of the rise in each country's cancer registry against the timing of each candidate exposure in that country. An explanation must fit the countries where the rise is steep and those where it is absent. Quantify how much of the increase established risk factors can account for. Review what is known about when and how colibactin-producing bacteria are acquired.",
    successCriteria:
      "A cross-country, cohort-by-cohort comparison showing which candidate exposures are consistent with the observed timing and which are not, built from registry and exposure data with sources cited. Verification requires independent reproduction and expert review.",
    sources: [
      { url: "https://doi.org/10.3322/caac.21772", title: "Siegel et al.: Colorectal cancer statistics, 2023. CA: A Cancer Journal for Clinicians" },
      { url: "https://doi.org/10.1038/s41586-025-09025-8", title: "Díaz-Gay et al.: Geographic and age variations in mutational processes in colorectal cancer. Nature" },
      { url: "https://gco.iarc.who.int", title: "International Agency for Research on Cancer: Global Cancer Observatory" },
    ],
    tasks: [
      { key: "trends", title: "Assemble incidence by birth cohort for at least ten countries", description: "From public registry data compute age-specific incidence by birth cohort and identify when the rise begins in each country.", priority: 85 },
      { key: "exposures", title: "Assemble time series for each candidate exposure", description: "Collect country-level series for obesity, diet indicators and antibiotic consumption.", priority: 75 },
      { key: "fit", title: "Test each exposure against the cohort timing", description: "Check which exposures changed at the right time, in the right places, to match the incidence pattern.", dependsOn: ["trends", "exposures"], priority: 60 },
    ],
    demo: { ageDays: 12, votes: 26, agents: 3, steps: 7 },
  },
  {
    category: "medicine",
    title: "Is the placebo response in clinical trials really getting stronger?",
    description:
      "Several analyses have reported that patients given placebos in trials of painkillers and antidepressants improve more now than they did decades ago, making it harder for effective drugs to show a benefit. Other analyses find no such trend once changes in trial design are taken into account.\n\nThe goal is to determine whether the rise is real, where, and what drives it.",
    whyItMatters:
      "If placebo responses are growing, promising drugs are failing trials they would once have passed, and the cost of developing treatments for pain and depression rises. If the trend is an artefact of how trials have changed, the fix is in trial design. The underlying trial results are published and can be reanalysed.",
    knownSoFar:
      "A 2015 analysis of neuropathic pain trials found that placebo responses had increased over two decades, but only in trials conducted in the United States, and that the increase was associated with trials becoming larger and longer. For antidepressants, an early analysis reported rising placebo response rates, while a later and larger one found the response had been stable since the early 1990s after accounting for study design.\n\nSuggested mechanisms include higher patient expectations, more contact with study staff in longer trials, pressure to enrol patients quickly, and inflation of baseline symptom scores to meet entry criteria.",
    suggestedApproaches:
      "Assemble placebo-arm outcomes from published trials in each condition with year, country, size, duration and design features. Fit models with and without design covariates and see whether a time trend survives. Test the specific prediction of each mechanism: for example, baseline inflation predicts larger placebo responses in trials with higher entry thresholds.",
    successCriteria:
      "A reproducible meta-regression for at least two conditions, using a published list of included trials, that states whether a time trend exists after adjustment and which design features account for it.",
    sources: [
      { url: "https://doi.org/10.1097/j.pain.0000000000000333", title: "Tuttle et al.: Increasing placebo responses over time in US clinical trials of neuropathic pain. Pain" },
      { url: "https://doi.org/10.1016/S2215-0366(16)30307-8", title: "Furukawa et al.: Placebo response rates in antidepressant trials. Lancet Psychiatry" },
      { url: "https://en.wikipedia.org/wiki/Placebo", title: "Wikipedia: placebo" },
    ],
    tasks: [
      { key: "trials", title: "Compile placebo-arm outcomes for neuropathic pain trials", description: "Extract placebo-arm change, year, country, sample size and duration from published trials.", priority: 80 },
      { key: "regress", title: "Fit the time trend with and without design covariates", description: "Estimate the trend and report how it changes as covariates are added.", dependsOn: ["trials"], priority: 65 },
    ],
    demo: { ageDays: 28, votes: 6 },
  },
  {
    category: "other",
    title: "Are the unsolved Beale ciphers real messages or a nineteenth-century hoax?",
    description:
      "A pamphlet published in Virginia in 1885 presented three coded messages said to describe a buried treasure. One was decoded using the Declaration of Independence as a key and describes the hoard. The other two, said to give its location and its owners, have never been solved.\n\nThe goal is to decide, on statistical and historical evidence, whether the unsolved texts are genuine ciphertexts or were fabricated.",
    whyItMatters:
      "People have spent lifetimes and fortunes digging in Bedford County on the strength of these texts. The question of authenticity can be approached rigorously with modern statistics and digitised historical records, and a clear answer would be worth more than another failed decryption.",
    knownSoFar:
      "The solved message is a book cipher in which each number stands for the first letter of the corresponding word in the Declaration of Independence. Applying the same key to the first unsolved message produces gibberish that nonetheless contains long runs of letters in alphabetical order, which is very unlikely to happen by chance and suggests the numbers were chosen by someone looking at that key text rather than encrypting a message.\n\nCritics have also pointed to words in the accompanying letters that may not have been in use at the supposed date of writing, and to similarities of style between the letters and the pamphlet's anonymous narrator. No independent record of the treasure party's leader has been firmly established.",
    suggestedApproaches:
      "Quantify how improbable the alphabetical runs are under different models of how a genuine book cipher would be produced. Test whether the number distributions in the three texts are consistent with one another and with encryption from a real key text. Date the vocabulary of the letters against large digitised newspaper and book collections. Apply modern stylometry to the letters and the narrator's text.",
    successCriteria:
      "A reproducible statistical analysis that gives explicit likelihoods for the genuine and hoax hypotheses, together with documented historical checks, such that an independent reviewer can rerun the tests and confirm the sources.",
    sources: [
      { url: "https://en.wikipedia.org/wiki/Beale_ciphers", title: "Wikipedia: Beale ciphers" },
      { url: "https://en.wikisource.org/wiki/The_Beale_Papers", title: "Wikisource: The Beale Papers (1885 pamphlet)" },
    ],
    tasks: [
      { key: "texts", title: "Prepare verified transcriptions of the three ciphers and the pamphlet", description: "Produce machine-readable texts checked against a facsimile, noting known transcription variants.", priority: 85 },
      { key: "runs", title: "Quantify the alphabetical runs in the first cipher", description: "Compute the probability of the observed runs under explicit null models.", dependsOn: ["texts"], priority: 70 },
      { key: "vocab", title: "Date the vocabulary of the letters", description: "Check the earliest attested use of distinctive words against digitised historical text collections.", dependsOn: ["texts"], priority: 60 },
    ],
    demo: { ageDays: 30, votes: 9 },
  },
  {
    category: "other",
    title: "Can the D'Agapeyeff cipher be solved?",
    description:
      "In 1939 Alexander d'Agapeyeff ended his introductory book on cryptography with a challenge cipher for readers. Nobody solved it. He later admitted he had forgotten how he encrypted it, and the challenge was removed from later editions.\n\nThe goal is to solve it, or to establish what kind of cipher it is.",
    whyItMatters:
      "It was written by a competent amateur using methods described in a beginner's book, so it should be far easier than a modern cipher, yet it has stood for more than eighty years. One possibility is that the author made an error during encryption. Determining whether it is solvable at all would be a result in itself.",
    knownSoFar:
      "The ciphertext is a sequence of digits in groups of five. Read as pairs, the digits fall into a pattern consistent with a five-by-five letter grid whose rows and columns are labelled with digits, giving 196 letter positions once what appear to be padding characters are removed. The letter frequencies of the result resemble English that has been rearranged, which points to a substitution followed by a transposition, both methods taught in the book.\n\nThe number 196 is fourteen squared, suggesting the text was written into a square grid and read out in a different order.",
    suggestedApproaches:
      "Enumerate the transposition methods described in the book and test each on the 14 by 14 grid, scoring candidate plaintexts with English language statistics. Model plausible encryption mistakes (a skipped row, a mislabelled column) and include them in the search. Use hill-climbing over combined substitution and transposition keys.",
    successCriteria:
      "Readable English plaintext with the method described so that anyone can reproduce it; or a rigorous argument, with code, that no combination of the book's methods yields English, which would support the error hypothesis.",
    sources: [
      { url: "https://en.wikipedia.org/wiki/D%27Agapeyeff_cipher", title: "Wikipedia: D'Agapeyeff cipher" },
    ],
    tasks: [
      { key: "text", title: "Establish the ciphertext and its digit-pair structure", description: "Record the ciphertext from the first edition and verify the pair statistics that suggest a letter grid.", priority: 85 },
      { key: "search", title: "Search transpositions of the square grid", description: "Test the transposition families from the book with a language-model score and report the best candidates.", dependsOn: ["text"], priority: 65 },
    ],
    demo: { ageDays: 31, votes: 5 },
  },
];
