import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getGoogleClients, ApiError } from '../../../lib/auth';
import { executeBatchUpdate, findTextRange, buildTextStyleRequest } from '../../../lib/helpers';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { documentId } = req.query;
  if (!documentId || typeof documentId !== 'string') {
    return res.status(400).json({ error: 'Document ID is required' });
  }

  const { target, style } = req.body;
  if (!target || !style) {
    return res.status(400).json({ error: 'Both target and style are required' });
  }

  try {
    const { docs } = await getGoogleClients();

    let startIndex: number;
    let endIndex: number;

    // Determine target range
    if ('textToFind' in target) {
      const range = await findTextRange(docs, documentId, target.textToFind, target.matchInstance || 1);
      if (!range) {
        return res.status(404).json({ error: `Text "${target.textToFind}" not found in document` });
      }
      startIndex = range.startIndex;
      endIndex = range.endIndex;
    } else if ('startIndex' in target && 'endIndex' in target) {
      startIndex = target.startIndex;
      endIndex = target.endIndex;
    } else {
      return res.status(400).json({ error: 'Target must specify either textToFind or startIndex/endIndex' });
    }

    if (endIndex <= startIndex) {
      return res.status(400).json({ error: 'endIndex must be greater than startIndex' });
    }

    const request = buildTextStyleRequest(startIndex, endIndex, style);
    if (!request) {
      return res.status(400).json({ error: 'No valid style options provided' });
    }

    await executeBatchUpdate(docs, documentId, [request]);

    return res.json({
      success: true,
      message: `Text style applied to range ${startIndex}-${endIndex}`,
      range: { startIndex, endIndex },
    });
  } catch (error: any) {
    console.error('API Error:', error);
    if (error instanceof ApiError) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}
