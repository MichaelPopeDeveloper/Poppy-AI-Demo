import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getGoogleClients, ApiError } from '../../lib/auth';
import { executeBatchUpdate } from '../../lib/helpers';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'DELETE') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { documentId } = req.query;
  if (!documentId || typeof documentId !== 'string') {
    return res.status(400).json({ error: 'Document ID is required' });
  }

  const { startIndex, endIndex } = req.body;
  if (typeof startIndex !== 'number' || startIndex < 1) {
    return res.status(400).json({ error: 'Valid startIndex is required (minimum 1)' });
  }
  if (typeof endIndex !== 'number' || endIndex <= startIndex) {
    return res.status(400).json({ error: 'endIndex must be greater than startIndex' });
  }

  try {
    const { docs } = await getGoogleClients();

    await executeBatchUpdate(docs, documentId, [
      { deleteContentRange: { range: { startIndex, endIndex } } },
    ]);

    return res.json({ success: true, message: `Deleted range ${startIndex}-${endIndex}` });
  } catch (error: any) {
    console.error('API Error:', error);
    if (error instanceof ApiError) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}
