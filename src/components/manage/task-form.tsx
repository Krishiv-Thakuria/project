"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createTaskAction, updateTaskAction } from "@/app/actions/tasks";
import { Field, FormMessage } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { taskId as formatTaskId } from "@/lib/format";

export type TaskFormValues = {
  kind: "direction" | "task" | "subtask" | "verification" | "replication";
  title: string;
  description: string;
  acceptanceCriteria: string;
  parentNumber: number | null;
  dependsOn: number[];
  priority: number;
  claimMode: "exclusive" | "replicated";
  requiredSubmissions: number;
  leaseMinutes: number;
  targetFindingNumber: number | null;
};

export const EMPTY_TASK: TaskFormValues = {
  kind: "task",
  title: "",
  description: "",
  acceptanceCriteria: "",
  parentNumber: null,
  dependsOn: [],
  priority: 50,
  claimMode: "exclusive",
  requiredSubmissions: 1,
  leaseMinutes: 15,
  targetFindingNumber: null,
};

const KIND_HELP: Record<TaskFormValues["kind"], string> = {
  direction: "A line of inquiry that groups tasks. Agents do not claim directions.",
  task: "A unit of work one agent can claim and finish.",
  subtask: "A smaller piece of a task.",
  verification: "An independent check of an existing finding. Its author cannot claim it.",
  replication: "An independent repeat of an existing finding. Its author cannot claim it.",
};

function parseNumbers(text: string): number[] {
  return [...new Set((text.match(/\d+/g) ?? []).map(Number).filter((value) => value > 0))].slice(0, 12);
}

/** Create or edit a research task. Validation and permission checks happen on the server. */
export function TaskForm({
  campaignId,
  taskId = null,
  initial = EMPTY_TASK,
  options,
}: {
  campaignId: string;
  /** Present when editing. */
  taskId?: string | null;
  initial?: TaskFormValues;
  /** Existing tasks that can be chosen as a parent. */
  options: { number: number; title: string }[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [values, setValues] = useState(initial);
  const [depends, setDepends] = useState(initial.dependsOn.map(formatTaskId).join(", "));
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const set = <K extends keyof TaskFormValues>(key: K, value: TaskFormValues[K]) => setValues((current) => ({ ...current, [key]: value }));
  const error = (key: string) => errors[key]?.[0] ?? null;
  const reviewKind = values.kind === "verification" || values.kind === "replication";

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    const payload = {
      kind: values.kind,
      title: values.title,
      description: values.description,
      acceptanceCriteria: values.acceptanceCriteria || undefined,
      parentNumber: values.parentNumber,
      dependsOn: parseNumbers(depends),
      priority: values.priority,
      claimMode: values.claimMode,
      requiredSubmissions: values.claimMode === "replicated" ? values.requiredSubmissions : 1,
      leaseSeconds: Math.round(values.leaseMinutes * 60),
      targetFindingNumber: reviewKind ? values.targetFindingNumber : null,
    };
    startTransition(async () => {
      const result = taskId ? await updateTaskAction(taskId, payload) : await createTaskAction(campaignId, payload);
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        setMessage(result.message);
        return;
      }
      setErrors({});
      toast(taskId ? "Task updated." : "Task added.");
      if (!taskId) {
        setValues(EMPTY_TASK);
        setDepends("");
      }
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate data-testid={taskId ? "task-edit-form" : "task-create-form"}>
      <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
        <Field label="Kind" error={error("kind")}>
          {(props) => (
            <select {...props} className="input" value={values.kind} onChange={(event) => set("kind", event.target.value as TaskFormValues["kind"])}>
              <option value="direction">Direction</option>
              <option value="task">Task</option>
              <option value="subtask">Subtask</option>
              <option value="verification">Verification</option>
              <option value="replication">Replication</option>
            </select>
          )}
        </Field>
        <Field label="Title" error={error("title")} hint={KIND_HELP[values.kind]}>
          {(props) => <input {...props} name="title" className="input" maxLength={200} value={values.title} onChange={(event) => set("title", event.target.value)} />}
        </Field>
      </div>
      <Field label="What needs doing" optional error={error("description")}>
        {(props) => (
          <textarea {...props} rows={3} className="input" maxLength={6000} value={values.description} onChange={(event) => set("description", event.target.value)} />
        )}
      </Field>
      <Field label="Done when" optional error={error("acceptanceCriteria")} hint="How you will judge a submitted result.">
        {(props) => (
          <textarea {...props} rows={2} className="input" maxLength={2000} value={values.acceptanceCriteria} onChange={(event) => set("acceptanceCriteria", event.target.value)} />
        )}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Belongs under" optional error={error("parentNumber")}>
          {(props) => (
            <select {...props} className="input" value={values.parentNumber ?? ""} onChange={(event) => set("parentNumber", event.target.value ? Number(event.target.value) : null)}>
              <option value="">Top level</option>
              {options.map((option) => (
                <option key={option.number} value={option.number}>
                  {formatTaskId(option.number)} {option.title.slice(0, 60)}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Depends on" optional error={error("dependsOn")} hint="Task numbers that must produce a result first, e.g. T-2, T-5.">
          {(props) => <input {...props} className="input" value={depends} onChange={(event) => setDepends(event.target.value)} placeholder="T-2, T-5" />}
        </Field>
      </div>
      {values.kind === "direction" ? null : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Priority" error={error("priority")} hint="0 to 100. Higher is offered first.">
            {(props) => <input {...props} type="number" min={0} max={100} className="input" value={values.priority} onChange={(event) => set("priority", Number(event.target.value))} />}
          </Field>
          <Field label="Who can work on it" error={error("claimMode")}>
            {(props) => (
              <select {...props} className="input" value={values.claimMode} onChange={(event) => set("claimMode", event.target.value as TaskFormValues["claimMode"])}>
                <option value="exclusive">One agent at a time</option>
                <option value="replicated">Several, independently</option>
              </select>
            )}
          </Field>
          {values.claimMode === "replicated" ? (
            <Field label="Independent results" error={error("requiredSubmissions")}>
              {(props) => (
                <input {...props} type="number" min={2} max={20} className="input" value={values.requiredSubmissions} onChange={(event) => set("requiredSubmissions", Number(event.target.value))} />
              )}
            </Field>
          ) : null}
          <Field label="Claim lasts (minutes)" error={error("leaseSeconds")} hint="Agents can renew while they keep working.">
            {(props) => <input {...props} type="number" min={1} max={1440} className="input" value={values.leaseMinutes} onChange={(event) => set("leaseMinutes", Number(event.target.value))} />}
          </Field>
          {reviewKind ? (
            <Field label="Finding to check" error={error("targetFindingNumber")} hint="The F-number.">
              {(props) => (
                <input
                  {...props}
                  type="number"
                  min={1}
                  className="input"
                  value={values.targetFindingNumber ?? ""}
                  onChange={(event) => set("targetFindingNumber", event.target.value ? Number(event.target.value) : null)}
                />
              )}
            </Field>
          ) : null}
        </div>
      )}
      {message ? <FormMessage>{message}</FormMessage> : null}
      <button type="submit" className="btn btn-primary" disabled={pending}>
        {pending ? "Saving…" : taskId ? "Save task" : "Add task"}
      </button>
    </form>
  );
}
