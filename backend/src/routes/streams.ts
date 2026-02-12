import { Hono } from "hono";
import { prisma } from "../prisma";
import { auth } from "../auth";

export const streamRouter = new Hono<{
  Variables: {
    user: typeof auth.$Infer.Session.user | null;
    session: typeof auth.$Infer.Session.session | null;
  };
}>();

// Get all streams for a team
streamRouter.get("/", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: { message: "Unauthorized" } }, 401);

  const teamId = c.req.query("teamId");
  if (!teamId) return c.json({ error: { message: "teamId required" } }, 400);

  const streams = await prisma.stream.findMany({
    where: { teamId },
    include: { _count: { select: { tweets: true, folderTweets: true } } },
    orderBy: { createdAt: "desc" },
  });

  return c.json({ data: streams });
});

// Create a stream
streamRouter.post("/", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: { message: "Unauthorized" } }, 401);

  const body = await c.req.json();
  const stream = await prisma.stream.create({
    data: {
      name: body.name,
      description: body.description,
      rule: body.rule || null,
      isFolder: body.isFolder || false,
      teamId: body.teamId,
    },
  });

  return c.json({ data: stream });
});

// Update a stream
streamRouter.patch("/:id", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: { message: "Unauthorized" } }, 401);

  const id = c.req.param("id");
  const body = await c.req.json();
  const stream = await prisma.stream.update({
    where: { id },
    data: body,
  });

  return c.json({ data: stream });
});

// Delete a stream
streamRouter.delete("/:id", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: { message: "Unauthorized" } }, 401);

  const id = c.req.param("id");
  await prisma.stream.delete({ where: { id } });
  return c.json({ data: { success: true } });
});
