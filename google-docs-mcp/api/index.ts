import type { VercelRequest, VercelResponse } from '@vercel/node';

export default function handler(req: VercelRequest, res: VercelResponse) {
  res.json({
    name: 'Google Docs API',
    version: '1.0.0',
    endpoints: [
      'GET /api/docs/[documentId] - Read document content',
      'POST /api/docs/[documentId]/append - Append text to document',
      'POST /api/docs/[documentId]/insert - Insert text at index',
      'DELETE /api/docs/[documentId]/range - Delete text range',
      'POST /api/docs/[documentId]/style/text - Apply text styling',
      'POST /api/docs/[documentId]/style/paragraph - Apply paragraph styling',
      'POST /api/docs/[documentId]/table - Insert table',
      'GET /api/drive/files - List/search files',
      'POST /api/drive/files - Create new document',
    ],
  });
}
