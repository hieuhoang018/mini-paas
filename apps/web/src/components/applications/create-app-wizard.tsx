"use client";

import { Box, Code2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { isApiError } from "@/lib/api/api-error";
import { createApplication } from "@/lib/api/applications";
import { deploy } from "@/lib/api/deployments";
import { formatResources } from "@/lib/format/resources";
import { ErrorNotice } from "../ui/error-notice";
import { Field } from "../ui/field";
import { useToast } from "../ui/toast";
import {
  emptyGithubSource,
  GithubSourceStep,
  type GithubSourceErrors,
  type GithubSourceValues,
} from "./github-source-step";
import styles from "./create-app-wizard.module.css";

const STEPS = ["Choose source", "Configure source", "App settings", "Review & deploy"] as const;
const IMAGE_STEP = 1;
const SETTINGS_STEP = 2;

export type SourceType = "IMAGE" | "GITHUB";

export interface WizardValues {
  source: SourceType;
  image: string;
  github: GithubSourceValues;
  name: string;
  containerPort: string;
  cpuMillicores: string;
  memoryMiB: string;
  healthCheckPath: string;
}

type Errors = Partial<Record<Exclude<keyof WizardValues, "source" | "github">, string>> &
  GithubSourceErrors;

const SLUG = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;

/** Checks the fields of one step before moving on (the API validates again). */
export function validateStep(step: number, v: WizardValues): Errors {
  const errors: Errors = {};
  if (step === IMAGE_STEP && v.source === "IMAGE") {
    if (!v.image.trim() || /\s/.test(v.image.trim()))
      errors.image = "This isn't a valid image reference.";
  }
  if (step === IMAGE_STEP && v.source === "GITHUB") {
    if (!v.github.repositoryId) errors.repositoryId = "Choose a repository.";
    else if (!v.github.branch.trim() || /\s/.test(v.github.branch.trim())) {
      errors.branch = "Enter a branch name.";
    }
  }
  if (step === SETTINGS_STEP) {
    if (!SLUG.test(v.name.trim()) || v.name.trim().length > 63) {
      errors.name = "Use lowercase letters, numbers, and hyphens only.";
    }
    const port = Number(v.containerPort);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      errors.containerPort = "Enter a valid port between 1 and 65535.";
    }
    const cpu = Number(v.cpuMillicores);
    if (!Number.isInteger(cpu) || cpu < 10 || cpu > 2000) {
      errors.cpuMillicores = "CPU must be between 10 and 2000 millicores.";
    }
    const memory = Number(v.memoryMiB);
    if (!Number.isInteger(memory) || memory < 16 || memory > 4096) {
      errors.memoryMiB = "Memory must be between 16 and 4096 MiB.";
    }
    if (v.healthCheckPath.trim() && !v.healthCheckPath.trim().startsWith("/")) {
      errors.healthCheckPath = "Start the path with /, e.g. /healthz.";
    }
  }
  return errors;
}

/** API errors about the repository or branch, shown on the source step. */
const GITHUB_ERRORS: Record<string, keyof GithubSourceErrors> = {
  REPOSITORY_NOT_ACCESSIBLE: "repositoryId",
  UNSUPPORTED_REPOSITORY_NAME: "repositoryId",
  INSTALLATION_SUSPENDED: "repositoryId",
  BRANCH_NOT_FOUND: "branch",
};

/** API validation paths → wizard fields and the step that shows them. */
function fromApiIssues(fields: Record<string, string>): { errors: Errors; step: number } {
  const errors: Errors = {
    image: fields.image,
    repositoryId: fields["github.repositoryId"] ?? fields["github.installationId"],
    branch: fields["github.branch"],
    name: fields.name ?? fields.slug,
    containerPort: fields.containerPort,
    cpuMillicores: fields["resources.cpuMillicores"],
    memoryMiB: fields["resources.memoryMiB"],
    healthCheckPath: fields.healthCheckPath,
  };
  const onSource = errors.image || errors.repositoryId || errors.branch;
  return { errors, step: onSource ? IMAGE_STEP : SETTINGS_STEP };
}

export function CreateAppWizard({
  projectId,
  projectName,
}: {
  projectId: string;
  projectName: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [values, setValues] = useState<WizardValues>({
    source: "IMAGE",
    image: "",
    github: emptyGithubSource,
    name: "",
    containerPort: "80",
    cpuMillicores: "100",
    memoryMiB: "128",
    healthCheckPath: "",
  });
  const [deployNow, setDeployNow] = useState(true);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const github = values.source === "GITHUB";
  const setGithub = useCallback(
    (next: GithubSourceValues) => setValues((v) => ({ ...v, github: next })),
    [],
  );
  const set =
    (key: "image" | "name" | "containerPort" | "cpuMillicores" | "memoryMiB" | "healthCheckPath") =>
    (e: React.ChangeEvent<HTMLInputElement>) =>
      setValues((v) => ({ ...v, [key]: e.target.value }));

  function next() {
    const found = validateStep(step, values);
    setErrors(found);
    if (Object.keys(found).length === 0) setStep((s) => s + 1);
  }

  async function submit() {
    setPending(true);
    setFormError(null);
    try {
      const app = await createApplication(projectId, {
        name: values.name.trim(),
        ...(github
          ? {
              github: {
                installationId: values.github.installationId,
                repositoryId: values.github.repositoryId,
                branch: values.github.branch.trim(),
              },
            }
          : { image: values.image.trim() }),
        containerPort: Number(values.containerPort),
        resources: {
          cpuMillicores: Number(values.cpuMillicores),
          memoryMiB: Number(values.memoryMiB),
        },
        ...(values.healthCheckPath.trim()
          ? { healthCheckPath: values.healthCheckPath.trim() }
          : {}),
      });
      toast.ok("Application created", app.slug);
      // A GitHub app deploys its first successful build; there's nothing to deploy yet.
      if (deployNow && !github) {
        try {
          await deploy(app.id);
          toast.ok("Deployment queued", app.slug);
        } catch (err) {
          toast.failed("Couldn't start the deployment", isApiError(err) ? err.message : undefined);
        }
      }
      router.push(`/apps/${app.id}`);
      router.refresh();
    } catch (err) {
      if (isApiError(err) && err.issues.length > 0) {
        const mapped = fromApiIssues(err.fieldErrors());
        setErrors(mapped.errors);
        setStep(mapped.step);
      } else if (isApiError(err) && GITHUB_ERRORS[err.code]) {
        setErrors({ [GITHUB_ERRORS[err.code]!]: err.message });
        setStep(IMAGE_STEP);
      } else {
        setFormError(isApiError(err) ? err.message : "Couldn't create the application.");
      }
      setPending(false);
    }
  }

  const name = values.name.trim() || "<name>";
  const health = values.healthCheckPath.trim() || "Port accepts connections";

  return (
    <div className="stack" style={{ gap: 24 }}>
      <div>
        <h1 className="page-title">Create application</h1>
        <p className="muted" style={{ margin: "4px 0 0" }}>
          Deploy a public container image or a GitHub repository in <code>{projectName}</code>.
        </p>
      </div>

      <ol className={styles.steps}>
        {STEPS.map((label, i) => (
          <li key={label} data-state={i === step ? "current" : i < step ? "done" : "todo"}>
            <span className="mono">{String(i + 1).padStart(2, "0")}</span>
            <span aria-current={i === step ? "step" : undefined}>{label}</span>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <section className={styles.sources} aria-label="Choose source">
          <button
            type="button"
            className={styles.source}
            aria-pressed={!github}
            onClick={() => setValues((v) => ({ ...v, source: "IMAGE" }))}
          >
            <Box size={18} aria-hidden="true" />
            <span className="section-title">Public container image</span>
            <span className="muted small">
              Deploy a public Docker or OCI image from Docker Hub, GHCR, or any public registry.
            </span>
          </button>
          <button
            type="button"
            className={styles.source}
            aria-pressed={github}
            onClick={() => setValues((v) => ({ ...v, source: "GITHUB" }))}
          >
            <Code2 size={18} aria-hidden="true" />
            <span className="section-title">GitHub repository</span>
            <span className="muted small">
              Connect a repository whose GitHub Actions workflow publishes a public image. MiniPaaS
              deploys every successful build.
            </span>
          </button>
        </section>
      )}

      {step === IMAGE_STEP && github && (
        <section className="card stack" aria-label="GitHub repository">
          <h2 className="section-title">GitHub repository</h2>
          <GithubSourceStep value={values.github} onChange={setGithub} errors={errors} />
        </section>
      )}

      {step === IMAGE_STEP && !github && (
        <section className="card stack" aria-label="Container image">
          <h2 className="section-title">Container image</h2>
          <Field
            label="Image reference"
            name="image"
            mono
            placeholder="nginx:1.29-alpine"
            value={values.image}
            onChange={set("image")}
            error={errors.image}
            hint="Must be a public image."
            spellCheck={false}
            autoFocus
          />
        </section>
      )}

      {step === SETTINGS_STEP && (
        <section className="card stack" aria-label="App settings">
          <h2 className="section-title">App settings</h2>
          <div className="form-grid" data-columns="2">
            <Field
              label="Application name"
              name="name"
              mono
              value={values.name}
              onChange={set("name")}
              error={errors.name}
              hint={
                <>
                  Your app will be at <code>http://{name}.localhost:8080</code>
                </>
              }
              spellCheck={false}
              autoFocus
            />
            <Field
              label="Container port"
              name="containerPort"
              inputMode="numeric"
              value={values.containerPort}
              onChange={set("containerPort")}
              error={errors.containerPort}
            />
            <Field
              label="CPU (millicores)"
              name="cpuMillicores"
              inputMode="numeric"
              value={values.cpuMillicores}
              onChange={set("cpuMillicores")}
              error={errors.cpuMillicores}
              hint="10–2000"
            />
            <Field
              label="Memory (MiB)"
              name="memoryMiB"
              inputMode="numeric"
              value={values.memoryMiB}
              onChange={set("memoryMiB")}
              error={errors.memoryMiB}
              hint="16–4096"
            />
            <Field
              label="Health check path (optional)"
              name="healthCheckPath"
              mono
              placeholder="/healthz"
              value={values.healthCheckPath}
              onChange={set("healthCheckPath")}
              error={errors.healthCheckPath}
              hint="Leave empty to check that the port accepts connections."
            />
            <div className="field">
              <span className="field-label">Replicas (fixed)</span>
              <span className="mono">1</span>
            </div>
          </div>
        </section>
      )}

      {step === 3 && (
        <section className="card stack" aria-label="Review">
          <h2 className="section-title">Review & deploy</h2>
          <dl className={styles.review}>
            <dt>Application</dt>
            <dd className="mono">{values.name.trim()}</dd>
            <dt>Source</dt>
            <dd className="mono">
              {github
                ? `${values.github.repository} · ${values.github.branch.trim()}`
                : values.image.trim()}
            </dd>
            <dt>Port</dt>
            <dd className="mono">{values.containerPort}</dd>
            <dt>CPU & memory</dt>
            <dd className="mono">
              {formatResources({
                cpuMillicores: Number(values.cpuMillicores),
                memoryMiB: Number(values.memoryMiB),
              })}{" "}
              · 1 replica
            </dd>
            <dt>Health check</dt>
            <dd className="mono">{health}</dd>
            <dt>Generated URL</dt>
            <dd className="mono">http://{name}.localhost:8080</dd>
          </dl>
          {github ? (
            <p className="hint" style={{ margin: 0 }}>
              Deploys after the next successful build on <code>{values.github.branch.trim()}</code>.
            </p>
          ) : (
            <label className="check">
              <input
                type="checkbox"
                checked={deployNow}
                onChange={(e) => setDeployNow(e.target.checked)}
              />
              Deploy right away
            </label>
          )}
          <ErrorNotice message={formError} />
        </section>
      )}

      <div className="row" style={{ justifyContent: "flex-end" }}>
        {step > 0 && (
          <button
            type="button"
            className="button"
            onClick={() => setStep((s) => s - 1)}
            disabled={pending}
          >
            Back
          </button>
        )}
        {step < 3 ? (
          <button type="button" className="button" data-variant="primary" onClick={next}>
            Continue
          </button>
        ) : (
          <button
            type="button"
            className="button"
            data-variant="primary"
            onClick={submit}
            disabled={pending}
          >
            {pending
              ? "Creating…"
              : deployNow && !github
                ? "Create and deploy"
                : "Create application"}
          </button>
        )}
      </div>
    </div>
  );
}
