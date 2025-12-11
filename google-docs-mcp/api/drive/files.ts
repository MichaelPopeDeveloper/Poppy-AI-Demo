import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getGoogleClients, ApiError } from '../lib/auth';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const { docs, drive } = await getGoogleClients();

    if (req.method === 'GET') {
      // List/search files
      const { query, pageSize = '20', mimeType } = req.query;

      let q = "mimeType='application/vnd.google-apps.document'";
      if (query) {
        q = `${q} and name contains '${query}'`;
      }
      if (mimeType) {
        q = `mimeType='${mimeType}'`;
      }

      const response = await drive.files.list({
        q,
        pageSize: parseInt(pageSize as string),
        fields: 'files(id,name,createdTime,modifiedTime,webViewLink)',
        orderBy: 'modifiedTime desc',
      });

      return res.json({
        files: response.data.files || [],
        count: response.data.files?.length || 0,
      });
    }

    if (req.method === 'POST') {
      // Create a new document
      const { title, content } = req.body;
      if (!title) {
        return res.status(400).json({ error: 'Title is required' });
      }

      const doc = await docs.documents.create({
        requestBody: { title },
      });

      const documentId = doc.data.documentId;
      if (!documentId) {
        return res.status(500).json({ error: 'Failed to create document' });
      }

      // Add initial content if provided
      if (content) {
        await docs.documents.batchUpdate({
          documentId,
          requestBody: {
            requests: [
              {
                insertText: {
                  location: { index: 1 },
                  text: content,
                },
              },
            ],
          },
        });
      }

      return res.json({
        documentId,
        title: doc.data.title,
        url: `https://docs.google.com/document/d/${documentId}/edit`,
      });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error: any) {
    console.error('API Error:', error);
    if (error instanceof ApiError) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}
