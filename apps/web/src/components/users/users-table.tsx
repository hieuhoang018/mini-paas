"use client";

import type { UserRole, UserSummaryDto } from "@minipaas/contracts";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { isApiError } from "@/lib/api/api-error";
import { updateUser } from "@/lib/api/users";
import { signInHandle } from "@/lib/format/access";
import { roleLabel, updateErrorMessage } from "@/lib/format/users";
import { Dialog } from "../ui/dialog";
import { RelativeTime } from "../ui/relative-time";
import { useToast } from "../ui/toast";

interface UsersTableProps {
  users: UserSummaryDto[];
  /** The signed-in admin: their own row has no actions. */
  meId: string;
}

export function UsersTable({ users, meId }: UsersTableProps) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [disabling, setDisabling] = useState<UserSummaryDto | null>(null);

  async function change(
    user: UserSummaryDto,
    changes: { role?: UserRole; disabled?: boolean },
    done: string,
  ) {
    setBusy(user.id);
    try {
      await updateUser(user.id, changes);
      toast.ok(done, user.name);
      router.refresh();
    } catch (err) {
      toast.failed(
        "Couldn't change this user",
        isApiError(err) ? updateErrorMessage(err.code, err.message) : undefined,
      );
    } finally {
      setBusy(null);
      setDisabling(null);
    }
  }

  return (
    <>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>User</th>
              <th>GitHub</th>
              <th>Role</th>
              <th>Status</th>
              <th>Last sign-in</th>
              <th>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => {
              const self = user.id === meId;
              const pending = busy === user.id;
              return (
                <tr key={user.id}>
                  <td>
                    <span style={{ fontWeight: 500 }}>{user.name}</span>
                    {self && (
                      <>
                        {" "}
                        <span className="chip">You</span>
                      </>
                    )}
                  </td>
                  <td className="mono muted">{signInHandle(user.githubLogin)}</td>
                  <td>{roleLabel(user.role)}</td>
                  <td>
                    {user.disabled ? (
                      <span style={{ color: "var(--failed)" }}>Disabled</span>
                    ) : (
                      "Active"
                    )}
                  </td>
                  <td className="muted">
                    {user.lastSignInAt ? <RelativeTime iso={user.lastSignInAt} /> : "Never"}
                  </td>
                  <td>
                    {!self && (
                      <div
                        className="row"
                        style={{ justifyContent: "flex-end", flexWrap: "nowrap" }}
                      >
                        <button
                          type="button"
                          className="button"
                          data-variant="ghost"
                          disabled={pending}
                          onClick={() =>
                            user.role === "ADMIN"
                              ? change(user, { role: "DEVELOPER" }, "Now a developer")
                              : change(user, { role: "ADMIN" }, "Now an admin")
                          }
                        >
                          {user.role === "ADMIN" ? "Make developer" : "Make admin"}
                        </button>
                        {user.disabled ? (
                          <button
                            type="button"
                            className="button"
                            data-variant="ghost"
                            disabled={pending}
                            onClick={() => change(user, { disabled: false }, "User enabled")}
                          >
                            Enable
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="button"
                            data-variant="ghost"
                            disabled={pending}
                            onClick={() => setDisabling(user)}
                          >
                            Disable
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Dialog
        open={disabling !== null}
        title={`Disable ${disabling ? signInHandle(disabling.githubLogin) : ""}?`}
        onClose={() => setDisabling(null)}
      >
        {disabling && (
          <div className="stack">
            <p style={{ margin: 0 }}>
              {disabling.name} is signed out everywhere and can&apos;t sign in until enabled again.
              Their projects keep running.
            </p>
            <div className="row" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="button" onClick={() => setDisabling(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="button"
                data-variant="danger"
                disabled={busy === disabling.id}
                onClick={() => change(disabling, { disabled: true }, "User disabled")}
              >
                {busy === disabling.id ? "Disabling…" : "Disable user"}
              </button>
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
}
