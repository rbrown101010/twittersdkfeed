import { Hono } from "hono";
import { prisma } from "../prisma";
import { auth } from "../auth";
import { env } from "../env";

export const folderRouter = new Hono<{
  Variables: {
    user: typeof auth.$Infer.Session.user | null;
    session: typeof auth.$Infer.Session.session | null;
  };
}>();

// Add tweet to folder
folderRouter.post("/add-tweet", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: { message: "Unauthorized" } }, 401);

  const { tweetId, folderId } = await c.req.json();

  const existing = await prisma.folderTweet.findUnique({
    where: { tweetId_folderId: { tweetId, folderId } },
  });
  if (existing) return c.json({ data: existing });

  const folderTweet = await prisma.folderTweet.create({
    data: { tweetId, folderId },
  });

  return c.json({ data: folderTweet });
});

// Remove tweet from folder
folderRouter.post("/remove-tweet", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: { message: "Unauthorized" } }, 401);

  const { tweetId, folderId } = await c.req.json();

  try {
    await prisma.folderTweet.delete({
      where: { tweetId_folderId: { tweetId, folderId } },
    });
  } catch (err) {
    // Already deleted or doesn't exist
    console.log("Tweet not in folder or already removed:", err);
  }

  return c.json({ data: { success: true } });
});

// Paste tweet URL into folder - fetches tweet data from X API
folderRouter.post("/paste-url", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: { message: "Unauthorized" } }, 401);

  const { url, folderId } = await c.req.json();

  // Extract tweet ID from URL
  const match = url.match(/(?:twitter\.com|x\.com)\/\w+\/status\/(\d+)/);
  if (!match) return c.json({ error: { message: "Invalid tweet URL" } }, 400);

  const twitterId = match[1];

  // Check if we already have this tweet
  let tweet = await prisma.tweet.findFirst({ where: { tweetId: twitterId } });

  if (!tweet) {
    // Fetch from X API
    try {
      const response = await fetch(
        `https://api.twitter.com/2/tweets/${twitterId}?tweet.fields=created_at,public_metrics,author_id&expansions=author_id&user.fields=name,username,public_metrics,profile_image_url`,
        {
          headers: {
            Authorization: `Bearer ${env.X_BEARER_TOKEN}`,
          },
        }
      );

      if (!response.ok) {
        const errText = await response.text();
        console.error("X API error:", errText);
        return c.json({ error: { message: "Failed to fetch tweet from X API" } }, 400);
      }

      const data = await response.json() as any;
      const tweetData = data.data;
      const authorData = data.includes?.users?.[0];

      // Get the folder to know the team
      const folder = await prisma.stream.findUnique({ where: { id: folderId } });
      if (!folder) return c.json({ error: { message: "Folder not found" } }, 404);

      // For URL-pasted tweets, we'll create them under a special "imported" stream
      let importStream = await prisma.stream.findFirst({
        where: { teamId: folder.teamId, name: "__imported__" },
      });
      if (!importStream) {
        importStream = await prisma.stream.create({
          data: { name: "__imported__", teamId: folder.teamId, isActive: false, rule: null },
        });
      }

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
    } catch (err) {
      console.error("Error fetching tweet:", err);
      return c.json({ error: { message: "Failed to fetch tweet" } }, 500);
    }
  }

  // Add to folder
  const existing = await prisma.folderTweet.findUnique({
    where: { tweetId_folderId: { tweetId: tweet.id, folderId } },
  });
  if (!existing) {
    await prisma.folderTweet.create({
      data: { tweetId: tweet.id, folderId },
    });
  }

  return c.json({ data: tweet });
});
