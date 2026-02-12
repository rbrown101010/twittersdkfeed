import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { prisma } from "../prisma";
import { auth } from "../auth";

export const chatRouter = new Hono<{
  Variables: {
    user: typeof auth.$Infer.Session.user | null;
    session: typeof auth.$Infer.Session.session | null;
  };
}>();

// Get chat history
chatRouter.get("/history", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: { message: "Unauthorized" } }, 401);

  const teamId = c.req.query("teamId");
  if (!teamId) return c.json({ error: { message: "teamId required" } }, 400);

  const messages = await prisma.chatMessage.findMany({
    where: { teamId },
    orderBy: { createdAt: "asc" },
    take: 100,
    include: { user: { select: { name: true, email: true } } },
  });

  return c.json({ data: messages });
});

// Send a chat message - streams response via SSE
chatRouter.post("/send", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: { message: "Unauthorized" } }, 401);

  const body = await c.req.json();
  const { message, teamId, mentionedStreams } = body;

  // Save user message
  await prisma.chatMessage.create({
    data: { role: "user", content: message, userId: user.id, teamId },
  });

  // Build context from tweets
  let tweetContext = "";
  let streamFilter = "";

  if (mentionedStreams && mentionedStreams.length > 0) {
    const streams = await prisma.stream.findMany({
      where: { id: { in: mentionedStreams }, teamId },
    });
    streamFilter = streams.map((s) => s.name).join(", ");

    for (const stream of streams) {
      let tweets;
      if (stream.isFolder) {
        const folderTweets = await prisma.folderTweet.findMany({
          where: { folderId: stream.id },
          include: { tweet: { include: { tags: { include: { tag: true } } } } },
          orderBy: { createdAt: "desc" },
          take: 50,
        });
        tweets = folderTweets.map((ft) => ({
          ...ft.tweet,
          tags: ft.tweet.tags.map((t) => t.tag),
        }));
      } else {
        const rawTweets = await prisma.tweet.findMany({
          where: { streamId: stream.id },
          include: { tags: { include: { tag: true } } },
          orderBy: { tweetedAt: "desc" },
          take: 50,
        });
        tweets = rawTweets.map((t) => ({
          ...t,
          tags: t.tags.map((tt) => tt.tag),
        }));
      }

      if (tweets.length > 0) {
        tweetContext += `\n\n=== Tweets from "${stream.name}" stream ===\n`;
        for (const t of tweets) {
          const tagStr = t.tags?.length ? ` [Tags: ${t.tags.map((tag: { name: string }) => tag.name).join(", ")}]` : "";
          tweetContext += `\n[TweetID: ${t.id}] [@${t.authorHandle} (${t.authorName}, ${t.authorFollowers} followers)] ${t.text} | Likes: ${t.likeCount}, RTs: ${t.retweetCount}, Replies: ${t.replyCount} | ${t.permalink} | ${t.tweetedAt.toISOString()}${tagStr}\n`;
        }
      }
    }
  } else {
    const rawTweets = await prisma.tweet.findMany({
      where: { stream: { teamId } },
      orderBy: { tweetedAt: "desc" },
      take: 100,
      include: { stream: true, tags: { include: { tag: true } } },
    });

    if (rawTweets.length > 0) {
      tweetContext = "\n\n=== Recent tweets from all streams ===\n";
      for (const t of rawTweets) {
        const tagStr = t.tags?.length ? ` [Tags: ${t.tags.map((tt) => tt.tag.name).join(", ")}]` : "";
        tweetContext += `\n[TweetID: ${t.id}] [Stream: "${t.stream.name}"] [@${t.authorHandle} (${t.authorName}, ${t.authorFollowers} followers)] ${t.text} | Likes: ${t.likeCount}, RTs: ${t.retweetCount}, Replies: ${t.replyCount} | ${t.permalink} | ${t.tweetedAt.toISOString()}${tagStr}\n`;
      }
    }
  }

  // Get existing documents
  const docs = await prisma.document.findMany({
    where: { teamId },
    orderBy: { createdAt: "desc" },
    take: 10,
  });
  let docContext = "";
  if (docs.length > 0) {
    docContext = "\n\n=== Existing documents ===\n";
    for (const d of docs) {
      docContext += `- "${d.title}" (created ${d.createdAt.toISOString()})\n`;
    }
  }

  // Get existing streams
  const existingStreams = await prisma.stream.findMany({
    where: { teamId, isFolder: false, name: { not: "__imported__" } },
    orderBy: { name: "asc" },
  });
  let streamContext = "";
  if (existingStreams.length > 0) {
    streamContext = "\n\n=== Existing streams (you can update their rules) ===\n";
    for (const s of existingStreams) {
      streamContext += `- "${s.name}" (StreamID: ${s.id}) | Current rule: ${s.rule || "(no rule)"} | Active: ${s.isActive ? "yes" : "no"}\n`;
    }
  }

  // Get existing tags
  const existingTags = await prisma.tag.findMany({
    where: { teamId },
    orderBy: { name: "asc" },
  });
  let tagContext = "";
  if (existingTags.length > 0) {
    tagContext = "\n\n=== Existing tags ===\n";
    tagContext += existingTags.map((t) => t.name).join(", ");
  }

  // Get existing folders with contents
  const existingFolders = await prisma.stream.findMany({
    where: { teamId, isFolder: true },
    orderBy: { name: "asc" },
    include: {
      folderTweets: {
        include: { tweet: { include: { tags: { include: { tag: true } } } } },
        orderBy: { createdAt: "desc" },
        take: 30,
      },
    },
  });
  let folderContext = "";
  if (existingFolders.length > 0) {
    folderContext = "\n\n=== Existing folders and their contents ===\n";
    for (const folder of existingFolders) {
      folderContext += `\n--- Folder: "${folder.name}" (FolderID: ${folder.id}) ---\n`;
      if (folder.folderTweets.length === 0) {
        folderContext += "(empty folder)\n";
      } else {
        for (const ft of folder.folderTweets) {
          const t = ft.tweet;
          const tagStr = t.tags?.length ? ` [Tags: ${t.tags.map((tt) => tt.tag.name).join(", ")}]` : "";
          folderContext += `[TweetID: ${t.id}] [@${t.authorHandle} (${t.authorName}, ${t.authorFollowers} followers)] ${t.text} | Likes: ${t.likeCount}, RTs: ${t.retweetCount} | ${t.permalink}${tagStr}\n`;
        }
      }
    }
  }

  const systemPrompt = `You are an AI assistant for a social media monitoring tool called StreamDeck. You help analyze tweets, identify trends, write reports, and create content strategies.

You have access to a database of tweets captured from Twitter/X streams. ${streamFilter ? `The user is asking about tweets from: ${streamFilter}` : "No specific stream was mentioned, so consider all tweets."}

${tweetContext}
${docContext}
${streamContext}
${tagContext}
${folderContext}

IMPORTANT INSTRUCTIONS:
- When referencing a specific tweet, include a markdown link using the tweet's permalink: [@username](permalink)
- When creating a report/document, use this format:
---DOCUMENT_START---
TITLE: [title]
[content in markdown]
---DOCUMENT_END---
- When tagging tweets:
---TAG_ADD---
TWEET_ID: [TweetID]
TAG_NAME: [tag name]
---TAG_END---
- When adding tweets to folders by URL:
---FOLDER_ADD_URL---
TWEET_URL: [full tweet URL]
FOLDER_ID: [FolderID]
FOLDER_NAME: [optional - folder name if creating new]
---FOLDER_END---
- When adding tweets already in database to folders:
---FOLDER_ADD---
TWEET_ID: [TweetID]
FOLDER_ID: [FolderID]
FOLDER_NAME: [optional]
---FOLDER_END---
- When creating a stream:
---STREAM_CREATE---
NAME: [name]
RULE: [X API filter rule]
---STREAM_END---
- When updating a stream rule:
---STREAM_UPDATE---
STREAM_ID: [StreamID]
NEW_RULE: [new rule]
---STREAM_END---

X API filter syntax: keywords, from:user, @mention, #hashtag, has:media, is:retweet, lang:en, OR, AND (space), NOT (-), parentheses for grouping.`;

  // Build API URL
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

  return streamSSE(c, async (stream) => {
    const abortController = new AbortController();
    const timeout = setTimeout(() => abortController.abort(), 5 * 60 * 1000);

    try {
      let fullResponse = "";

      // Call Anthropic API directly instead of using Claude Agent SDK
      const response = await fetch(`${baseUrl}/v1/messages`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 4096,
          stream: true,
          system: systemPrompt,
          messages: [{ role: "user", content: message }],
        }),
        signal: abortController.signal,
      });

      if (!response.ok) {
        const errText = await response.text();
        console.error("Anthropic API error:", response.status, errText);
        throw new Error(`Anthropic API error: ${response.status}`);
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error("No response body");

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const data = line.slice(6);
            if (data === "[DONE]") continue;

            try {
              const parsed = JSON.parse(data);
              if (parsed.type === "content_block_delta" && parsed.delta?.text) {
                fullResponse += parsed.delta.text;
                await stream.writeSSE({
                  data: JSON.stringify({ text: parsed.delta.text }),
                  event: "message",
                });
              }
            } catch {}
          }
        }
      }

      // Process response for actions
      let savedDocId: string | null = null;

      // Check for document
      const docMatch = fullResponse.match(/---DOCUMENT_START---\s*\nTITLE:\s*(.+?)\n([\s\S]*?)---DOCUMENT_END---/);
      if (docMatch) {
        const doc = await prisma.document.create({
          data: { title: docMatch[1].trim(), content: docMatch[2].trim(), teamId },
        });
        savedDocId = doc.id;
      }

      // Check for stream create
      const streamMatch = fullResponse.match(/---STREAM_CREATE---\s*\nNAME:\s*(.+?)\nRULE:\s*(.+?)\n---STREAM_END---/);
      if (streamMatch) {
        const streamName = streamMatch[1].trim();
        const streamRule = streamMatch[2].trim();
        const newStream = await prisma.stream.create({
          data: { name: streamName, rule: streamRule, description: "Created by AI", teamId, isFolder: false, isActive: true },
        });

        try {
          const bearerToken = process.env.X_BEARER_TOKEN;
          if (bearerToken) {
            const xRes = await fetch("https://api.x.com/2/tweets/search/stream/rules", {
              method: "POST",
              headers: { "Authorization": `Bearer ${bearerToken}`, "Content-Type": "application/json" },
              body: JSON.stringify({ add: [{ value: streamRule, tag: newStream.id }] }),
            });
            const xData = await xRes.json() as { data?: { id: string }[] };
            if (xData.data?.[0]?.id) {
              await prisma.stream.update({ where: { id: newStream.id }, data: { ruleId: xData.data[0].id } });
            }
          }
        } catch (e) { console.error("X API error:", e); }

        await stream.writeSSE({ data: JSON.stringify({ streamCreated: { id: newStream.id, name: streamName, rule: streamRule } }), event: "message" });
      }

      // Check for stream update
      const streamUpdateMatch = fullResponse.match(/---STREAM_UPDATE---\s*\n([\s\S]*?)---STREAM_END---/);
      if (streamUpdateMatch) {
        const block = streamUpdateMatch[1];
        const streamId = block.match(/STREAM_ID:\s*(.+)/)?.[1]?.trim();
        const newRule = block.match(/NEW_RULE:\s*(.+)/)?.[1]?.trim();

        if (streamId && newRule) {
          const existing = await prisma.stream.findUnique({ where: { id: streamId } });
          if (existing) {
            const bearerToken = process.env.X_BEARER_TOKEN;
            if (bearerToken && existing.ruleId) {
              try {
                await fetch("https://api.x.com/2/tweets/search/stream/rules", {
                  method: "POST",
                  headers: { "Authorization": `Bearer ${bearerToken}`, "Content-Type": "application/json" },
                  body: JSON.stringify({ delete: { ids: [existing.ruleId] } }),
                });
              } catch {}
            }

            let newRuleId: string | null = null;
            if (bearerToken) {
              try {
                const xRes = await fetch("https://api.x.com/2/tweets/search/stream/rules", {
                  method: "POST",
                  headers: { "Authorization": `Bearer ${bearerToken}`, "Content-Type": "application/json" },
                  body: JSON.stringify({ add: [{ value: newRule, tag: streamId }] }),
                });
                const xData = await xRes.json() as { data?: { id: string }[] };
                newRuleId = xData.data?.[0]?.id || null;
              } catch {}
            }

            await prisma.stream.update({ where: { id: streamId }, data: { rule: newRule, ruleId: newRuleId, isActive: true } });
            await stream.writeSSE({ data: JSON.stringify({ streamUpdated: { id: streamId, name: existing.name, newRule } }), event: "message" });
          }
        }
      }

      // Check for tags
      const tagMatches = fullResponse.matchAll(/---TAG_ADD---\s*\nTWEET_ID:\s*(.+?)\nTAG_NAME:\s*(.+?)\n---TAG_END---/g);
      for (const match of tagMatches) {
        const tweetId = match[1].trim();
        const tagName = match[2].trim();
        try {
          let tag = await prisma.tag.findUnique({ where: { name_teamId: { name: tagName, teamId } } });
          if (!tag) {
            const colors = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#3b82f6", "#8b5cf6"];
            tag = await prisma.tag.create({ data: { name: tagName, color: colors[Math.floor(Math.random() * colors.length)], teamId } });
          }
          const exists = await prisma.tweetTag.findUnique({ where: { tweetId_tagId: { tweetId, tagId: tag.id } } });
          if (!exists) await prisma.tweetTag.create({ data: { tweetId, tagId: tag.id } });
        } catch {}
      }

      // Check for folder adds
      const folderMatches = fullResponse.matchAll(/---FOLDER_ADD---\s*\n([\s\S]*?)---FOLDER_END---/g);
      for (const match of folderMatches) {
        const block = match[1];
        const tweetId = block.match(/TWEET_ID:\s*(.+)/)?.[1]?.trim();
        let folderId = block.match(/FOLDER_ID:\s*(.+)/)?.[1]?.trim();
        const folderName = block.match(/FOLDER_NAME:\s*(.+)/)?.[1]?.trim();

        if (tweetId && (folderId || folderName)) {
          try {
            if (!folderId && folderName) {
              let folder = await prisma.stream.findFirst({ where: { teamId, name: folderName, isFolder: true } });
              if (!folder) folder = await prisma.stream.create({ data: { name: folderName, teamId, isFolder: true, isActive: false, rule: null } });
              folderId = folder.id;
            }
            if (folderId) {
              const exists = await prisma.folderTweet.findUnique({ where: { tweetId_folderId: { tweetId, folderId } } });
              if (!exists) await prisma.folderTweet.create({ data: { tweetId, folderId } });
            }
          } catch {}
        }
      }

      // Check for folder URL adds
      const folderUrlMatches = fullResponse.matchAll(/---FOLDER_ADD_URL---\s*\n([\s\S]*?)---FOLDER_END---/g);
      for (const match of folderUrlMatches) {
        const block = match[1];
        const tweetUrl = block.match(/TWEET_URL:\s*(.+)/)?.[1]?.trim();
        let folderId = block.match(/FOLDER_ID:\s*(.+)/)?.[1]?.trim();
        const folderName = block.match(/FOLDER_NAME:\s*(.+)/)?.[1]?.trim();

        const urlMatch = tweetUrl?.match(/(?:twitter\.com|x\.com)\/\w+\/status\/(\d+)/);
        if (!urlMatch) continue;
        const twitterId = urlMatch[1];

        if (twitterId && (folderId || folderName)) {
          try {
            if (!folderId && folderName) {
              let folder = await prisma.stream.findFirst({ where: { teamId, name: folderName, isFolder: true } });
              if (!folder) folder = await prisma.stream.create({ data: { name: folderName, teamId, isFolder: true, isActive: false, rule: null } });
              folderId = folder.id;
            }

            const targetFolder = folderId ? await prisma.stream.findUnique({ where: { id: folderId } }) : null;
            if (!targetFolder) continue;

            let tweet = await prisma.tweet.findFirst({ where: { tweetId: twitterId } });
            if (!tweet) {
              const bearerToken = process.env.X_BEARER_TOKEN;
              if (!bearerToken) continue;

              const res = await fetch(
                `https://api.twitter.com/2/tweets/${twitterId}?tweet.fields=created_at,public_metrics,author_id&expansions=author_id&user.fields=name,username,public_metrics,profile_image_url`,
                { headers: { Authorization: `Bearer ${bearerToken}` } }
              );
              if (!res.ok) continue;

              const data = await res.json() as any;
              const tweetData = data.data;
              const authorData = data.includes?.users?.[0];

              let importStream = await prisma.stream.findFirst({ where: { teamId: targetFolder.teamId, name: "__imported__" } });
              if (!importStream) importStream = await prisma.stream.create({ data: { name: "__imported__", teamId: targetFolder.teamId, isActive: false, rule: null } });

              tweet = await prisma.tweet.create({
                data: {
                  tweetId: twitterId,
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
                  permalink: `https://x.com/${authorData?.username || "i"}/status/${twitterId}`,
                  tweetedAt: new Date(tweetData.created_at),
                  streamId: importStream.id,
                },
              });
            }

            const exists = await prisma.folderTweet.findUnique({ where: { tweetId_folderId: { tweetId: tweet.id, folderId: folderId! } } });
            if (!exists) await prisma.folderTweet.create({ data: { tweetId: tweet.id, folderId: folderId! } });
          } catch {}
        }
      }

      // Save assistant message
      await prisma.chatMessage.create({
        data: { role: "assistant", content: fullResponse, teamId },
      });

      await stream.writeSSE({
        data: JSON.stringify({ done: true, savedDocId }),
        event: "done",
      });
    } catch (err) {
      console.error("Chat error:", err);
      await stream.writeSSE({
        data: JSON.stringify({ error: "Failed to generate response" }),
        event: "error",
      });
    } finally {
      clearTimeout(timeout);
    }
  });
});

// Clear chat history
chatRouter.delete("/history", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: { message: "Unauthorized" } }, 401);

  const teamId = c.req.query("teamId");
  if (!teamId) return c.json({ error: { message: "teamId required" } }, 400);

  await prisma.chatMessage.deleteMany({ where: { teamId } });
  return c.json({ data: { success: true } });
});
