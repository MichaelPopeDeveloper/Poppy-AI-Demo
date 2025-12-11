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

  const { text, index } = req.body;
  if (!text) {
    return res.status(400).json({ error: 'Text is required' });
  }
  if (typeof index !== 'number' || index < 1) {
    return res.status(400).json({ error: 'Valid index is required (minimum 1)' });
  }

  try {
    const { docs } = await getGoogleClients();

    await executeBatchUpdate(docs, documentId, [
      { insertText: { location: { index }, text } },
    ]);

    return res.json({ success: true, message: `Text inserted at index ${index}` });
  } catch (error: any) {
    console.error('API Error:', error);
    if (error instanceof ApiError) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}
