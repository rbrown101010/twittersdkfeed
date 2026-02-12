import { Hono } from "hono";
import { prisma } from "../prisma";
import { auth } from "../auth";

export const tweetRouter = new Hono<{
  Variables: {
    user: typeof auth.$Infer.Session.user | null;
    session: typeof auth.$Infer.Session.session | null;
  };
}>();

// Get tweets for a stream
tweetRouter.get("/", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: { message: "Unauthorized" } }, 401);

  const streamId = c.req.query("streamId");
  if (!streamId) return c.json({ error: { message: "streamId required" } }, 400);

  const page = parseInt(c.req.query("page") || "1");
  const limit = parseInt(c.req.query("limit") || "50");

  const stream = await prisma.stream.findUnique({ where: { id: streamId } });
  if (!stream) return c.json({ error: { message: "Stream not found" } }, 404);

  let tweets;
  if (stream.isFolder) {
    // For folders, get tweets via FolderTweet join
    const folderTweets = await prisma.folderTweet.findMany({
      where: { folderId: streamId },
      include: { tweet: { include: { stream: true, tags: { include: { tag: true } } } } },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    });
    tweets = folderTweets.map((ft) => ({
      ...ft.tweet,
      tags: ft.tweet.tags.map((t) => t.tag),
    }));
  } else {
    const rawTweets = await prisma.tweet.findMany({
      where: { streamId },
      include: { tags: { include: { tag: true } } },
      orderBy: { tweetedAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    });
    tweets = rawTweets.map((t) => ({
      ...t,
      tags: t.tags.map((tt) => tt.tag),
    }));
  }

  return c.json({ data: tweets });
});

// Search tweets across streams
tweetRouter.get("/search", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: { message: "Unauthorized" } }, 401);

  const teamId = c.req.query("teamId");
  const query = c.req.query("q") || "";
  const streamIds = c.req.query("streamIds")?.split(",").filter(Boolean);

  if (!teamId) return c.json({ error: { message: "teamId required" } }, 400);

  const where: any = {
    stream: { teamId },
  };

  if (streamIds && streamIds.length > 0) {
    where.streamId = { in: streamIds };
  }

  if (query) {
    where.OR = [
      { text: { contains: query } },
      { authorHandle: { contains: query } },
      { authorName: { contains: query } },
    ];
  }

  const tweets = await prisma.tweet.findMany({
    where,
    orderBy: { tweetedAt: "desc" },
    take: 100,
    include: { stream: true },
  });

  return c.json({ data: tweets });
});
