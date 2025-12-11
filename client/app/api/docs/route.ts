import { google } from 'googleapis';

// You'll need to set up OAuth2 credentials in Google Cloud Console
// and add these to your .env:
// GOOGLE_CLIENT_ID=
// GOOGLE_CLIENT_SECRET=
// GOOGLE_REFRESH_TOKEN=

const auth = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET
);

auth.setCredentials({
  refresh_token: process.env.GOOGLE_REFRESH_TOKEN,
});

const docs = google.docs({ version: 'v1', auth });

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const documentId = searchParams.get('id');

  if (!documentId) {
    return Response.json({ error: 'Missing document ID' }, { status: 400 });
  }

  const doc = await docs.documents.get({ documentId });

  // Extract text content from the document
  const content = doc.data.body?.content
    ?.map(element => {
      if (element.paragraph) {
        return element.paragraph.elements
          ?.map(e => e.textRun?.content || '')
          .join('');
      }
      return '';
    })
    .join('') ?? '';

  return Response.json({
    title: doc.data.title,
    content,
  });
}

export async function POST(request: Request) {
  const { title, content } = await request.json();

  const doc = await docs.documents.create({
    requestBody: { title },
  });

  if (content && doc.data.documentId) {
    await docs.documents.batchUpdate({
      documentId: doc.data.documentId,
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

  return Response.json({
    documentId: doc.data.documentId,
    title: doc.data.title,
  });
}
