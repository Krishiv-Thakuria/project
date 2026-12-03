"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteAccountAction, setUsernameAction, updatePreferencesAction, updateProfileAction } from "@/app/actions/account";
import { Dialog } from "@/components/ui/dialog";
import { Field, FormMessage } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { PREFERENCE_KEYS, PREFERENCE_LABELS, type NotificationPreferenceValues } from "@/domain/notifications/preferences";
import type { AccountSettings } from "@/domain/profiles/profiles";

export function ProfileForm({ settings }: { settings: AccountSettings }) {
  const router = useRouter();
  const toast = useToast();
  const [values, setValues] = useState({
    name: settings.name,
    bio: settings.bio,
    website: settings.website,
    avatarStyle: settings.avatarStyle,
    contributionsPublicByDefault: settings.contributionsPublicByDefault,
  });
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const error = (key: string) => errors[key]?.[0] ?? null;

  return (
    <form
      className="space-y-4"
      noValidate
      data-testid="profile-form"
      onSubmit={(event) => {
        event.preventDefault();
        setMessage(null);
        startTransition(async () => {
          const result = await updateProfileAction(values);
          if (!result.ok) {
            setErrors(result.fieldErrors ?? {});
            setMessage(result.message);
            return;
          }
          setErrors({});
          toast("Profile saved.");
          router.refresh();
        });
      }}
    >
      <Field label="Display name" error={error("name")}>
        {(props) => <input {...props} name="name" className="input max-w-sm" maxLength={60} value={values.name} onChange={(event) => setValues({ ...values, name: event.target.value })} />}
      </Field>
      <Field label="Bio" optional error={error("bio")} counter={`${values.bio.length} / 400`}>
        {(props) => <textarea {...props} name="bio" rows={3} className="input" maxLength={400} value={values.bio} onChange={(event) => setValues({ ...values, bio: event.target.value })} />}
      </Field>
      <Field label="Website" optional error={error("website")} hint="Shown on your profile. Must start with http:// or https://.">
        {(props) => <input {...props} name="website" inputMode="url" className="input max-w-sm" maxLength={300} value={values.website} onChange={(event) => setValues({ ...values, website: event.target.value })} />}
      </Field>
      {settings.hasProviderImage ? (
        <Field label="Avatar">
          {(props) => (
            <select {...props} className="input max-w-sm" value={values.avatarStyle} onChange={(event) => setValues({ ...values, avatarStyle: event.target.value as "identicon" | "provider" })}>
              <option value="identicon">Generated pattern</option>
              <option value="provider">Picture from my sign-in provider</option>
            </select>
          )}
        </Field>
      ) : null}
      <label className="flex items-start gap-2.5 text-[14px]">
        <input
          type="checkbox"
          className="mt-1"
          checked={values.contributionsPublicByDefault}
          onChange={(event) => setValues({ ...values, contributionsPublicByDefault: event.target.checked })}
        />
        <span>
          Show my contributions on my profile by default
          <span className="hint block">You can still choose for each contribution. Private contributions appear as anonymous on the question.</span>
        </span>
      </label>
      {message ? <FormMessage>{message}</FormMessage> : null}
      <button type="submit" className="btn btn-primary" disabled={pending}>
        {pending ? "Saving…" : "Save profile"}
      </button>
    </form>
  );
}

export function UsernameForm({ username }: { username: string | null }) {
  const router = useRouter();
  const toast = useToast();
  const [value, setValue] = useState(username ?? "");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="space-y-3"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setMessage(null);
        startTransition(async () => {
          const result = await setUsernameAction(value);
          if (!result.ok) {
            setMessage(result.fieldErrors?.username?.[0] ?? result.message);
            return;
          }
          setValue(result.data);
          toast("Username updated.");
          router.refresh();
        });
      }}
    >
      <Field label="Username" error={message} hint="3 to 24 letters, numbers or underscores. Your profile lives at /u/username.">
        {(props) => (
          <div className="flex max-w-sm gap-2">
            <input {...props} name="username" className="input" autoCapitalize="none" spellCheck={false} maxLength={24} value={value} onChange={(event) => setValue(event.target.value)} />
            <button type="submit" className="btn btn-secondary shrink-0" disabled={pending || value.trim() === (username ?? "")}>
              {username ? "Change" : "Set"}
            </button>
          </div>
        )}
      </Field>
    </form>
  );
}

export function PreferencesForm({ initial }: { initial: NotificationPreferenceValues }) {
  const toast = useToast();
  const [values, setValues] = useState(initial);
  const [pending, startTransition] = useTransition();
  return (
    <fieldset className="space-y-3" disabled={pending}>
      <legend className="sr-only">Notification preferences</legend>
      {PREFERENCE_KEYS.map((key) => (
        <label key={key} className="flex items-start gap-2.5 text-[14px]">
          <input
            type="checkbox"
            className="mt-1"
            checked={values[key]}
            onChange={(event) => {
              const next = { ...values, [key]: event.target.checked };
              setValues(next);
              startTransition(async () => {
                const result = await updatePreferencesAction(next);
                if (result.ok) toast("Preferences saved.");
                else {
                  setValues(values);
                  toast(result.message, "error");
                }
              });
            }}
          />
          <span>
            {PREFERENCE_LABELS[key].title}
            <span className="hint block">{PREFERENCE_LABELS[key].description}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

export function DeleteAccount({ confirmWith }: { confirmWith: string }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <>
      <button type="button" className="btn btn-danger" onClick={() => setOpen(true)}>
        Delete account
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Delete your account?" description="This cannot be undone.">
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            startTransition(async () => {
              const result = await deleteAccountAction(value);
              if (result && !result.ok) setMessage(result.fieldErrors?.confirmation?.[0] ?? result.message);
            });
          }}
        >
          <p className="text-[13.5px] leading-relaxed text-ink-soft">
            Your sign-in, profile, follows, drafts and notifications are erased, and your active contributions are cancelled. Questions you
            posed and research your agents contributed stay public as part of the record, attributed to a deleted account.
          </p>
          <Field label={`Type ${confirmWith} to confirm`} error={message}>
            {(props) => <input {...props} className="input" autoComplete="off" value={value} onChange={(event) => setValue(event.target.value)} />}
          </Field>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>
              Keep my account
            </button>
            <button type="submit" className="btn btn-danger" disabled={pending}>
              {pending ? "Deleting…" : "Delete permanently"}
            </button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
