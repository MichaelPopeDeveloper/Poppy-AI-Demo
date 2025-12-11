import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getGoogleClients, ApiError } from '../../lib/auth';
import { executeBatchUpdate } from '../../lib/helpers';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { documentId } = req.query;
  if (!documentId || typeof documentId !== 'string') {
    return res.status(400).json({ error: 'Document ID is required' });
  }

  const { text, addNewline = true } = req.body;
  if (!text) {
    return res.status(400).json({ error: 'Text is required' });
  }

  try {
    const { docs } = await getGoogleClients();

    // Get current document end index
    const docInfo = await docs.documents.get({
      documentId,
      fields: 'body(content(endIndex))',
    });

    let endIndex = 1;
    if (docInfo.data.body?.content) {
      const lastElement = docInfo.data.body.content[docInfo.data.body.content.length - 1];
      if (lastElement?.endIndex) {
        endIndex = lastElement.endIndex - 1;
      }
    }

    const textToInsert = (addNewline && endIndex > 1 ? '\n' : '') + text;

    await executeBatchUpdate(docs, documentId, [
      { insertText: { location: { index: endIndex }, text: textToInsert } },
    ]);

    return res.json({ success: true, message: 'Text appended successfully' });
  } catch (error: any) {
    console.error('API Error:', error);
    if (error instanceof ApiError) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}
