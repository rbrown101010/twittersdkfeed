import { Hono } from "hono";
import { prisma } from "../prisma";
import { auth } from "../auth";

export const documentRouter = new Hono<{
  Variables: {
    user: typeof auth.$Infer.Session.user | null;
    session: typeof auth.$Infer.Session.session | null;
  };
}>();

// Get all documents for a team
documentRouter.get("/", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: { message: "Unauthorized" } }, 401);

  const teamId = c.req.query("teamId");
  if (!teamId) return c.json({ error: { message: "teamId required" } }, 400);

  const documents = await prisma.document.findMany({
    where: { teamId },
    orderBy: { createdAt: "desc" },
  });

  return c.json({ data: documents });
});

// Get single document
documentRouter.get("/:id", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: { message: "Unauthorized" } }, 401);

  const id = c.req.param("id");
  const document = await prisma.document.findUnique({ where: { id } });
  if (!document) return c.json({ error: { message: "Not found" } }, 404);

  return c.json({ data: document });
});

// Create document
documentRouter.post("/", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: { message: "Unauthorized" } }, 401);

  const body = await c.req.json();
  const document = await prisma.document.create({
    data: {
      title: body.title,
      content: body.content,
      teamId: body.teamId,
    },
  });

  return c.json({ data: document });
});

// Update document
documentRouter.patch("/:id", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: { message: "Unauthorized" } }, 401);

  const id = c.req.param("id");
  const body = await c.req.json();
  const document = await prisma.document.update({
    where: { id },
    data: body,
  });

  return c.json({ data: document });
});

// Delete document
documentRouter.delete("/:id", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: { message: "Unauthorized" } }, 401);

  const id = c.req.param("id");
  await prisma.document.delete({ where: { id } });
  return c.json({ data: { success: true } });
});
