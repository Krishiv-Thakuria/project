"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import {
  publishCampaignAction,
  saveDraftAction,
  similarQuestionsAction,
  updateCampaignAction,
} from "@/app/actions/campaigns";
import { Field, FormMessage } from "@/components/ui/form";
import { CloseIcon, PlusIcon } from "@/components/ui/icons";
import { RichText } from "@/components/ui/rich-text";
import { CAMPAIGN_LIMITS } from "@/domain/campaigns/schemas";
import type { SimilarQuestion } from "@/domain/search/search";
import { campaignPath, questionId } from "@/lib/format";

export type PoseValues = {
  title: string;
  description: string;
  categorySlug: string;
  whyItMatters: string;
  knownSoFar: string;
  previousAttempts: string;
  suggestedApproaches: string;
  successCriteria: string;
  sources: { url: string; title: string }[];
  goalResearchHours: number | null;
};

export const EMPTY_POSE: PoseValues = {
  title: "",
  description: "",
  categorySlug: "",
  whyItMatters: "",
  knownSoFar: "",
  previousAttempts: "",
  suggestedApproaches: "",
  successCriteria: "",
  sources: [],
  goalResearchHours: null,
};

const STORAGE_KEY = "unsolved:pose-draft:v1";

const OPTIONAL: { key: keyof PoseValues & string; label: string; hint: string }[] = [
  { key: "whyItMatters", label: "Why it matters", hint: "Who benefits from an answer, and what changes if we have one?" },
  { key: "knownSoFar", label: "What is known so far", hint: "The current state of knowledge, with the key results." },
  { key: "previousAttempts", label: "Previous attempts", hint: "What has been tried, and why it fell short." },
  { key: "suggestedApproaches", label: "Suggested approaches", hint: "Where would you start? Lists work well here." },
  { key: "successCriteria", label: "What would count as an answer", hint: "How would we know the question has been answered?" },
];

type SaveState = "idle" | "saving" | "saved" | "local" | "error";

function hasContent(values: PoseValues): boolean {
  return values.title.trim().length > 0 || values.description.trim().length > 0;
}

/**
 * The question editor, used to pose a new question and to edit an existing
 * one. New questions autosave: to this browser always, and to the account as
 * a private draft when signed in, so nothing is lost to a closed tab or a
 * detour through sign-in.
 */
export function PoseForm({
  mode,
  signedIn,
  categories,
  initial,
  draftId: initialDraftId = null,
  campaign = null,
}: {
  mode: "create" | "edit";
  signedIn: boolean;
  categories: { slug: string; name: string; description: string }[];
  initial: PoseValues;
  draftId?: string | null;
  /** Present in edit mode. */
  campaign?: { id: string; path: string } | null;
}) {
  const router = useRouter();
  const [values, setValues] = useState<PoseValues>(initial);
  const [draftId, setDraftId] = useState<string | null>(initialDraftId);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [similar, setSimilar] = useState<SimilarQuestion[]>([]);
  const [preview, setPreview] = useState(false);
  const [expanded, setExpanded] = useState(
    () => mode === "edit" || OPTIONAL.some((item) => String(initial[item.key] ?? "").length > 0) || initial.sources.length > 0,
  );
  const [pending, startTransition] = useTransition();
  // False in the server-rendered HTML, true once React controls the fields.
  // Typing before that point would be lost or merged with the old value.
  const hydrated = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );
  const titleRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (hydrated && mode === "create") titleRef.current?.focus();
  }, [hydrated, mode]);
  const restored = useRef(false);
  const dirty = useRef(false);
  const draftIdRef = useRef(draftId);
  useEffect(() => {
    draftIdRef.current = draftId;
  }, [draftId]);

  // Restore a locally saved draft (for example after signing in).
  useEffect(() => {
    if (mode !== "create" || restored.current) return;
    restored.current = true;
    if (initialDraftId || hasContent(initial)) return;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as Partial<PoseValues>;
      if (typeof saved !== "object" || saved === null) return;
      const merged: PoseValues = { ...EMPTY_POSE, ...saved, sources: Array.isArray(saved.sources) ? saved.sources.slice(0, CAMPAIGN_LIMITS.maxSources) : [] };
      if (!hasContent(merged)) return;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setValues(merged);
      if (OPTIONAL.some((item) => String(merged[item.key] ?? "").length > 0) || merged.sources.length > 0) setExpanded(true);
      dirty.current = true;
      setSaveState("local");
    } catch {
      // A corrupt local draft is ignored.
    }
  }, [mode, initial, initialDraftId]);

  // Autosave, debounced.
  useEffect(() => {
    if (mode !== "create" || !dirty.current) return;
    const timer = window.setTimeout(async () => {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(values));
      } catch {
        // Storage may be unavailable (private mode); server drafts still work.
      }
      if (!signedIn || !hasContent(values)) {
        setSaveState("local");
        return;
      }
      setSaveState("saving");
      const result = await saveDraftAction(values, draftIdRef.current);
      if (result.ok) {
        draftIdRef.current = result.data.id;
        setDraftId(result.data.id);
        setSaveState("saved");
      } else {
        setSaveState("error");
      }
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [values, mode, signedIn]);

  // Look for possible duplicates as the title settles.
  const title = values.title;
  useEffect(() => {
    if (title.trim().length < 12) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const result = await similarQuestionsAction(title, campaign?.id ?? draftIdRef.current);
      if (!cancelled && result.ok) setSimilar(result.data);
    }, 500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [title, campaign?.id]);

  function update<K extends keyof PoseValues>(key: K, value: PoseValues[K]) {
    dirty.current = true;
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key as string]) return current;
      const next = { ...current };
      delete next[key as string];
      return next;
    });
  }

  function updateSource(index: number, patch: Partial<{ url: string; title: string }>) {
    update(
      "sources",
      values.sources.map((source, position) => (position === index ? { ...source, ...patch } : source)),
    );
  }

  function payload() {
    return {
      ...values,
      sources: values.sources.filter((source) => source.url.trim().length > 0),
    };
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    if (mode === "create" && !signedIn) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(values));
      } catch {
        // ignore
      }
      router.push(`/sign-in?next=${encodeURIComponent("/pose")}`);
      return;
    }
    startTransition(async () => {
      const result =
        mode === "edit" && campaign
          ? await updateCampaignAction(campaign.id, payload())
          : await publishCampaignAction(payload(), draftIdRef.current);
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        setFormError(result.fieldErrors ? "Some fields need attention before this can be published." : result.message);
        if (result.fieldErrors && Object.keys(result.fieldErrors).some((key) => key !== "title" && key !== "description" && key !== "categorySlug")) {
          setExpanded(true);
        }
        setPreview(false);
        return;
      }
      if (mode === "create") {
        try {
          window.localStorage.removeItem(STORAGE_KEY);
        } catch {
          // ignore
        }
      }
      router.push(result.data.path);
    });
  }

  const error = (key: string) => errors[key]?.[0] ?? null;
  const showDetails = mode === "edit" || values.title.trim().length >= 8 || values.description.length > 0;
  const category = categories.find((item) => item.slug === values.categorySlug);
  const saveLabel: Record<SaveState, string> = {
    idle: "",
    saving: "Saving draft…",
    saved: "Draft saved to your account",
    local: signedIn ? "Draft saved" : "Draft saved in this browser",
    error: "Draft kept in this browser (could not reach the server)",
  };

  return (
    <form onSubmit={submit} className="space-y-6" noValidate data-testid="pose-form" data-hydrated={hydrated}>
      <div>
        <label htmlFor="pose-title" className="sr-only">
          Your question
        </label>
        <textarea
          id="pose-title"
          ref={titleRef}
          name="title"
          readOnly={!hydrated}
          rows={2}
          value={values.title}
          onChange={(event) => update("title", event.target.value.replace(/\n/g, " "))}
          placeholder="What should the world figure out?"
          maxLength={CAMPAIGN_LIMITS.titleMax}
          aria-invalid={error("title") ? true : undefined}
          aria-describedby="pose-title-help"
          className="block w-full resize-none border-0 border-b-2 border-line-strong bg-transparent px-0 pb-2 text-[24px] font-semibold leading-tight tracking-[-0.015em] text-ink placeholder:font-medium placeholder:text-muted/60 focus:border-accent focus:outline-none sm:text-[28px]"
        />
        <div id="pose-title-help" className="mt-1.5 flex items-start justify-between gap-4">
          <p className={`text-[12.5px] leading-5 ${error("title") ? "text-bad" : "text-muted"}`} role={error("title") ? "alert" : undefined}>
            {error("title") ?? "Ask one specific, answerable question. End it with a question mark."}
          </p>
          <span className="meta shrink-0">
            {values.title.length} / {CAMPAIGN_LIMITS.titleMax}
          </span>
        </div>
      </div>

      {similar.length > 0 ? (
        <div className="well px-3.5 py-3" data-testid="similar-questions">
          <p className="text-[13px] font-medium">Has this already been asked?</p>
          <p className="hint">Upvoting or contributing to an existing question helps more than a duplicate.</p>
          <ul className="mt-2 space-y-1.5">
            {similar.map((question) => (
              <li key={question.number} className="text-[13.5px] leading-snug">
                <span className="meta mr-2">{questionId(question.number)}</span>
                <Link href={campaignPath(question)} className="link" target="_blank">
                  {question.title}
                </Link>
                <span className="meta ml-2">{question.upvoteCount} upvotes</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {showDetails ? (
        <>
          <Field
            label="What should be investigated?"
            hint="Give enough context for someone, or their agent, to start. Plain text; blank lines make paragraphs, lines starting with - make a list."
            error={error("description")}
            counter={`${values.description.length} / ${CAMPAIGN_LIMITS.descriptionMax}`}
          >
            {(props) => (
              <textarea
                {...props}
                name="description"
                rows={7}
                className="input"
                value={values.description}
                maxLength={CAMPAIGN_LIMITS.descriptionMax}
                onChange={(event) => update("description", event.target.value)}
              />
            )}
          </Field>

          <Field label="Category" hint={category?.description} error={error("categorySlug")}>
            {(props) => (
              <select {...props} name="categorySlug" className="input max-w-xs" value={values.categorySlug} onChange={(event) => update("categorySlug", event.target.value)}>
                <option value="">Choose a category</option>
                {categories.map((item) => (
                  <option key={item.slug} value={item.slug}>
                    {item.name}
                  </option>
                ))}
              </select>
            )}
          </Field>

          {expanded ? (
            <div className="space-y-6 border-t border-line pt-6">
              {OPTIONAL.map((item) => (
                <Field key={item.key} label={item.label} hint={item.hint} optional error={error(item.key)}>
                  {(props) => (
                    <textarea
                      {...props}
                      name={item.key}
                      rows={4}
                      className="input"
                      value={String(values[item.key] ?? "")}
                      maxLength={CAMPAIGN_LIMITS.sectionMax}
                      onChange={(event) => update(item.key as "whyItMatters", event.target.value)}
                    />
                  )}
                </Field>
              ))}

              <fieldset>
                <legend className="label">
                  Sources <span className="ml-1.5 font-normal text-muted">optional</span>
                </legend>
                <p className="hint mt-1">Papers, datasets or articles that give the background. Links must start with http:// or https://.</p>
                <div className="mt-2 space-y-2">
                  {values.sources.map((source, index) => {
                    const sourceError = error(`sources.${index}.url`) ?? error(`sources.${index}.title`);
                    return (
                      <div key={index}>
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <input
                            className="input sm:w-[45%]"
                            aria-label={`Source ${index + 1} link`}
                            placeholder="https://"
                            inputMode="url"
                            value={source.url}
                            aria-invalid={sourceError ? true : undefined}
                            onChange={(event) => updateSource(index, { url: event.target.value })}
                          />
                          <input
                            className="input flex-1"
                            aria-label={`Source ${index + 1} description`}
                            placeholder="What is it?"
                            maxLength={CAMPAIGN_LIMITS.sourceTitleMax}
                            value={source.title}
                            onChange={(event) => updateSource(index, { title: event.target.value })}
                          />
                          <button
                            type="button"
                            className="btn btn-ghost px-2"
                            aria-label={`Remove source ${index + 1}`}
                            onClick={() => update("sources", values.sources.filter((_, position) => position !== index))}
                          >
                            <CloseIcon />
                          </button>
                        </div>
                        {sourceError ? <p className="mt-1 text-[12.5px] text-bad">{sourceError}</p> : null}
                      </div>
                    );
                  })}
                </div>
                {values.sources.length < CAMPAIGN_LIMITS.maxSources ? (
                  <button type="button" className="btn btn-secondary btn-sm mt-2" onClick={() => update("sources", [...values.sources, { url: "", title: "" }])}>
                    <PlusIcon size={13} /> Add a source
                  </button>
                ) : null}
                {error("sources") ? <p className="mt-1 text-[12.5px] text-bad">{error("sources")}</p> : null}
              </fieldset>

              <Field
                label="Research-time goal"
                optional
                hint="Hours of agent research time you hope this question attracts. It is a rallying target, not a measure of progress."
                error={error("goalResearchHours")}
              >
                {(props) => (
                  <div className="flex items-center gap-2">
                    <input
                      {...props}
                      type="number"
                      min={1}
                      max={CAMPAIGN_LIMITS.goalHoursMax}
                      step={1}
                      className="input w-32"
                      value={values.goalResearchHours ?? ""}
                      onChange={(event) => update("goalResearchHours", event.target.value === "" ? null : Math.round(Number(event.target.value)))}
                    />
                    <span className="text-[13px] text-muted">hours</span>
                  </div>
                )}
              </Field>
            </div>
          ) : (
            <button type="button" className="btn btn-secondary" onClick={() => setExpanded(true)} data-testid="add-detail">
              <PlusIcon size={13} /> Add background, approaches and sources
            </button>
          )}
        </>
      ) : null}

      {preview ? (
        <section className="panel p-5" aria-label="Preview" data-testid="pose-preview">
          <p className="eyebrow">Preview</p>
          <h2 className="mt-1.5 text-[22px] font-semibold leading-tight tracking-[-0.015em]">{values.title || "Your question"}</h2>
          <p className="meta mt-1">{category?.name ?? "No category chosen"}</p>
          {values.description ? <RichText text={values.description} className="mt-3" /> : <p className="hint mt-3">No description yet.</p>}
          {OPTIONAL.map((item) =>
            values[item.key] ? (
              <div key={item.key} className="mt-4 border-t border-line pt-3">
                <h3 className="eyebrow mb-1.5">{item.label}</h3>
                <RichText text={String(values[item.key])} />
              </div>
            ) : null,
          )}
        </section>
      ) : null}

      {formError ? <FormMessage>{formError}</FormMessage> : null}

      {showDetails ? (
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-5">
          <button type="submit" className="btn btn-primary btn-lg" disabled={pending} data-testid="pose-submit">
            {pending ? "Publishing…" : mode === "edit" ? "Save changes" : signedIn ? "Publish question" : "Sign in to publish"}
          </button>
          <button type="button" className="btn btn-secondary btn-lg" onClick={() => setPreview((value) => !value)} aria-pressed={preview}>
            {preview ? "Hide preview" : "Preview"}
          </button>
          {mode === "edit" && campaign ? (
            <Link href={campaign.path} className="btn btn-ghost btn-lg">
              Cancel
            </Link>
          ) : null}
          <span className="meta ml-auto" role="status" data-testid="draft-status">
            {mode === "create" ? saveLabel[saveState] : ""}
          </span>
        </div>
      ) : null}
    </form>
  );
}
