import type { Conversation, ConversationMember, Message, User } from '@prisma/client';

export interface ConversationSummaryDTO {
  id: string;
  type: string;
  name: string | null;
  displayName: string;
  avatarInitials: string;
  members: { id: string; username: string; avatarUrl: string | null; role: string }[];
  lastMessage: {
    id: string;
    content: string;
    type: string;
    createdAt: Date;
    senderId: string;
  } | null;
  unreadCount: number;
  lastReadAt: Date | null;
  updatedAt: Date;
}

type ConversationWithRelations = Conversation & {
  members: (ConversationMember & { user: Pick<User, 'id' | 'username' | 'avatarUrl'> })[];
  messages: Message[];
};

export function initialsOf(name: string): string {
  const trimmed = name.trim();
  return trimmed === '' ? '?' : trimmed.slice(0, 1).toUpperCase();
}

/**
 * Bentuk ringkasan percakapan untuk satu penonton (viewerId).
 * Dipakai bersama oleh REST dan socket supaya bentuk data selalu sama.
 */
export function serializeConversation(
  conv: ConversationWithRelations,
  viewerId: string
): ConversationSummaryDTO {
  const me = conv.members.find((m) => m.userId === viewerId);
  const others = conv.members.filter((m) => m.userId !== viewerId);

  const displayName =
    conv.type === 'GROUP' ? conv.name ?? 'Grup tanpa nama' : others[0]?.user.username ?? 'Catatan';

  const lastMessage = conv.messages[0]
    ? {
        id: conv.messages[0].id,
        content: conv.messages[0].content,
        type: conv.messages[0].type,
        createdAt: conv.messages[0].createdAt,
        senderId: conv.messages[0].senderId,
      }
    : null;

  const lastReadAt = me?.lastReadAt ?? null;
  const unreadCount = conv.messages.filter(
    (m) =>
      m.senderId !== viewerId &&
      m.createdAt > (lastReadAt ?? new Date(0)) &&
      m.type !== 'system'
  ).length;

  return {
    id: conv.id,
    type: conv.type,
    name: conv.name,
    displayName,
    avatarInitials: initialsOf(displayName),
    members: conv.members.map((m) => ({
      id: m.user.id,
      username: m.user.username,
      avatarUrl: m.user.avatarUrl,
      role: m.role,
    })),
    lastMessage,
    unreadCount,
    lastReadAt,
    updatedAt: lastMessage?.createdAt ?? conv.createdAt,
  };
}
