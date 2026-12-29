import app from "./app.js";
import { closeDatabasePool } from "./config/database.js";
import env from "./config/env.js";

const server = app.listen(env.port, () => {
  console.log(`EventSphere backend running on http://localhost:${env.port}`);
});

const shutdown = async () => {
  server.close(async () => {
    await closeDatabasePool();
    process.exit(0);
  });
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
