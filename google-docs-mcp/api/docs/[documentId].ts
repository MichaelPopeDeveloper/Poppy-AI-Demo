import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getGoogleClients, ApiError } from '../lib/auth';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const { documentId } = req.query;

  if (!documentId || typeof documentId !== 'string') {
    return res.status(400).json({ error: 'Document ID is required' });
  }

  try {
    const { docs } = await getGoogleClients();

    if (req.method === 'GET') {
      // Read document
      const format = (req.query.format as string) || 'text';
      const maxLength = req.query.maxLength ? parseInt(req.query.maxLength as string) : undefined;

      const fields = format === 'json'
        ? '*'
        : 'title,body(content(paragraph(elements(textRun(content))),table))';

      const response = await docs.documents.get({
        documentId,
        fields,
      });

      if (format === 'json') {
        return res.json(response.data);
      }

      // Extract text content
      let textContent = '';
      const extractText = (content: any[]) => {
        content.forEach((element) => {
          if (element.paragraph?.elements) {
            element.paragraph.elements.forEach((pe: any) => {
              if (pe.textRun?.content) {
                textContent += pe.textRun.content;
              }
            });
          }
          if (element.table?.tableRows) {
            element.table.tableRows.forEach((row: any) => {
              row.tableCells?.forEach((cell: any) => {
                if (cell.content) extractText(cell.content);
              });
            });
          }
        });
      };

      if (response.data.body?.content) {
        extractText(response.data.body.content);
      }

      if (maxLength && textContent.length > maxLength) {
        textContent = textContent.substring(0, maxLength) + '...';
      }

      return res.json({
        title: response.data.title,
        content: textContent,
        length: textContent.length,
      });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error: any) {
    console.error('API Error:', error);
    if (error instanceof ApiError) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    if (error.code === 404) {
      return res.status(404).json({ error: `Document not found (ID: ${documentId})` });
    }
    if (error.code === 403) {
      return res.status(403).json({ error: `Permission denied for document (ID: ${documentId})` });
    }
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}
