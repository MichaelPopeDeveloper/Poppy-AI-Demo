import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { createUIMessageStream, createUIMessageStreamResponse } from 'ai';

const anthropic = new Anthropic();

// System prompt for the chatbot
const SYSTEM_PROMPT = `You are Poppy, a helpful AI assistant with access to Google Docs.
You can search, read, and create Google Docs for the user.
Be concise and helpful in your responses.

IMPORTANT: If a tool call fails with an error, you MUST inform the user about what went wrong and suggest how to fix it. Never silently ignore errors. Explain the error in plain language and offer alternatives if possible.`;

// Lazy-initialize OpenAI client only when needed
let openaiClient: OpenAI | null = null;
function getOpenAI(): OpenAI {
  if (!openaiClient) {
    openaiClient = new OpenAI();
  }
  return openaiClient;
}

// Model configurations
export const MODELS = {
  'claude-sonnet': {
    provider: 'anthropic',
    model: 'claude-sonnet-4-20250514',
    label: 'Claude Sonnet',
  },
  'claude-haiku': {
    provider: 'anthropic',
    model: 'claude-haiku-4-20250514',
    label: 'Claude Haiku',
  },
  'gpt-4o': {
    provider: 'openai',
    model: 'gpt-4o',
    label: 'GPT-4o',
  },
  'gpt-4o-mini': {
    provider: 'openai',
    model: 'gpt-4o-mini',
    label: 'GPT-4o Mini',
  },
} as const;

export type ModelId = keyof typeof MODELS;

// Singleton MCP client
let mcpClient: Client | null = null;
let mcpToolsAnthropic: Anthropic.Tool[] = [];
let mcpToolsOpenAI: OpenAI.Chat.Completions.ChatCompletionTool[] = [];

async function getMcpClient(): Promise<Client> {
  if (mcpClient) return mcpClient;

  const transport = new StdioClientTransport({
    command: 'node',
    args: ['/Users/michaelpope/poppyai-dev/google-docs-mcp/dist/server.js'],
  });

  mcpClient = new Client({
    name: 'poppy-client',
    version: '1.0.0',
  });

  await mcpClient.connect(transport);

  // Get available tools from MCP server
  const toolsResult = await mcpClient.listTools();

  // Convert to Anthropic format
  mcpToolsAnthropic = toolsResult.tools.map((tool) => ({
    name: tool.name,
    description: tool.description || '',
    input_schema: tool.inputSchema as Anthropic.Tool['input_schema'],
  }));

  // Convert to OpenAI format
  mcpToolsOpenAI = toolsResult.tools.map((tool) => ({
    type: 'function' as const,
    function: {
      name: tool.name,
      description: tool.description || '',
      parameters: tool.inputSchema as Record<string, unknown>,
    },
  }));

  console.log(`Connected to MCP server with ${mcpToolsAnthropic.length} tools`);
  return mcpClient;
}

async function callAnthropicWithTools(
  messages: Anthropic.MessageParam[],
  model: string,
  client: Client
): Promise<string> {
  let allText = '';
  let currentMessages = [...messages];

  while (true) {
    const response = await anthropic.messages.create({
      model,
      max_tokens: 4096,
      system: SYSTEM_PROMPT,
      tools: mcpToolsAnthropic,
      messages: currentMessages,
    });

    let hasToolUse = false;
    const toolResults: Anthropic.ToolResultBlockParam[] = [];

    for (const block of response.content) {
      if (block.type === 'text') {
        allText += block.text;
      } else if (block.type === 'tool_use') {
        hasToolUse = true;
        console.log(`[Anthropic] Calling MCP tool: ${block.name}`, block.input);

        try {
          const result = await client.callTool({
            name: block.name,
            arguments: block.input as Record<string, unknown>,
          });

          const content = result.content as Array<{ type: string; text?: string }> | undefined;
          const resultText = content
            ?.map((c) => (c.type === 'text' ? c.text : JSON.stringify(c)))
            .join('\n') ?? 'No result';

          toolResults.push({
            type: 'tool_result',
            tool_use_id: block.id,
            content: resultText,
          });
        } catch (error: any) {
          console.error(`Tool error: ${block.name}`, error);
          toolResults.push({
            type: 'tool_result',
            tool_use_id: block.id,
            content: `Error: ${error.message}`,
            is_error: true,
          });
        }
      }
    }

    if (!hasToolUse) {
      break;
    }

    currentMessages.push({
      role: 'assistant',
      content: response.content,
    });
    currentMessages.push({
      role: 'user',
      content: toolResults,
    });
  }

  return allText;
}

async function callOpenAIWithTools(
  messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[],
  model: string,
  client: Client
): Promise<string> {
  let allText = '';
  // Prepend system message for OpenAI
  let currentMessages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...messages,
  ];

  const openai = getOpenAI();

  while (true) {
    const response = await openai.chat.completions.create({
      model,
      max_tokens: 4096,
      tools: mcpToolsOpenAI.length > 0 ? mcpToolsOpenAI : undefined,
      messages: currentMessages,
    });

    const message = response.choices[0].message;

    if (message.content) {
      allText += message.content;
    }

    if (!message.tool_calls || message.tool_calls.length === 0) {
      break;
    }

    // Add assistant message with tool calls
    currentMessages.push(message);

    // Process tool calls
    for (const toolCall of message.tool_calls) {
      // Only handle function tool calls
      if (toolCall.type !== 'function') continue;

      console.log(`[OpenAI] Calling MCP tool: ${toolCall.function.name}`, toolCall.function.arguments);

      try {
        const args = JSON.parse(toolCall.function.arguments);
        const result = await client.callTool({
          name: toolCall.function.name,
          arguments: args,
        });

        const content = result.content as Array<{ type: string; text?: string }> | undefined;
        const resultText = content
          ?.map((c) => (c.type === 'text' ? c.text : JSON.stringify(c)))
          .join('\n') ?? 'No result';

        currentMessages.push({
          role: 'tool',
          tool_call_id: toolCall.id,
          content: resultText,
        });
      } catch (error: any) {
        console.error(`Tool error: ${toolCall.function.name}`, error);
        currentMessages.push({
          role: 'tool',
          tool_call_id: toolCall.id,
          content: `Error: ${error.message}`,
        });
      }
    }
  }

  return allText;
}

export async function POST(request: Request) {
  const body = await request.json();
  const { messages, model: modelId = 'claude-sonnet' } = body;

  console.log('Received request with model:', modelId, 'body keys:', Object.keys(body));

  const modelConfig = MODELS[modelId as ModelId] || MODELS['claude-sonnet'];
  console.log('Using model config:', modelConfig);

  // Ensure MCP client is connected
  const client = await getMcpClient();

  let allText = '';

  try {
    if (modelConfig.provider === 'anthropic') {
      // Convert from useChat format to Anthropic format
      const formattedMessages: Anthropic.MessageParam[] = messages.map((msg: any) => ({
        role: msg.role as 'user' | 'assistant',
        content: msg.parts
          ?.filter((p: any) => p.type === 'text')
          .map((p: any) => p.text)
          .join('') ?? msg.content ?? '',
      }));

      allText = await callAnthropicWithTools(formattedMessages, modelConfig.model, client);
    } else {
      // Convert from useChat format to OpenAI format
      const formattedMessages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = messages.map((msg: any) => ({
        role: msg.role as 'user' | 'assistant',
        content: msg.parts
          ?.filter((p: any) => p.type === 'text')
          .map((p: any) => p.text)
          .join('') ?? msg.content ?? '',
      }));

      allText = await callOpenAIWithTools(formattedMessages, modelConfig.model, client);
    }
  } catch (error) {
    console.error('API error:', error);
    throw error;
  }

  console.log('Final response text:', allText || '(empty)');

  // Use AI SDK's UIMessageStream for useChat compatibility
  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      const messageId = crypto.randomUUID();
      writer.write({ id: messageId, type: 'text-start' });
      writer.write({ id: messageId, type: 'text-delta', delta: allText });
      writer.write({ id: messageId, type: 'text-end' });
    },
  });

  return createUIMessageStreamResponse({ stream });
}
