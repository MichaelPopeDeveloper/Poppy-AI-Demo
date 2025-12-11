import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getGoogleClients, ApiError } from '../../../lib/auth';
import { executeBatchUpdate, findTextRange, getParagraphRange, buildParagraphStyleRequest } from '../../../lib/helpers';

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

    // Determine target paragraph range
    if ('textToFind' in target) {
      const textRange = await findTextRange(docs, documentId, target.textToFind, target.matchInstance || 1);
      if (!textRange) {
        return res.status(404).json({ error: `Text "${target.textToFind}" not found in document` });
      }
      const paragraphRange = await getParagraphRange(docs, documentId, textRange.startIndex);
      if (!paragraphRange) {
        return res.status(404).json({ error: 'Could not find paragraph containing the text' });
      }
      startIndex = paragraphRange.startIndex;
      endIndex = paragraphRange.endIndex;
    } else if ('indexWithinParagraph' in target) {
      const paragraphRange = await getParagraphRange(docs, documentId, target.indexWithinParagraph);
      if (!paragraphRange) {
        return res.status(404).json({ error: `Could not find paragraph containing index ${target.indexWithinParagraph}` });
      }
      startIndex = paragraphRange.startIndex;
      endIndex = paragraphRange.endIndex;
    } else if ('startIndex' in target && 'endIndex' in target) {
      startIndex = target.startIndex;
      endIndex = target.endIndex;
    } else {
      return res.status(400).json({ error: 'Target must specify textToFind, indexWithinParagraph, or startIndex/endIndex' });
    }

    if (endIndex <= startIndex) {
      return res.status(400).json({ error: 'endIndex must be greater than startIndex' });
    }

    const request = buildParagraphStyleRequest(startIndex, endIndex, style);
    if (!request) {
      return res.status(400).json({ error: 'No valid style options provided' });
    }

    await executeBatchUpdate(docs, documentId, [request]);

    return res.json({
      success: true,
      message: `Paragraph style applied to range ${startIndex}-${endIndex}`,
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
