import { Hono } from "hono";
import { prisma } from "../prisma";
import { auth } from "../auth";

export const teamRouter = new Hono<{
  Variables: {
    user: typeof auth.$Infer.Session.user | null;
    session: typeof auth.$Infer.Session.session | null;
  };
}>();

// Get user's teams
teamRouter.get("/", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: { message: "Unauthorized" } }, 401);

  const memberships = await prisma.teamMember.findMany({
    where: { userId: user.id },
    include: { team: { include: { members: { include: { user: true } } } } },
  });

  return c.json({ data: memberships.map((m) => ({ ...m.team, role: m.role })) });
});

// Create team
teamRouter.post("/", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: { message: "Unauthorized" } }, 401);

  const body = await c.req.json();
  const team = await prisma.team.create({
    data: {
      name: body.name,
      members: {
        create: { userId: user.id, role: "owner" },
      },
    },
    include: { members: { include: { user: true } } },
  });

  return c.json({ data: team });
});

// Invite member by email
teamRouter.post("/:teamId/invite", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: { message: "Unauthorized" } }, 401);

  const teamId = c.req.param("teamId");
  const body = await c.req.json();

  // Check if requester is owner/admin
  const membership = await prisma.teamMember.findUnique({
    where: { userId_teamId: { userId: user.id, teamId } },
  });
  if (!membership || !["owner", "admin"].includes(membership.role)) {
    return c.json({ error: { message: "Not authorized to invite" } }, 403);
  }

  // Find user by email
  const invitee = await prisma.user.findUnique({ where: { email: body.email } });
  if (!invitee) return c.json({ error: { message: "User not found. They need to sign up first." } }, 404);

  // Check if already member
  const existing = await prisma.teamMember.findUnique({
    where: { userId_teamId: { userId: invitee.id, teamId } },
  });
  if (existing) return c.json({ error: { message: "Already a member" } }, 400);

  const member = await prisma.teamMember.create({
    data: { userId: invitee.id, teamId, role: "member" },
    include: { user: true },
  });

  return c.json({ data: member });
});

// Remove member
teamRouter.delete("/:teamId/members/:memberId", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: { message: "Unauthorized" } }, 401);

  const teamId = c.req.param("teamId");
  const memberId = c.req.param("memberId");

  const membership = await prisma.teamMember.findUnique({
    where: { userId_teamId: { userId: user.id, teamId } },
  });
  if (!membership || membership.role !== "owner") {
    return c.json({ error: { message: "Only owner can remove members" } }, 403);
  }

  await prisma.teamMember.delete({ where: { id: memberId } });
  return c.json({ data: { success: true } });
});
