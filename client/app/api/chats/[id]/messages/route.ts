import { addMessage, getMessages, getChat, updateChatTitle, generateTitleFromMessage } from '@/lib/db';
import { NextResponse } from 'next/server';

// GET /api/chats/[id]/messages - Get messages for a chat
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const messages = await getMessages(id);
    return NextResponse.json(messages);
  } catch (error) {
    console.error('Failed to get messages:', error);
    return NextResponse.json({ error: 'Failed to get messages' }, { status: 500 });
  }
}

// POST /api/chats/[id]/messages - Add a message to a chat
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: chatId } = await params;
    const { id: messageId, role, content } = await request.json();

    if (!messageId || !role || !content) {
      return NextResponse.json(
        { error: 'Message ID, role, and content are required' },
        { status: 400 }
      );
    }

    const message = await addMessage(chatId, messageId, role, content);

    // Auto-generate title from first user message
    const chat = await getChat(chatId);
    if (chat && chat.title === 'New Chat' && role === 'user') {
      const title = generateTitleFromMessage(content);
      await updateChatTitle(chatId, title);
    }

    return NextResponse.json(message);
  } catch (error) {
    console.error('Failed to add message:', error);
    return NextResponse.json({ error: 'Failed to add message' }, { status: 500 });
  }
}
