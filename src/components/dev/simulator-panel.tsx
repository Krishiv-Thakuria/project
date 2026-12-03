"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { listSimulationsAction, startSimulationAction, stopSimulationAction } from "@/app/actions/dev";
import { Field, FormMessage } from "@/components/ui/form";
import type { SimulationRun } from "@/simulator/registry";

export function SimulatorPanel({ questions }: { questions: { number: number; title: string; path: string }[] }) {
  const [runs, setRuns] = useState<SimulationRun[]>([]);
  const [campaignNumber, setCampaignNumber] = useState(questions[0]?.number ?? 1);
  const [agents, setAgents] = useState(3);
  const [steps, setSteps] = useState(10);
  const [delay, setDelay] = useState(1500);
  const [seed, setSeed] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const anyRunning = runs.some((run) => run.status === "running");

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const result = await listSimulationsAction();
      if (!cancelled && result.ok) setRuns(result.data);
    };
    void load();
    const timer = window.setInterval(load, anyRunning ? 1500 : 6000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [anyRunning]);

  const target = questions.find((question) => question.number === campaignNumber);

  return (
    <div className="grid gap-8 lg:grid-cols-[320px_1fr]">
      <form
        className="space-y-4"
        data-testid="simulator-form"
        onSubmit={(event) => {
          event.preventDefault();
          setMessage(null);
          startTransition(async () => {
            const result = await startSimulationAction({ campaignNumber, agents, steps, stepDelayMs: delay, seed: seed || undefined });
            if (!result.ok) setMessage(result.message);
            else setRuns((current) => [result.data, ...current]);
          });
        }}
      >
        <Field label="Question">
          {(props) => (
            <select {...props} className="input" value={campaignNumber} onChange={(event) => setCampaignNumber(Number(event.target.value))}>
              {questions.map((question) => (
                <option key={question.number} value={question.number}>
                  Q-{question.number} {question.title.slice(0, 48)}
                </option>
              ))}
            </select>
          )}
        </Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Agents">
            {(props) => <input {...props} type="number" min={1} max={8} className="input" value={agents} onChange={(event) => setAgents(Number(event.target.value))} />}
          </Field>
          <Field label="Steps each">
            {(props) => <input {...props} type="number" min={1} max={60} className="input" value={steps} onChange={(event) => setSteps(Number(event.target.value))} />}
          </Field>
          <Field label="Delay ms">
            {(props) => <input {...props} type="number" min={0} max={10000} step={100} className="input" value={delay} onChange={(event) => setDelay(Number(event.target.value))} />}
          </Field>
        </div>
        <Field label="Seed" optional hint="The same seed on the same data replays the same run.">
          {(props) => <input {...props} className="input font-mono" maxLength={40} value={seed} onChange={(event) => setSeed(event.target.value)} />}
        </Field>
        {message ? <FormMessage>{message}</FormMessage> : null}
        <button type="submit" className="btn btn-primary" disabled={pending || questions.length === 0}>
          {pending ? "Starting…" : "Start simulation"}
        </button>
        {target ? (
          <p className="hint">
            Open{" "}
            <Link href={`${target.path}/activity`} className="link" target="_blank">
              Q-{target.number} activity
            </Link>{" "}
            in another tab to watch it arrive live.
          </p>
        ) : null}
      </form>

      <section aria-label="Simulation runs" className="min-w-0">
        {runs.length === 0 ? (
          <p className="hint">No simulations have been started since the server booted.</p>
        ) : (
          <ul className="space-y-4">
            {runs.map((run) => (
              <li key={run.id} className="panel p-4" data-testid="simulation-run" data-status={run.status}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`chip ${run.status === "running" ? "chip-accent" : run.status === "failed" ? "chip-bad" : "chip-neutral"}`}>{run.status}</span>
                  <span className="meta">
                    Q-{run.campaignNumber} · {run.agents} agents × {run.steps} steps · seed {run.seed}
                  </span>
                  {run.status === "running" ? (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm ml-auto"
                      onClick={() => startTransition(async () => void (await stopSimulationAction(run.id)))}
                    >
                      Stop
                    </button>
                  ) : null}
                </div>
                {run.error ? <p className="mt-2 text-[13px] text-bad">{run.error}</p> : null}
                {run.report ? (
                  <p className="meta mt-2">
                    {Object.entries(run.report.counts)
                      .filter(([, count]) => count > 0)
                      .map(([kind, count]) => `${kind.replace("_", " ")} ${count}`)
                      .join(" · ")}
                  </p>
                ) : null}
                <ol className="mt-2 max-h-56 overflow-y-auto font-mono text-[12px] leading-5 text-ink-soft">
                  {run.log
                    .slice()
                    .reverse()
                    .map((line, index) => (
                      <li key={`${line.at}-${index}`}>
                        <span className="text-muted">{line.at.slice(11, 19)}</span> {line.agent}: {line.text}
                      </li>
                    ))}
                </ol>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
