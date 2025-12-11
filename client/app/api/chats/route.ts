import { getAllChats, createChat } from '@/lib/db';
import { NextResponse } from 'next/server';

// GET /api/chats - List all chats
export async function GET() {
  try {
    const chats = await getAllChats();
    return NextResponse.json(chats);
  } catch (error) {
    console.error('Failed to get chats:', error);
    return NextResponse.json({ error: 'Failed to get chats' }, { status: 500 });
  }
}

// POST /api/chats - Create a new chat
export async function POST(request: Request) {
  try {
    const { id, title } = await request.json();

    if (!id) {
      return NextResponse.json({ error: 'Chat ID is required' }, { status: 400 });
    }

    const chat = await createChat(id, title || 'New Chat');
    return NextResponse.json(chat);
  } catch (error) {
    console.error('Failed to create chat:', error);
    return NextResponse.json({ error: 'Failed to create chat' }, { status: 500 });
  }
}
