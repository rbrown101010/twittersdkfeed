import { z } from "zod";

export const CreateStreamSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  rule: z.string().optional(),
  isFolder: z.boolean().optional().default(false),
  teamId: z.string().min(1),
});

export const UpdateStreamSchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  rule: z.string().optional(),
  isActive: z.boolean().optional(),
});

export const CreateTeamSchema = z.object({
  name: z.string().min(1),
});

export const InviteTeamMemberSchema = z.object({
  email: z.string().email(),
  teamId: z.string().min(1),
});

export const AddTweetToFolderSchema = z.object({
  tweetId: z.string().min(1),
  folderId: z.string().min(1),
});

export const PasteTweetUrlSchema = z.object({
  url: z.string().url(),
  folderId: z.string().min(1),
});

export const ChatMessageSchema = z.object({
  message: z.string().min(1),
  teamId: z.string().min(1),
  sessionId: z.string().optional(),
  mentionedStreams: z.array(z.string()).optional(),
});

export const CreateDocumentSchema = z.object({
  title: z.string().min(1),
  content: z.string().min(1),
  teamId: z.string().min(1),
});

export type CreateStream = z.infer<typeof CreateStreamSchema>;
export type UpdateStream = z.infer<typeof UpdateStreamSchema>;
export type CreateTeam = z.infer<typeof CreateTeamSchema>;
export type ChatMessage = z.infer<typeof ChatMessageSchema>;
