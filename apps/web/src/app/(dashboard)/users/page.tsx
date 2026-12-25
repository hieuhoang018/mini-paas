import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TopBar } from "@/components/shell/top-bar";
import { InviteUserButton } from "@/components/users/invite-dialog";
import { InvitesTable } from "@/components/users/invites-table";
import { UsersTable } from "@/components/users/users-table";
import { getMe } from "@/lib/api/platform";
import { listInvites, listUsers } from "@/lib/api/users";

export const metadata: Metadata = { title: "Users" };

export default async function UsersPage() {
  const me = await getMe();
  // Developers don't see this page at all (the API would answer 403 ADMIN_ONLY).
  if (me.role !== "ADMIN") notFound();
  const [users, invites] = await Promise.all([listUsers(), listInvites()]);

  return (
    <>
      <TopBar crumbs={[{ label: "Users" }]} />
      <main className="content">
        <div className="page-head">
          <div>
            <h1 className="page-title">Users</h1>
            <p className="muted">Invite people by GitHub username and manage their roles.</p>
          </div>
          {me.authMode === "github" && <InviteUserButton />}
        </div>
        {me.authMode === "dev" && (
          <p className="notice" role="note">
            Dev mode: everyone acts as the local admin. Switch the API to GitHub sign-in (
            <code>AUTH_MODE=github</code>) to invite people.
          </p>
        )}
        <div className="stack">
          <UsersTable users={users.items} meId={me.id} />
          <h2 className="section-title">Invites</h2>
          <InvitesTable invites={invites.items} />
        </div>
      </main>
    </>
  );
}
