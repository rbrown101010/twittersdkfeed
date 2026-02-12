import { Hono } from "hono";
import { prisma } from "../prisma";

const app = new Hono();

// Get all tags for a team
app.get("/", async (c) => {
  const teamId = c.req.query("teamId");
  if (!teamId) {
    return c.json({ error: { message: "teamId required" } }, 400);
  }

  const tags = await prisma.tag.findMany({
    where: { teamId },
    orderBy: { name: "asc" },
  });

  return c.json({ data: tags });
});

// Create a new tag
app.post("/", async (c) => {
  const body = await c.req.json();
  const { name, color, teamId } = body;

  if (!name || !teamId) {
    return c.json({ error: { message: "name and teamId required" } }, 400);
  }

  // Check if tag already exists
  const existing = await prisma.tag.findUnique({
    where: { name_teamId: { name, teamId } },
  });

  if (existing) {
    return c.json({ data: existing });
  }

  const tag = await prisma.tag.create({
    data: {
      name,
      color: color || "#6b7280",
      teamId,
    },
  });

  return c.json({ data: tag });
});

// Delete a tag
app.delete("/:id", async (c) => {
  const id = c.req.param("id");

  await prisma.tag.delete({
    where: { id },
  });

  return c.json({ data: { success: true } });
});

// Add tag to tweet
app.post("/add-to-tweet", async (c) => {
  const body = await c.req.json();
  const { tweetId, tagId } = body;

  if (!tweetId || !tagId) {
    return c.json({ error: { message: "tweetId and tagId required" } }, 400);
  }

  // Check if already exists
  const existing = await prisma.tweetTag.findUnique({
    where: { tweetId_tagId: { tweetId, tagId } },
  });

  if (existing) {
    return c.json({ data: existing });
  }

  const tweetTag = await prisma.tweetTag.create({
    data: { tweetId, tagId },
  });

  return c.json({ data: tweetTag });
});

// Remove tag from tweet
app.post("/remove-from-tweet", async (c) => {
  const body = await c.req.json();
  const { tweetId, tagId } = body;

  if (!tweetId || !tagId) {
    return c.json({ error: { message: "tweetId and tagId required" } }, 400);
  }

  await prisma.tweetTag.deleteMany({
    where: { tweetId, tagId },
  });

  return c.json({ data: { success: true } });
});

// Get tags for a specific tweet
app.get("/for-tweet/:tweetId", async (c) => {
  const tweetId = c.req.param("tweetId");

  const tweetTags = await prisma.tweetTag.findMany({
    where: { tweetId },
    include: { tag: true },
  });

  const tags = tweetTags.map((tt) => tt.tag);
  return c.json({ data: tags });
});

// Add tag by name (creates if doesn't exist) - useful for agent
app.post("/add-by-name", async (c) => {
  const body = await c.req.json();
  const { tweetId, tagName, teamId, color } = body;

  if (!tweetId || !tagName || !teamId) {
    return c.json({ error: { message: "tweetId, tagName, and teamId required" } }, 400);
  }

  // Find or create tag
  let tag = await prisma.tag.findUnique({
    where: { name_teamId: { name: tagName, teamId } },
  });

  if (!tag) {
    tag = await prisma.tag.create({
      data: {
        name: tagName,
        color: color || "#6b7280",
        teamId,
      },
    });
  }

  // Check if already tagged
  const existing = await prisma.tweetTag.findUnique({
    where: { tweetId_tagId: { tweetId, tagId: tag.id } },
  });

  if (!existing) {
    await prisma.tweetTag.create({
      data: { tweetId, tagId: tag.id },
    });
  }

  return c.json({ data: tag });
});

export default app;
