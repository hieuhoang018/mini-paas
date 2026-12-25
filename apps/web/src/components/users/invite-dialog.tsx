"use client";

import type { UserRole } from "@minipaas/contracts";
import { UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { isApiError } from "@/lib/api/api-error";
import { createInvite } from "@/lib/api/users";
import { inviteErrorMessage } from "@/lib/format/users";
import { Dialog } from "../ui/dialog";
import { Field } from "../ui/field";
import { useToast } from "../ui/toast";

export function InviteUserButton() {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [login, setLogin] = useState("");
  const [role, setRole] = useState<UserRole>("DEVELOPER");
  const [error, setError] = useState<string | undefined>();
  const [pending, setPending] = useState(false);

  function close() {
    setOpen(false);
    setLogin("");
    setRole("DEVELOPER");
    setError(undefined);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(undefined);
    try {
      const invite = await createInvite({ githubLogin: login.trim().replace(/^@/, ""), role });
      toast.ok("Invite sent", `@${invite.githubLogin}`);
      close();
      router.refresh();
    } catch (err) {
      if (isApiError(err)) {
        setError(err.fieldErrors().githubLogin ?? inviteErrorMessage(err.code, err.message));
      } else {
        setError("Couldn't send the invite.");
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <button type="button" className="button" data-variant="primary" onClick={() => setOpen(true)}>
        <UserPlus size={16} aria-hidden="true" />
        Invite user
      </button>
      <Dialog open={open} title="Invite user" onClose={close}>
        <form className="stack" onSubmit={submit}>
          <Field
            label="GitHub username"
            name="invite-login"
            placeholder="octocat"
            value={login}
            onChange={(e) => setLogin(e.target.value)}
            error={error}
            mono
            maxLength={40}
            autoComplete="off"
            spellCheck={false}
            required
            autoFocus
          />
          <div className="field">
            <label htmlFor="invite-role">Role</label>
            <select
              id="invite-role"
              className="select"
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
            >
              <option value="DEVELOPER">Developer</option>
              <option value="ADMIN">Admin</option>
            </select>
          </div>
          <p className="hint" style={{ margin: 0 }}>
            They sign in with GitHub within 7 days. Nobody else can create an account.
          </p>
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <button type="button" className="button" onClick={close}>
              Cancel
            </button>
            <button
              type="submit"
              className="button"
              data-variant="primary"
              disabled={pending || login.trim() === ""}
            >
              {pending ? "Sending…" : "Send invite"}
            </button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
