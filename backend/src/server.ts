import { env } from "./config/env.js";
import { app } from "./app.js";
import { initializeDatabase } from "./db/store.js";

const bootstrap = async () => {
  await initializeDatabase();

  app.listen(env.PORT, () => {
    console.log(`Security backend listening on http://localhost:${env.PORT}`);
  });
};

bootstrap().catch((error) => {
  console.error(error);
  process.exit(1);
});
