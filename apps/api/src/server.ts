import { buildApp } from "./app.js";
import { loadConfig } from "./config/env.js";
import { registerGracefulShutdown } from "./utils/graceful-shutdown.js";

const config = loadConfig();
const app = buildApp({ logger: { level: config.logLevel } });
registerGracefulShutdown(app);

try {
  await app.listen({ host: config.host, port: config.port });
} catch (err) {
  app.log.error(err, "failed to start");
  process.exit(1);
}
