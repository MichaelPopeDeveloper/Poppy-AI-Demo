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

  const { rows, columns, index } = req.body;
  if (typeof rows !== 'number' || rows < 1) {
    return res.status(400).json({ error: 'rows must be at least 1' });
  }
  if (typeof columns !== 'number' || columns < 1) {
    return res.status(400).json({ error: 'columns must be at least 1' });
  }
  if (typeof index !== 'number' || index < 1) {
    return res.status(400).json({ error: 'index must be at least 1' });
  }

  try {
    const { docs } = await getGoogleClients();

    // Get document end index to validate insertion point
    const docInfo = await docs.documents.get({
      documentId,
      fields: 'body(content(endIndex))',
    });

    let endIndex = 1;
    if (docInfo.data.body?.content) {
      const lastElement = docInfo.data.body.content[docInfo.data.body.content.length - 1];
      if (lastElement?.endIndex) {
        endIndex = lastElement.endIndex;
      }
    }

    // Adjust index if needed
    const adjustedIndex = index >= endIndex ? endIndex - 1 : index;

    await executeBatchUpdate(docs, documentId, [
      {
        insertTable: {
          location: { index: adjustedIndex },
          rows,
          columns,
        },
      },
    ]);

    return res.json({
      success: true,
      message: `${rows}x${columns} table inserted at index ${adjustedIndex}`,
    });
  } catch (error: any) {
    console.error('API Error:', error);
    if (error instanceof ApiError) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}
