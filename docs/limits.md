# Limits and quotas

MiniPaaS caps how much each user and project can use, so one project can't take the whole
host. The limits are the same for everyone, admins included.

| Limit              | Default | Variable                       |
| ------------------ | ------- | ------------------------------ |
| Projects per user  | 5       | `MAX_PROJECTS_PER_USER`        |
| Apps per project   | 10      | `MAX_APPS_PER_PROJECT`         |
| CPU per project    | 4 vCPU  | `PROJECT_QUOTA_CPU_MILLICORES` |
| Memory per project | 8 GiB   | `PROJECT_QUOTA_MEMORY_MIB`     |
| Pods per project   | 20      | `PROJECT_QUOTA_PODS`           |

Projects and apps being deleted don't count. Set the variables in `.env`. The API and the
worker both read the `PROJECT_QUOTA_*` ones, so restart both after changing them.

## Projects and apps

Creating a project past the limit answers `409 PROJECT_LIMIT_REACHED`; an app,
`409 APP_LIMIT_REACHED`. The dashboard disables "Create project" and "Create application"
at the limit and says why.

## CPU, memory, and pods

Each project's namespace gets a `ResourceQuota` (`minipaas-quota`) with these caps, and a
`LimitRange` (`minipaas-limits`) that keeps every container within the range the API
accepts (0.01–2 vCPU, 16 MiB–4 GiB). An app reserves exactly the CPU and memory set in its
settings, from its first deploy on, whether it's running or not.

A deploy needs room for the new version while the old one keeps running, so a redeploy
briefly reserves the app twice. Before queueing a deploy, the API checks that the project's
other apps, the running version, and the new one fit together. If they don't, it answers
`409 PROJECT_QUOTA_EXCEEDED`, says which resource is short, and nothing changes. A GitHub
build that wouldn't fit isn't deployed (`PROJECT_QUOTA_EXCEEDED` on the build).

If Kubernetes refuses the new pods anyway (for example, two apps deploying at once), the
rollout waits; if the pods still can't start when it times out, the deployment fails with
`QUOTA_EXCEEDED` and the running version keeps serving.

**Project settings** shows what the project uses of its quota.

With the defaults, even the largest app (2 vCPU, 4 GiB) can be redeployed. With a smaller
custom quota, an app that uses more than half of it can't be redeployed: lower the quota
only with that in mind.

## Existing projects

Namespaces get their quota and limits on their next deploy. A changed quota also takes
effect on the next deploy in each project.
