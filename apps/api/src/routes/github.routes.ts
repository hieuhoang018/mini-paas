import type { FastifyPluginAsync } from "fastify";
import { toGithubInstallationDto, toGithubRepositoryDto } from "../mappers/github.mapper.js";
import { installationParamsSchema, linkInstallationBodySchema } from "../schemas/github.schemas.js";
import type { GithubService } from "../services/github.service.js";
import { parseWith } from "../utils/parse-with.js";

/** Connecting GitHub: status, the install link, linking installations, listing repositories. */
export const githubRoutes: FastifyPluginAsync<{ github: GithubService }> = async (
  app,
  { github },
) => {
  app.get("/github/status", async () => github.status());

  app.get("/github/install-url", async (request) => {
    const { url, expiresAt } = github.installUrl(request.currentUser);
    return { url, expiresAt: expiresAt.toISOString() };
  });

  app.post("/github/installations", async (request, reply) => {
    const { installationId, state } = parseWith(linkInstallationBodySchema, request.body);
    const { installation, created } = await github.linkInstallation(
      request.currentUser,
      installationId,
      state,
    );
    return reply.code(created ? 201 : 200).send(toGithubInstallationDto(installation));
  });

  app.get("/github/installations", async (request) => {
    const items = await github.listInstallations(request.currentUser);
    return { items: items.map(toGithubInstallationDto) };
  });

  app.get("/github/installations/:installationId/repositories", async (request) => {
    const { installationId } = parseWith(installationParamsSchema, request.params);
    const items = await github.listRepositories(request.currentUser, installationId);
    return { items: items.map(toGithubRepositoryDto) };
  });
};
