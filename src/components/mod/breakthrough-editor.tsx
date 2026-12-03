"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  deleteBreakthroughDraftAction,
  publishBreakthroughAction,
  saveBreakthroughAction,
  setBreakthroughStatusAction,
  updateBreakthroughAction,
} from "@/app/actions/moderation";
import { Field, FormMessage } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { findingId } from "@/lib/format";

export type BreakthroughValues = {
  headline: string;
  explanation: string;
  whyItMatters: string;
  evidenceSummary: string;
  verificationMethodology: string;
  findingNumbers: number[];
  scholarlyCredits: { username: string; note: string }[];
};

const SECTIONS: { key: "explanation" | "whyItMatters" | "evidenceSummary" | "verificationMethodology"; label: string; hint: string; rows: number }[] = [
  { key: "explanation", label: "What was found", hint: "Plain language. State exactly what is now known, and what is not.", rows: 6 },
  { key: "whyItMatters", label: "Why it matters", hint: "Who is affected and what changes.", rows: 4 },
  { key: "evidenceSummary", label: "The evidence", hint: "Summarise the supporting findings and how they fit together.", rows: 5 },
  { key: "verificationMethodology", label: "How it was verified", hint: "Who checked it, by what method, and what would overturn it.", rows: 5 },
];

/**
 * Moderator editor for a breakthrough. A breakthrough can only cite findings
 * that are already verified; the server enforces that, and refuses to publish
 * one built on simulated research in production.
 */
export function BreakthroughEditor({
  campaignId,
  breakthroughId = null,
  status = "draft",
  initial,
  verifiedFindings,
}: {
  campaignId: string;
  breakthroughId?: string | null;
  status?: "draft" | "published" | "disputed" | "retracted";
  initial: BreakthroughValues;
  verifiedFindings: { number: number; title: string; isSimulated: boolean }[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [values, setValues] = useState(initial);
  const [credits, setCredits] = useState(initial.scholarlyCredits.map((credit) => (credit.note ? `${credit.username}: ${credit.note}` : credit.username)).join("\n"));
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const error = (key: string) => errors[key]?.[0] ?? null;
  const isDraft = status === "draft";

  function payload() {
    return {
      ...values,
      scholarlyCredits: credits
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, 20)
        .map((line) => {
          const [username, ...rest] = line.split(":");
          return { username: (username ?? "").trim().replace(/^@/, ""), note: rest.join(":").trim() || undefined };
        }),
    };
  }

  function handle(result: { ok: true } | { ok: false; message: string; fieldErrors?: Record<string, string[]> }, done: string): boolean {
    if (!result.ok) {
      setErrors(result.fieldErrors ?? {});
      setMessage(result.message);
      return false;
    }
    setErrors({});
    setMessage(null);
    toast(done);
    return true;
  }

  function save(thenPublish: boolean) {
    startTransition(async () => {
      if (!isDraft && breakthroughId) {
        const result = await updateBreakthroughAction(breakthroughId, payload(), reason);
        if (handle(result, "Breakthrough updated.") && result.ok) router.push(`/breakthroughs/${result.data.slug}`);
        return;
      }
      const saved = await saveBreakthroughAction(campaignId, payload(), breakthroughId ?? undefined);
      if (!handle(saved, "Draft saved.") || !saved.ok) return;
      if (thenPublish) {
        const published = await publishBreakthroughAction(saved.data.id);
        if (handle(published, "Breakthrough published.") && published.ok) {
          router.push(`/breakthroughs/${published.data.slug}`);
          return;
        }
      }
      if (!breakthroughId) router.replace(`/mod/breakthroughs/${saved.data.id}`);
      else router.refresh();
    });
  }

  function changeStatus(to: "disputed" | "retracted" | "published") {
    if (!breakthroughId) return;
    startTransition(async () => {
      const result = await setBreakthroughStatusAction(breakthroughId, to, reason);
      if (handle(result, "Status updated.")) router.refresh();
    });
  }

  return (
    <form className="space-y-5" noValidate onSubmit={(event) => event.preventDefault()} data-testid="breakthrough-editor">
      <Field label="Headline" error={error("headline")} counter={`${values.headline.length} / 160`} hint="A sober statement of the result. No superlatives.">
        {(props) => <input {...props} className="input" maxLength={160} value={values.headline} onChange={(event) => setValues({ ...values, headline: event.target.value })} />}
      </Field>
      {SECTIONS.map((section) => (
        <Field key={section.key} label={section.label} hint={section.hint} error={error(section.key)}>
          {(props) => (
            <textarea {...props} rows={section.rows} className="input" value={values[section.key]} onChange={(event) => setValues({ ...values, [section.key]: event.target.value })} />
          )}
        </Field>
      ))}
      <fieldset>
        <legend className="label">Supporting findings</legend>
        <p className="hint mt-1">Only findings that have already been verified can support a breakthrough.</p>
        {verifiedFindings.length === 0 ? (
          <p className="well mt-2 px-3 py-2 text-[13.5px]">This question has no verified findings yet, so a breakthrough cannot be published for it.</p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {verifiedFindings.map((finding) => (
              <li key={finding.number}>
                <label className="flex items-start gap-2.5 text-[14px]">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={values.findingNumbers.includes(finding.number)}
                    onChange={(event) =>
                      setValues({
                        ...values,
                        findingNumbers: event.target.checked
                          ? [...values.findingNumbers, finding.number]
                          : values.findingNumbers.filter((number) => number !== finding.number),
                      })
                    }
                  />
                  <span>
                    <span className="meta mr-1.5">{findingId(finding.number)}</span>
                    {finding.title}
                    {finding.isSimulated ? <span className="chip chip-sim ml-1.5">SIM</span> : null}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
        {error("findingNumbers") ? <p className="mt-1 text-[12.5px] text-bad">{error("findingNumbers")}</p> : null}
      </fieldset>
      <Field
        label="Scholarly credits"
        optional
        error={error("scholarlyCredits")}
        hint="One per line: username, optionally followed by a colon and a note. Finding authors, verifiers and resource contributors are credited automatically from the record."
      >
        {(props) => <textarea {...props} rows={3} className="input font-mono text-[13px]" value={credits} onChange={(event) => setCredits(event.target.value)} placeholder="ada: proposed the key lemma" />}
      </Field>

      {isDraft ? null : (
        <Field label="Reason for this change" hint="Recorded in the breakthrough's public editorial history." error={error("reason")}>
          {(props) => <input {...props} className="input" maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />}
        </Field>
      )}
      {message ? <FormMessage>{message}</FormMessage> : null}

      <div className="flex flex-wrap gap-2 border-t border-line pt-4">
        {isDraft ? (
          <>
            <button type="button" className="btn btn-secondary" disabled={pending} onClick={() => save(false)}>
              Save draft
            </button>
            <button type="button" className="btn btn-primary" disabled={pending || verifiedFindings.length === 0} onClick={() => save(true)}>
              Publish breakthrough
            </button>
            {breakthroughId ? (
              <button
                type="button"
                className="btn btn-ghost ml-auto"
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    const result = await deleteBreakthroughDraftAction(breakthroughId);
                    if (handle(result, "Draft deleted.")) router.push("/mod/breakthroughs");
                  })
                }
              >
                Delete draft
              </button>
            ) : null}
          </>
        ) : (
          <>
            <button type="button" className="btn btn-primary" disabled={pending} onClick={() => save(false)}>
              Save changes
            </button>
            {status !== "disputed" && status !== "retracted" ? (
              <button type="button" className="btn btn-secondary" disabled={pending} onClick={() => changeStatus("disputed")}>
                Mark disputed
              </button>
            ) : null}
            {status !== "retracted" ? (
              <button type="button" className="btn btn-danger" disabled={pending} onClick={() => changeStatus("retracted")}>
                Retract
              </button>
            ) : null}
            {status === "disputed" ? (
              <button type="button" className="btn btn-secondary" disabled={pending} onClick={() => changeStatus("published")}>
                Resolve dispute
              </button>
            ) : null}
          </>
        )}
      </div>
    </form>
  );
}
