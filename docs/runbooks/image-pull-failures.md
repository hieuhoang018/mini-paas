# A deployment fails with `IMAGE_PULL_FAILED`

**What you see:** the deployment is `FAILED` with `IMAGE_PULL_FAILED`, "the image could not
be pulled". The app's previous version keeps serving; nothing needs undoing.

The worker reports this as soon as Kubernetes says it can't pull (`ErrImagePull`,
`ImagePullBackOff`, `InvalidImageName`), without waiting for the rollout timeout.

## Check, in order

1. **The name and tag.** Pull it yourself: `docker pull <image>`. A typo or a tag that was
   never pushed is the usual cause.
2. **Is it public?** MiniPaaS pulls without credentials (private registries aren't
   supported yet). `docker logout ghcr.io && docker pull <image>` tells you whether an
   anonymous pull works. For GHCR packages: the package's **Package settings → Change
   visibility → Public**. Packages pushed by a public repository's workflow are public
   already.
3. **GitHub builds.** A build-triggered deploy pins the digest the workflow pushed. If a
   build shows `IMAGE_NOT_FOUND` or `IMAGE_NOT_PUBLIC` on the Builds tab, the workflow didn't
   push or the package is private; see [github.md](../github.md).
4. **The cluster can't reach the registry.** Look at the pod's events:

   ```bash
   kubectl --context k3d-minipaas -n <project namespace> get events \
     --field-selector reason=Failed --sort-by=.lastTimestamp | tail
   ```

   DNS or network errors there (rather than "not found" or "unauthorized") mean the cluster
   has no way out; restart it with `pnpm cluster:up`.

5. **Docker Hub rate limits.** "toomanyrequests" in the events: wait, or use an image from
   another registry.

## Fix and confirm

Deploy again with the corrected image (**Redeploy** or **Deploy** with a new image, or
`POST /api/v1/applications/:id/deployments` with `{"image": "..."}`). It's fixed when the
deployment is `READY` and the app's URL answers.

## Checked by

`tests/e2e/specs/deploy-lifecycle.e2e.test.ts` deploys an image that doesn't exist, expects
`IMAGE_PULL_FAILED`, and checks the running version keeps serving and the admin overview
lists the failure.
