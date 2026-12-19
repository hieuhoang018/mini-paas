"use client";

import { Rocket } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { isApiError } from "@/lib/api/api-error";
import { deploy } from "@/lib/api/deployments";
import { shortImage } from "@/lib/format/commits";
import { Dialog } from "../ui/dialog";
import { ErrorNotice } from "../ui/error-notice";
import { useToast } from "../ui/toast";

interface DeployButtonProps {
  applicationId: string;
  slug: string;
  currentImage: string;
  /**
   * GitHub apps: the branch builds come from. Only the current pinned image can be
   * redeployed by hand; new code arrives by pushing.
   */
  githubBranch?: string;
  /** Why deploying isn't possible right now (in progress, deleting). */
  disabledReason?: string;
}

/** The app header's Deploy: redeploy the current image, or switch to a different one. */
export function DeployButton({
  applicationId,
  slug,
  currentImage,
  githubBranch,
  disabledReason,
}: DeployButtonProps) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"redeploy" | "different">("redeploy");
  const [image, setImage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function close() {
    setOpen(false);
    setMode("redeploy");
    setImage("");
    setError(null);
  }

  async function submit() {
    setPending(true);
    setError(null);
    try {
      const next = image.trim();
      const input = githubBranch
        ? { image: currentImage }
        : mode === "different" && next
          ? { image: next }
          : {};
      await deploy(applicationId, input);
      toast.ok("Deployment queued", slug);
      close();
      router.refresh();
    } catch (err) {
      if (isApiError(err)) setError(err.fieldErrors().image ?? err.message);
      else setError("Couldn't start the deployment.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <span className="row" style={{ flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
        <button
          type="button"
          className="button"
          data-variant="primary"
          onClick={() => setOpen(true)}
          disabled={Boolean(disabledReason)}
        >
          <Rocket size={14} aria-hidden="true" />
          Deploy
        </button>
        {disabledReason && <span className="hint">{disabledReason}</span>}
      </span>
      <Dialog
        open={open}
        title={`Deploy ${slug}`}
        onClose={close}
        footer={
          <>
            <button type="button" className="button" onClick={close}>
              Cancel
            </button>
            <button
              type="button"
              className="button"
              data-variant="primary"
              onClick={submit}
              disabled={pending || (mode === "different" && image.trim() === "")}
            >
              {pending ? "Starting…" : "Deploy"}
            </button>
          </>
        }
      >
        <fieldset className="stack" style={{ border: 0, margin: 0, padding: 0 }}>
          <legend className="sr-only">What to deploy</legend>
          <label className="check" style={{ alignItems: "flex-start" }}>
            <input
              type="radio"
              name="deploy-mode"
              checked={mode === "redeploy"}
              onChange={() => setMode("redeploy")}
            />
            <span>
              Redeploy the current image
              <br />
              <code className="muted" title={currentImage}>
                {shortImage(currentImage)}
              </code>
            </span>
          </label>
          {githubBranch ? (
            <p className="hint" style={{ margin: 0 }}>
              To deploy new code, push to <code>{githubBranch}</code>. Every successful build
              deploys.
            </p>
          ) : (
            <label className="check" style={{ alignItems: "flex-start" }}>
              <input
                type="radio"
                name="deploy-mode"
                checked={mode === "different"}
                onChange={() => setMode("different")}
              />
              <span>Deploy a different image</span>
            </label>
          )}
          {!githubBranch && mode === "different" && (
            <div className="field">
              <label htmlFor="deploy-image" className="sr-only">
                Image
              </label>
              <input
                id="deploy-image"
                className="input mono"
                placeholder={currentImage}
                value={image}
                onChange={(e) => setImage(e.target.value)}
                spellCheck={false}
                autoFocus
              />
              <p className="hint">A new image becomes the app&apos;s image from now on.</p>
            </div>
          )}
        </fieldset>
        <ErrorNotice message={error} />
      </Dialog>
    </>
  );
}
