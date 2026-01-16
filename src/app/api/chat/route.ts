import { NextRequest } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';
import { v4 as uuid } from 'uuid';
import { getSession } from '@/lib/auth';
import {
  getConversation,
  getMessagesByConversation,
  addMessage,
  updateConversationTimestamp,
} from '@/lib/db';

export async function POST(request: NextRequest) {
  // Check authentication
  const session = await getSession();
  if (!session) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Parse request body
  const { conversationId, message, apiKey } = await request.json();

  if (!conversationId || !message || !apiKey) {
    return new Response(
      JSON.stringify({ error: 'Missing required fields: conversationId, message, apiKey' }),
      {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }

  // Verify user owns the conversation
  const conversation = getConversation(conversationId, session.userId);
  if (!conversation) {
    return new Response(
      JSON.stringify({ error: 'Conversation not found or access denied' }),
      {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }

  // Save user message to database
  const userMessageId = uuid();
  addMessage(userMessageId, conversationId, 'user', message);

  // Get existing messages from the conversation
  const existingMessages = getMessagesByConversation(conversationId);
  const messages: Array<{ role: 'user' | 'assistant'; content: string }> = existingMessages.map(
    (msg) => ({
      role: msg.role as 'user' | 'assistant',
      content: msg.content,
    })
  );

  // Create Anthropic client with provided API key
  const anthropic = new Anthropic({
    apiKey: apiKey,
  });

  try {
    // Create streaming response from Claude
    const stream = await anthropic.messages.stream({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 4096,
      messages: messages,
    });

    return new Response(
      new ReadableStream({
        async start(controller) {
          let fullResponse = '';
          try {
            for await (const event of stream) {
              if (
                event.type === 'content_block_delta' &&
                event.delta.type === 'text_delta'
              ) {
                fullResponse += event.delta.text;
                controller.enqueue(
                  new TextEncoder().encode(
                    `data: ${JSON.stringify({ text: event.delta.text })}\n\n`
                  )
                );
              }
            }

            // Save assistant message after stream completes
            const assistantMessageId = uuid();
            addMessage(assistantMessageId, conversationId, 'assistant', fullResponse);

            // Update conversation timestamp
            updateConversationTimestamp(conversationId);

            controller.enqueue(new TextEncoder().encode(`data: [DONE]\n\n`));
            controller.close();
          } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Stream error';
            controller.enqueue(
              new TextEncoder().encode(
                `data: ${JSON.stringify({ error: errorMessage })}\n\n`
              )
            );
            controller.close();
          }
        },
      }),
      {
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        },
      }
    );
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Failed to create stream';
    return new Response(JSON.stringify({ error: errorMessage }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
