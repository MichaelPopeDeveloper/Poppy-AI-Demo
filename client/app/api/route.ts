

// Allow streaming responses up to 30 seconds
export const maxDuration = 30;

export async function GET(req: Request) {
  // const { messages }: { messages: UIMessage[] } = await req.json();
/*
  const result = streamText({
    model: 'anthropic/claude-sonnet-4.5',
    system: 'You are a helpful assistant.',
    messages: convertToModelMessages(messages),
  });
*/

//  return result.toUIMessageStreamResponse();
  return Response.json({ message: 'Hello World' });
}
