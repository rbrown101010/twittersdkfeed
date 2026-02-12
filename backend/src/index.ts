import "@vibecodeapp/proxy"; // DO NOT REMOVE OTHERWISE VIBECODE PROXY WILL NOT WORK
import { Hono } from "hono";
import { cors } from "hono/cors";
import "./env";
import { auth } from "./auth";
import { logger } from "hono/logger";
import { streamRouter } from "./routes/streams";
import { tweetRouter } from "./routes/tweets";
import { folderRouter } from "./routes/folders";
import { documentRouter } from "./routes/documents";
import { chatRouter } from "./routes/chat";
import { teamRouter } from "./routes/teams";
import { xStreamRouter } from "./routes/x-stream";
import tagRouter from "./routes/tags";

const app = new Hono<{
  Variables: {
    user: typeof auth.$Infer.Session.user | null;
    session: typeof auth.$Infer.Session.session | null;
  };
}>();

// CORS middleware - validates origin against allowlist
const allowed = [
  /^http:\/\/localhost(:\d+)?$/,
  /^http:\/\/127\.0\.0\.1(:\d+)?$/,
  /^https:\/\/[a-z0-9-]+\.dev\.vibecode\.run$/,
  /^https:\/\/[a-z0-9-]+\.vibecode\.run$/,
  /^https:\/\/[a-z0-9-]+\.vibecodeapp\.com$/,
];

app.use(
  "*",
  cors({
    origin: (origin) => (origin && allowed.some((re) => re.test(origin)) ? origin : null),
    credentials: true,
  })
);

// Logging
app.use("*", logger());

// Auth middleware
app.use("*", async (c, next) => {
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!session) {
    c.set("user", null);
    c.set("session", null);
    await next();
    return;
  }
  c.set("user", session.user);
  c.set("session", session.session);
  await next();
});

// Auth handler
app.on(["GET", "POST"], "/api/auth/*", (c) => auth.handler(c.req.raw));

// Health check endpoint
app.get("/health", (c) => c.json({ status: "ok" }));

// Routes
app.route("/api/teams", teamRouter);
app.route("/api/streams", streamRouter);
app.route("/api/tweets", tweetRouter);
app.route("/api/folders", folderRouter);
app.route("/api/documents", documentRouter);
app.route("/api/chat", chatRouter);
app.route("/api/x-stream", xStreamRouter);
app.route("/api/tags", tagRouter);

const port = Number(process.env.PORT) || 3000; // StreamDeck backend

export default {
  port,
  fetch: app.fetch,
};
