import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootEnv = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../.env",
);
dotenv.config({ path: rootEnv });
dotenv.config(); // also cwd

export { createApp, type CreateAppOptions } from "./app.js";
export { OrderFlowAuction, signSolverBid, generateNonce } from "./ofa.js";
export { confirmTransaction } from "./rpc.js";

import { createApp } from "./app.js";

const PORT = Number(process.env.PORT ?? 8787);
const { app } = createApp({ listen: true, port: PORT });
app.listen(PORT, () => {
  console.log(
    `Intent API listening on :${PORT} reactor=${process.env.REACTOR_ID ?? "none"} live_demo=${process.env.LIVE_DEMO === "true"}`,
  );
});
