"use client";

import type { InviteDto } from "@minipaas/contracts";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { isApiError } from "@/lib/api/api-error";
import { revokeInvite } from "@/lib/api/users";
import { roleLabel } from "@/lib/format/users";
import { RelativeTime } from "../ui/relative-time";
import { useToast } from "../ui/toast";

export function InvitesTable({ invites }: { invites: InviteDto[] }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  if (invites.length === 0) return <p className="muted">No pending invites.</p>;

  async function revoke(invite: InviteDto) {
    setBusy(invite.id);
    try {
      await revokeInvite(invite.id);
      toast.ok("Invite revoked", `@${invite.githubLogin}`);
      router.refresh();
    } catch (err) {
      toast.failed("Couldn't revoke the invite", isApiError(err) ? err.message : undefined);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>GitHub</th>
            <th>Role</th>
            <th>Invited by</th>
            <th>Expires</th>
            <th>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {invites.map((invite) => (
            <tr key={invite.id}>
              <td className="mono">@{invite.githubLogin}</td>
              <td>{roleLabel(invite.role)}</td>
              <td className="muted">{invite.invitedBy.name}</td>
              <td className="muted">
                <RelativeTime iso={invite.expiresAt} />
              </td>
              <td style={{ textAlign: "right" }}>
                <button
                  type="button"
                  className="button"
                  data-variant="ghost"
                  disabled={busy === invite.id}
                  onClick={() => revoke(invite)}
                >
                  Revoke
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
