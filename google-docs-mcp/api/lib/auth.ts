import { google, docs_v1, drive_v3 } from 'googleapis';
import { JWT } from 'google-auth-library';

const SCOPES = [
  'https://www.googleapis.com/auth/documents',
  'https://www.googleapis.com/auth/drive',
];

let authClient: JWT | null = null;
let googleDocs: docs_v1.Docs | null = null;
let googleDrive: drive_v3.Drive | null = null;

export async function getGoogleClients(): Promise<{
  docs: docs_v1.Docs;
  drive: drive_v3.Drive;
}> {
  if (googleDocs && googleDrive) {
    return { docs: googleDocs, drive: googleDrive };
  }

  // Get service account credentials from environment
  const serviceAccountJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!serviceAccountJson) {
    throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON environment variable is required');
  }

  let serviceAccountKey: any;
  try {
    serviceAccountKey = JSON.parse(serviceAccountJson);
  } catch (error: any) {
    throw new Error('Invalid JSON in GOOGLE_SERVICE_ACCOUNT_JSON environment variable');
  }

  authClient = new JWT({
    email: serviceAccountKey.client_email,
    key: serviceAccountKey.private_key,
    scopes: SCOPES,
  });

  await authClient.authorize();

  googleDocs = google.docs({ version: 'v1', auth: authClient });
  googleDrive = google.drive({ version: 'v3', auth: authClient });

  return { docs: googleDocs, drive: googleDrive };
}

export class ApiError extends Error {
  constructor(
    message: string,
    public statusCode: number = 500
  ) {
    super(message);
    this.name = 'ApiError';
  }
}
