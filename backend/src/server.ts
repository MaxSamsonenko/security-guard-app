import { createServer } from "node:http";

import { app } from "./app.js";
import { env } from "./config/env.js";
import { initializeDatabase } from "./db/store.js";
import { attachRealtimeServer } from "./realtime/socketHub.js";

const bootstrap = async () => {
  await initializeDatabase();

  const server = createServer(app);
  attachRealtimeServer(server);

  server.listen(env.PORT, () => {
    console.log(`Security backend listening on http://localhost:${env.PORT}`);
  });
};

bootstrap().catch((error) => {
  console.error(error);
  process.exit(1);
});