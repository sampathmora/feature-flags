import { buildServer } from "./server.js";

const port = Number(process.env.PORT ?? 4000);
const host = process.env.HOST ?? "0.0.0.0";

const { app } = await buildServer({
  databasePath: process.env.DATABASE_PATH,
  logger: true,
});

await app.listen({ port, host });
