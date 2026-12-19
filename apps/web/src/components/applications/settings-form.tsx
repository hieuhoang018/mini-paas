"use client";

import type { ApplicationDto } from "@minipaas/contracts";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { isApiError } from "@/lib/api/api-error";
import { deploy, type DeployInput } from "@/lib/api/deployments";
import { redeployImage } from "@/lib/format/source";
import { ErrorNotice } from "../ui/error-notice";
import { Field } from "../ui/field";
import { useToast } from "../ui/toast";

interface Values {
  image: string;
  containerPort: string;
  healthCheckPath: string;
  cpuMillicores: string;
  memoryMiB: string;
}

type Errors = Partial<Record<keyof Values, string>>;

const valuesOf = (app: ApplicationDto): Values => ({
  image: app.image,
  containerPort: String(app.containerPort),
  healthCheckPath: app.healthCheckPath ?? "",
  cpuMillicores: String(app.resources.cpuMillicores),
  memoryMiB: String(app.resources.memoryMiB),
});

/** Only the fields that differ from the app's current settings. */
export function changedSettings(app: ApplicationDto, v: Values): DeployInput {
  const input: DeployInput = {};
  if (v.image.trim() !== app.image) input.image = v.image.trim();
  if (Number(v.containerPort) !== app.containerPort) input.containerPort = Number(v.containerPort);
  const path = v.healthCheckPath.trim() || null;
  if (path !== app.healthCheckPath) input.healthCheckPath = path;
  const cpu = Number(v.cpuMillicores);
  const memory = Number(v.memoryMiB);
  if (cpu !== app.resources.cpuMillicores || memory !== app.resources.memoryMiB) {
    input.resources = { cpuMillicores: cpu, memoryMiB: memory };
  }
  return input;
}

/** Settings apply through a deploy: saving starts a deployment with the new values. */
export function SettingsForm({ app, locked: lockedBy }: { app: ApplicationDto; locked?: string }) {
  const router = useRouter();
  // A GitHub app's image comes from builds: saving redeploys its current pinned image.
  const github = app.source.type === "GITHUB";
  const pinned = redeployImage(app);
  const locked =
    lockedBy ??
    (github && !pinned ? "Settings can be changed once a build is deployed." : undefined);
  const toast = useToast();
  const [values, setValues] = useState<Values>(() => valuesOf(app));
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const changes = changedSettings(app, values);
  const dirty = Object.keys(changes).length > 0;
  const set = (key: keyof Values) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setValues((v) => ({ ...v, [key]: e.target.value }));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setErrors({});
    setError(null);
    try {
      await deploy(app.id, github && pinned ? { ...changes, image: pinned } : changes);
      toast.ok("Saved. Deployment queued", app.slug);
      router.push(`/apps/${app.id}`);
      router.refresh();
    } catch (err) {
      if (isApiError(err) && err.issues.length > 0) {
        const f = err.fieldErrors();
        setErrors({
          image: f.image,
          containerPort: f.containerPort,
          healthCheckPath: f.healthCheckPath,
          cpuMillicores: f["resources.cpuMillicores"],
          memoryMiB: f["resources.memoryMiB"],
        });
      } else {
        setError(isApiError(err) ? err.message : "Couldn't save the settings.");
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="stack" style={{ gap: 24 }} onSubmit={submit} aria-label="Application settings">
      <section className="card stack" aria-labelledby="general-heading">
        <h2 id="general-heading" className="section-title">
          General
        </h2>
        <div className="form-grid" data-columns="2">
          <Field
            label="Application name"
            name="name"
            mono
            value={app.slug}
            readOnly
            hint="Names can't be changed."
          />
          {github ? (
            <Field
              label="Image"
              name="image"
              mono
              value={app.image}
              readOnly
              hint="Builds publish this repository; each deploy pins a digest."
            />
          ) : (
            <Field
              label="Image"
              name="image"
              mono
              value={values.image}
              onChange={set("image")}
              error={errors.image}
              hint="A public image reference."
              spellCheck={false}
            />
          )}
          <Field
            label="Container port"
            name="containerPort"
            inputMode="numeric"
            value={values.containerPort}
            onChange={set("containerPort")}
            error={errors.containerPort}
          />
          <Field
            label="Health check path"
            name="healthCheckPath"
            mono
            placeholder="/healthz"
            value={values.healthCheckPath}
            onChange={set("healthCheckPath")}
            error={errors.healthCheckPath}
            hint="Empty: check that the port accepts connections."
          />
        </div>
      </section>

      <section className="card stack" aria-labelledby="resources-heading">
        <h2 id="resources-heading" className="section-title">
          Resources
        </h2>
        <div className="form-grid" data-columns="2">
          <Field
            label="CPU (millicores)"
            name="cpuMillicores"
            inputMode="numeric"
            value={values.cpuMillicores}
            onChange={set("cpuMillicores")}
            error={errors.cpuMillicores}
            hint="10–2000. Used as both request and limit."
          />
          <Field
            label="Memory (MiB)"
            name="memoryMiB"
            inputMode="numeric"
            value={values.memoryMiB}
            onChange={set("memoryMiB")}
            error={errors.memoryMiB}
            hint="16–4096. Used as both request and limit."
          />
          <div className="field">
            <span className="field-label">Replicas (fixed)</span>
            <span className="mono">1</span>
          </div>
        </div>
      </section>

      <ErrorNotice message={error} />
      <div className="row" style={{ justifyContent: "flex-end" }}>
        {locked && <span className="hint">{locked}</span>}
        <button
          type="button"
          className="button"
          onClick={() => setValues(valuesOf(app))}
          disabled={!dirty || pending}
        >
          Discard changes
        </button>
        <button
          type="submit"
          className="button"
          data-variant="primary"
          disabled={!dirty || pending || Boolean(locked)}
        >
          {pending ? "Saving…" : "Save and deploy"}
        </button>
      </div>
    </form>
  );
}
