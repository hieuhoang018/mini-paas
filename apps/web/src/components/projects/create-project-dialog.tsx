"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { isApiError } from "@/lib/api/api-error";
import { createProject } from "@/lib/api/projects";
import { Dialog } from "../ui/dialog";
import { Field } from "../ui/field";
import { useToast } from "../ui/toast";

/** `disabledReason`: why the user can't create one now (at the projects-per-user limit). */
export function CreateProjectButton({ disabledReason }: { disabledReason?: string } = {}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [pending, setPending] = useState(false);

  function close() {
    setOpen(false);
    setName("");
    setError(undefined);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(undefined);
    try {
      const project = await createProject({ name: name.trim() });
      toast.ok("Project created", project.name);
      close();
      router.push(`/projects/${project.id}`);
      router.refresh();
    } catch (err) {
      if (isApiError(err)) {
        const fields = err.fieldErrors();
        setError(fields.name ?? fields.slug ?? err.message);
      } else {
        setError("Couldn't create the project.");
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="button"
        data-variant="primary"
        disabled={disabledReason !== undefined}
        title={disabledReason}
        onClick={() => setOpen(true)}
      >
        <Plus size={16} aria-hidden="true" />
        Create project
      </button>
      <Dialog open={open} title="Create project" onClose={close}>
        <form id="create-project" className="stack" onSubmit={submit}>
          <Field
            label="Project name"
            name="project-name"
            placeholder="e.g. billing-service"
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={error}
            hint="Each project gets its own Kubernetes namespace."
            maxLength={100}
            required
            autoFocus
          />
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <button type="button" className="button" onClick={close}>
              Cancel
            </button>
            <button
              type="submit"
              className="button"
              data-variant="primary"
              disabled={pending || name.trim() === ""}
            >
              {pending ? "Creating…" : "Create project"}
            </button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
