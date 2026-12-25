import { apiUrl } from "@/lib/api/api-url";
import { proxyToApi } from "@/lib/api/proxy";

// The browser only talks to this origin; /api/* is forwarded to the platform API, so no API
// address or credentials reach the browser.
const forward = (request: Request) => proxyToApi(request, apiUrl());

export { forward as DELETE, forward as GET, forward as PATCH, forward as POST, forward as PUT };
