import "./config.js";
import cors from "cors";
import cookieParser from "cookie-parser";
import express from "express";
import { createServer } from "node:http";
import { healthCheckResponseSchema } from "@workspace/shared";
import { authRouter } from "./auth/routes.js";
import { orgsRouter } from "./orgs/routes.js";
import { projectsRouter } from "./projects/routes.js";
import { ticketsRouter } from "./tickets/routes.js";
import { API_PORT } from "./config.js";
import { runHealthChecks } from "./health.js";
import { requestTiming } from "./lib/request-timing.js";
import { initSocket } from "./ws.js";

const app = express();

app.use(
  cors({
    origin: process.env.WEB_URL ?? "http://localhost:3000",
    credentials: true,
  }),
);
app.use(requestTiming);
app.use(express.json());
app.use(cookieParser());

app.get("/", (_req, res) => {
  res.json({
    name: "team-workspace-api",
    health: "/api/v1/health",
  });
});

app.use("/api/v1/auth", authRouter);
app.use("/api/v1/orgs", orgsRouter);
app.use("/api/v1/projects", projectsRouter);
app.use("/api/v1/tickets", ticketsRouter);

app.get("/api/v1/health", async (_req, res) => {
  const payload = await runHealthChecks();
  const parsed = healthCheckResponseSchema.safeParse(payload);
  const body = parsed.success ? parsed.data : payload;
  const httpStatus = body.status === "ok" ? 200 : body.status === "degraded" ? 200 : 503;
  res.status(httpStatus).json(body);
});

const server = createServer(app);
initSocket(server);

server.listen(API_PORT, () => {
  console.log(`[api] listening on http://localhost:${API_PORT}`);
  console.log(`[api] health: http://localhost:${API_PORT}/api/v1/health`);
});
