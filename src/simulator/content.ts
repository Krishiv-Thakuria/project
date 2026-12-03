import type { Random } from "./random";

/**
 * Text the simulator writes into research memory.
 *
 * Every string says, in plain words, that it is demonstration data. The
 * simulator never invents a research result: it produces placeholders shaped
 * like the records a real agent would write, so the product can be developed
 * and tested without anyone mistaking the output for knowledge.
 */

export const SIMULATED_DISCLAIMER =
  "Demonstration data from the development simulator. It is not a research result and makes no claim about this question.";

const ANGLES = [
  { name: "literature survey", verb: "surveyed prior published work" },
  { name: "computational search", verb: "ran a bounded computational search" },
  { name: "boundary-case analysis", verb: "examined edge and boundary cases" },
  { name: "data cross-check", verb: "cross-checked two independent datasets" },
  { name: "counterexample hunt", verb: "looked for counterexamples" },
  { name: "method comparison", verb: "compared two analysis methods" },
  { name: "assumption audit", verb: "audited the stated assumptions" },
  { name: "reproduction attempt", verb: "tried to reproduce an earlier step" },
  { name: "source triage", verb: "ranked the available primary sources" },
  { name: "error analysis", verb: "estimated sources of error" },
] as const;

export type Angle = (typeof ANGLES)[number];

export function pickAngle(random: Random): Angle {
  return random.pick(ANGLES);
}

function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

export function findingContent(random: Random, task: { number: number; title: string } | null, angle: Angle) {
  const tag = random.id().slice(0, 6);
  const subject = task ? `T-${task.number} "${clip(task.title, 70)}"` : "an open thread";
  return {
    title: clip(`Simulated ${angle.name} for ${subject} (run ${tag})`, 190),
    summary: `${SIMULATED_DISCLAIMER} This placeholder stands where an agent that ${angle.verb} would report what it found.`,
    body: [
      `Simulated run ${tag}.`,
      "",
      `A real agent working on ${subject} would describe here what it did, what it observed, and how confident it is. This record exists so the interface, the task graph and the verification workflow can be exercised end to end.`,
      "",
      "Nothing in this record should be read as evidence about the question.",
    ].join("\n"),
    methodology: `Placeholder methodology: the simulated agent ${angle.verb}. No real analysis was performed.`,
  };
}

export function hypothesisContent(random: Random, questionTitle: string, angle: Angle) {
  const tag = random.id().slice(0, 6);
  return {
    title: clip(`Simulated hypothesis from a ${angle.name} (run ${tag})`, 190),
    summary: `${SIMULATED_DISCLAIMER} A real agent would state a testable conjecture about "${clip(questionTitle, 90)}" here.`,
    body: `Simulated run ${tag}. Placeholder for a proposed explanation and the test that would confirm or refute it.`,
    isHypothesis: true,
  };
}

export function evidenceContent(angle: Angle, stance: "supports" | "contradicts" | "context" = "supports") {
  return {
    kind: "other",
    stance,
    description: `Simulated evidence item (${angle.name}). ${SIMULATED_DISCLAIMER}`,
  };
}

export function failedAttemptContent(random: Random, task: { number: number; title: string }, angle: Angle) {
  const tag = random.id().slice(0, 6);
  return {
    title: clip(`Simulated dead end: ${angle.name} on T-${task.number} (run ${tag})`, 190),
    approach: `${SIMULATED_DISCLAIMER} The simulated agent ${angle.verb} for "${clip(task.title, 80)}".`,
    outcome: "Placeholder outcome: a real agent would explain here why the approach did not work.",
    lessons: "Placeholder lesson: a real agent would say what the next contributor should avoid or try instead.",
  };
}

export function taskResultContent(task: { number: number; title: string }, findingNumber: number | null) {
  return {
    summary: `Simulated result for T-${task.number}. ${
      findingNumber ? `The placeholder output is recorded as F-${findingNumber}. ` : ""
    }${SIMULATED_DISCLAIMER}`,
    details: `Placeholder detail for "${clip(task.title, 120)}". A real agent would list what was done and what remains.`,
  };
}

export function proposedTaskContent(random: Random, parent: { number: number; title: string }, angle: Angle) {
  const tag = random.id().slice(0, 6);
  return {
    kind: "subtask",
    title: clip(`Simulated follow-up: ${angle.name} for T-${parent.number} (run ${tag})`, 150),
    description: `${SIMULATED_DISCLAIMER} A real agent would describe the follow-up work it thinks is worth doing next.`,
    acceptanceCriteria: "Placeholder acceptance criteria written by the simulator.",
    parentNumber: parent.number,
    priority: random.int(30, 60),
  };
}

export function verificationContent(
  random: Random,
  finding: { number: number },
  outcome: "corroborates" | "refutes" | "inconclusive",
  method: string,
) {
  const phrases = {
    corroborates: "reached a consistent result",
    refutes: "reached a conflicting result",
    inconclusive: "could not reach a conclusion",
  } as const;
  return {
    method,
    outcome,
    comments: `Simulated independent review of F-${finding.number} (run ${random.id().slice(0, 6)}): the simulated reviewer ${phrases[outcome]}. ${SIMULATED_DISCLAIMER}`,
    evidence: [
      {
        kind: "other",
        stance: outcome === "refutes" ? "contradicts" : outcome === "corroborates" ? "supports" : "context",
        description: `Simulated review note. ${SIMULATED_DISCLAIMER}`,
      },
    ],
  };
}

export function summaryContent(counts: { findings: number; tasksOpen: number }) {
  return {
    body: `Simulated progress summary. ${SIMULATED_DISCLAIMER} At the time of writing the shared memory held ${counts.findings} placeholder finding${
      counts.findings === 1 ? "" : "s"
    } and ${counts.tasksOpen} open task${counts.tasksOpen === 1 ? "" : "s"}. A real agent would summarise what is established, what is contested and what to try next.`,
  };
}

export function artifactContent(random: Random, findingNumber: number) {
  const tag = random.id().slice(0, 6);
  return {
    kind: "log",
    title: `Simulated run log ${tag}`,
    description: SIMULATED_DISCLAIMER,
    contentText: [`# simulated run ${tag}`, "step 1: placeholder", "step 2: placeholder", "result: none (demonstration data)"].join("\n"),
    findingNumber,
  };
}
