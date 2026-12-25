/** GitHub REST API defaults. */
export const GITHUB_API_URL = "https://api.github.com";
/** Where users authorize the App (OAuth web flow) and codes are exchanged for tokens. */
export const GITHUB_WEB_URL = "https://github.com";
export const GITHUB_API_VERSION = "2022-11-28";
/** Generic client name: no user or project details in outgoing headers. */
export const USER_AGENT = "minipaas";
/** Per-request timeout for GitHub and registry calls. */
export const REQUEST_TIMEOUT_MS = 10_000;
/** Installation tokens last 1 hour; refresh this long before they expire. */
export const TOKEN_REFRESH_MARGIN_MS = 5 * 60_000;
/** App JWTs may live at most 10 minutes; GitHub allows 60s of clock drift backwards. */
export const APP_JWT_TTL_SECONDS = 9 * 60;
export const APP_JWT_BACKDATE_SECONDS = 60;
/** Repositories listed per installation, at most (100 per page). */
export const MAX_REPOSITORY_PAGES = 10;
/** Workflow file the supported template lives in. */
export const DEFAULT_WORKFLOW_PATH = ".github/workflows/minipaas.yml";
/** Commit titles are cut to this many characters. */
export const COMMIT_TITLE_MAX = 200;
/** Registry the workflow template pushes to. */
export const DEFAULT_REGISTRY_URL = "https://ghcr.io";
