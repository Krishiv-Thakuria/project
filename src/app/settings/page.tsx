import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireViewer } from "@/auth/session";
import { DeleteAccount, PreferencesForm, ProfileForm, UsernameForm } from "@/components/settings/settings-forms";
import { ListSkeleton, PageHeader } from "@/components/ui/empty";
import { getNotificationPreferences } from "@/domain/notifications/notifications";
import { getAccountSettings } from "@/domain/profiles/profiles";

export const metadata: Metadata = { title: "Settings", robots: { index: false } };

function Section({ id, title, hint, children }: { id: string; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="grid scroll-mt-20 gap-x-10 gap-y-3 border-b border-line py-7 md:grid-cols-[220px_1fr]">
      <div>
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {hint ? <p className="hint mt-1">{hint}</p> : null}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

async function Content() {
  const viewer = await requireViewer("/settings");
  const [settings, preferences] = await Promise.all([getAccountSettings(viewer), getNotificationPreferences(viewer.userId)]);
  return (
    <>
      <Section id="profile" title="Profile" hint="Shown publicly on your profile page.">
        <ProfileForm settings={settings} />
      </Section>
      <Section id="account" title="Account" hint="Your email is never shown publicly.">
        <dl className="mb-4 text-[14px]">
          <dt className="label">Email</dt>
          <dd className="mt-0.5 font-mono text-[13px] text-ink-soft">{settings.email}</dd>
        </dl>
        <UsernameForm username={settings.username} />
        {settings.username ? (
          <p className="hint mt-3">
            <Link href={`/u/${settings.username}`} className="link">
              View your public profile
            </Link>
          </p>
        ) : (
          <p className="hint mt-3">Choose a username to get a public profile.</p>
        )}
      </Section>
      <Section id="notifications" title="Notifications" hint="Delivered inside the site. Email delivery is not available yet.">
        <PreferencesForm initial={preferences} />
      </Section>
      <Section id="danger" title="Delete account" hint="Permanent. Published research stays in the record.">
        <DeleteAccount confirmWith={settings.username ?? settings.email} />
      </Section>
    </>
  );
}

export default function SettingsPage() {
  return (
    <div className="container-page max-w-[900px] py-8">
      <PageHeader title="Settings" />
      <Suspense fallback={<div className="mt-6"><ListSkeleton rows={6} /></div>}>
        <Content />
      </Suspense>
    </div>
  );
}
