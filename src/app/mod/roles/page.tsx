import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { isAdmin } from "@/auth/policies";
import { RoleForm } from "@/components/mod/mod-controls";
import { ListSkeleton } from "@/components/ui/empty";
import { Chip, SimTag } from "@/components/ui/status";
import { listStaff } from "@/domain/moderation/moderation";
import { requireModeratorViewer } from "../guard";

export const metadata: Metadata = { title: "Roles" };

async function Content() {
  const viewer = await requireModeratorViewer("/mod/roles");
  const staff = await listStaff(viewer);
  return (
    <div className="space-y-8">
      <section>
        <h1 className="text-[16px] font-semibold">Moderators and administrators</h1>
        <ul className="divide-rows mt-1 max-w-xl">
          {staff.map((member) => (
            <li key={member.id} className="flex items-center gap-2 py-2.5 text-[14px]">
              {member.username ? (
                <Link href={`/u/${member.username}`} className="font-medium hover:underline">
                  {member.name}
                </Link>
              ) : (
                <span className="font-medium">{member.name}</span>
              )}
              {member.username ? <span className="meta">@{member.username}</span> : null}
              {member.isDemo ? <SimTag /> : null}
              <Chip tone="note" className="ml-auto">
                {member.role === "admin" ? "Administrator" : "Moderator"}
              </Chip>
            </li>
          ))}
        </ul>
      </section>
      <section className="max-w-xl">
        <h2 className="text-[16px] font-semibold">Change a role</h2>
        {isAdmin(viewer) ? (
          <>
            <p className="hint mb-3 mt-1">Moderators review findings, publish breakthroughs and act on reports. Administrators can also change roles.</p>
            <RoleForm />
          </>
        ) : (
          <p className="hint mt-1">Only administrators can change roles.</p>
        )}
      </section>
    </div>
  );
}

export default function ModRolesPage() {
  return (
    <Suspense fallback={<ListSkeleton rows={4} />}>
      <Content />
    </Suspense>
  );
}
