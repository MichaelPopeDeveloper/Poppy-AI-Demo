import { google } from 'googleapis';

const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  'http://localhost:3000/api/auth/callback'
);

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');

  if (!code) {
    // Redirect to Google OAuth
    const authUrl = oauth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: [
        'https://www.googleapis.com/auth/documents',
        'https://www.googleapis.com/auth/drive.file',
      ],
      prompt: 'consent',
    });
    return Response.redirect(authUrl);
  }

  // Exchange code for tokens
  const { tokens } = await oauth2Client.getToken(code);

  // Return the refresh token - save this to your .env
  return new Response(
    `<html>
      <body>
        <h1>Success!</h1>
        <p>Add this to your .env file:</p>
        <pre>GOOGLE_REFRESH_TOKEN=${tokens.refresh_token}</pre>
      </body>
    </html>`,
    { headers: { 'Content-Type': 'text/html' } }
  );
}
