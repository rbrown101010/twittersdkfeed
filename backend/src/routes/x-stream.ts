import { Hono } from "hono";
import { prisma } from "../prisma";
import { auth } from "../auth";
import { env } from "../env";
import { query } from "@anthropic-ai/claude-agent-sdk";
import type { SDKMessage } from "@anthropic-ai/claude-agent-sdk";

export const xStreamRouter = new Hono<{
  Variables: {
    user: typeof auth.$Infer.Session.user | null;
    session: typeof auth.$Infer.Session.session | null;
  };
}>();

const RULES_URL = "https://api.x.com/2/tweets/search/stream/rules";
const STREAM_URL = "https://api.x.com/2/tweets/search/stream?tweet.fields=created_at,public_metrics,author_id&expansions=author_id&user.fields=name,username,public_metrics,profile_image_url";

const headers = {
  Authorization: `Bearer ${env.X_BEARER_TOKEN}`,
  "Content-Type": "application/json",
};

// Active stream connections
let activeStreamConnection: AbortController | null = null;

function startStreamListener() {
  if (activeStreamConnection) {
    activeStreamConnection.abort();
  }

  activeStreamConnection = new AbortController();
  const signal = activeStreamConnection.signal;

  (async () => {
    try {
      console.log("Connecting to X filtered stream...");
      const response = await fetch(STREAM_URL, {
        headers: { Authorization: `Bearer ${env.X_BEARER_TOKEN}` },
        signal,
      });

      if (!response.ok || !response.body) {
        console.error("Stream connect failed:", response.status, await response.text());
        return;
      }

      console.log("X stream connected! Listening for tweets...");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\r\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const data = JSON.parse(line);
            const tweetData = data.data;
            const authorData = data.includes?.users?.[0];
            const matchingRules = data.matching_rules || [];

            for (const rule of matchingRules) {
              const streamId = rule.tag;
              if (!streamId) continue;

              const existingTweet = await prisma.tweet.findFirst({
                where: { tweetId: tweetData.id, streamId },
              });
              if (existingTweet) continue;

              await prisma.tweet.create({
                data: {
                  tweetId: tweetData.id,
                  text: tweetData.text,
                  authorHandle: authorData?.username || "unknown",
                  authorName: authorData?.name || "Unknown",
                  authorFollowers: authorData?.public_metrics?.followers_count || 0,
                  authorAvatar: authorData?.profile_image_url || null,
                  likeCount: tweetData.public_metrics?.like_count || 0,
                  retweetCount: tweetData.public_metrics?.retweet_count || 0,
                  replyCount: tweetData.public_metrics?.reply_count || 0,
                  quoteCount: tweetData.public_metrics?.quote_count || 0,
                  impressionCount: tweetData.public_metrics?.impression_count || 0,
                  permalink: `https://x.com/${authorData?.username || "i"}/status/${tweetData.id}`,
                  tweetedAt: new Date(tweetData.created_at),
                  streamId,
                },
              });
              console.log(`Saved tweet ${tweetData.id} to stream ${streamId}`);
            }
          } catch (parseErr) {
            // Heartbeat or malformed line, skip
          }
        }
      }
    } catch (err: any) {
      if (err.name !== "AbortError") {
        console.error("Stream error:", err);
      }
    } finally {
      console.log("X stream disconnected.");
    }
  })();
}

// Auto-connect on startup if there are active rules
(async () => {
  try {
    const activeStreams = await prisma.stream.findMany({
      where: { isActive: true, ruleId: { not: null } },
    });
    if (activeStreams.length > 0) {
      console.log(`Found ${activeStreams.length} active streams, auto-connecting...`);
      startStreamListener();
    }
  } catch (e) {
    console.error("Auto-connect check failed:", e);
  }
})();

// Stream status
xStreamRouter.get("/status", async (c) => {
  return c.json({ data: { connected: activeStreamConnection !== null } });
});

// Add a rule to X API
xStreamRouter.post("/rules/add", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: { message: "Unauthorized" } }, 401);

  const { streamId } = await c.req.json();
  const stream = await prisma.stream.findUnique({ where: { id: streamId } });
  if (!stream || !stream.rule) return c.json({ error: { message: "Stream has no rule" } }, 400);

  try {
    const response = await fetch(RULES_URL, {
      method: "POST",
      headers,
      body: JSON.stringify({
        add: [{ value: stream.rule, tag: stream.id }],
      }),
    });
    const data = await response.json() as any;
    console.log("Add rule response:", JSON.stringify(data));

    if (data.data && data.data[0]?.id) {
      await prisma.stream.update({
        where: { id: streamId },
        data: { ruleId: data.data[0].id, isActive: true },
      });
      // Auto-start stream listener if not already running
      if (!activeStreamConnection) {
        startStreamListener();
      }
    }

    return c.json({ data });
  } catch (err) {
    console.error("Error adding rule:", err);
    return c.json({ error: { message: "Failed to add rule" } }, 500);
  }
});

// Delete a rule from X API
xStreamRouter.post("/rules/delete", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: { message: "Unauthorized" } }, 401);

  const { streamId } = await c.req.json();
  const stream = await prisma.stream.findUnique({ where: { id: streamId } });
  if (!stream || !stream.ruleId) return c.json({ error: { message: "No active rule" } }, 400);

  try {
    const response = await fetch(RULES_URL, {
      method: "POST",
      headers,
      body: JSON.stringify({
        delete: { ids: [stream.ruleId] },
      }),
    });
    const data = await response.json() as any;

    await prisma.stream.update({
      where: { id: streamId },
      data: { ruleId: null, isActive: false },
    });

    return c.json({ data });
  } catch (err) {
    console.error("Error deleting rule:", err);
    return c.json({ error: { message: "Failed to delete rule" } }, 500);
  }
});

// Get current rules from X API
xStreamRouter.get("/rules", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: { message: "Unauthorized" } }, 401);

  try {
    const response = await fetch(RULES_URL, { headers });
    const data = await response.json() as any;
    return c.json({ data: data.data || [] });
  } catch (err) {
    console.error("Error getting rules:", err);
    return c.json({ error: { message: "Failed to get rules" } }, 500);
  }
});

// Start listening to the stream
xStreamRouter.post("/connect", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: { message: "Unauthorized" } }, 401);

  startStreamListener();
  return c.json({ data: { connected: true } });
});

// Disconnect from stream
xStreamRouter.post("/disconnect", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: { message: "Unauthorized" } }, 401);

  if (activeStreamConnection) {
    activeStreamConnection.abort();
    activeStreamConnection = null;
  }

  return c.json({ data: { disconnected: true } });
});

// Generate rule from natural language using Claude
xStreamRouter.post("/generate-rule", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: { message: "Unauthorized" } }, 401);

  const { description, teamId } = await c.req.json();

  // Build env for Claude Agent SDK
  const projectId = process.env.VIBECODE_PROJECT_ID ?? process.env.EXPO_PUBLIC_VIBECODE_PROJECT_ID ?? "";
  const rawBaseUrl = process.env.ANTHROPIC_BASE_URL ?? "";
  let anthropicBaseUrl = rawBaseUrl || "https://api.anthropic.com.proxy.vibecodeapp.com";

  if (projectId) {
    try {
      const parsed = new URL(anthropicBaseUrl);
      parsed.username = projectId;
      parsed.password = projectId;
      anthropicBaseUrl = parsed.toString().replace(/\/$/, "");
    } catch {}
  }

  const userKey = process.env.USER_ANTHROPIC_API_KEY;
  const apiKey = userKey || process.env.ANTHROPIC_API_KEY || "";
  const baseUrl = userKey ? "https://api.anthropic.com" : anthropicBaseUrl;

  const prompt = `You are an expert at building Twitter/X API v2 filtered stream rules. Convert this natural language description into a valid X API filter rule.

Description: "${description}"

Available operators:
- Keywords: just the word (e.g., "vibecode")
- Exact phrase: "quoted phrase"
- from: (specific user, e.g., from:elonmusk)
- to: (replies to user)
- @mentions (mentioning a user)
- #hashtag
- has:links, has:images, has:media, has:videos
- is:retweet, is:reply, is:quote
- lang: (language, e.g., lang:en)
- -keyword (negation, excludes tweets with keyword)
- Boolean: AND (space), OR, NOT (dash prefix)
- Grouping: parentheses ()

Rules:
- Multiple words separated by space = AND
- Use OR between alternatives
- Group with parentheses
- Negate with - prefix
- Max 512 characters per rule
- is:retweet can be negated to exclude retweets: -is:retweet

RESPOND WITH ONLY THE RULE. NO EXPLANATION. Just the raw rule string.`;

  try {
    let ruleText = "";
    const queryIterator = query({
      prompt,
      options: {
        permissionMode: "bypassPermissions",
        allowDangerouslySkipPermissions: true,
        maxTurns: 1,
        env: {
          ...process.env as Record<string, string>,
          ANTHROPIC_API_KEY: apiKey,
          ANTHROPIC_BASE_URL: baseUrl,
          PATH: process.env.PATH ?? "",
        },
      },
    });

    for await (const event of queryIterator as AsyncIterable<SDKMessage>) {
      if (event.type === "assistant") {
        const msg = (event as any).message;
        if (msg?.content) {
          for (const block of msg.content) {
            if (block.type === "text") {
              ruleText += block.text;
            }
          }
        }
      }
    }

    return c.json({ data: { rule: ruleText.trim() } });
  } catch (err) {
    console.error("Error generating rule:", err);
    return c.json({ error: { message: "Failed to generate rule" } }, 500);
  }
});
