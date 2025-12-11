import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
import { createTTSAudioStream } from '@/app/tts/createTTSAudio';

export async function POST(request: Request) {
  const { text } = await request.json();

  const elevenLabsClient = new ElevenLabsClient({
    apiKey: process.env.ELEVENLABS_API_KEY
  });

  const audioStream = await createTTSAudioStream(elevenLabsClient, text);

  return new Response(new Uint8Array(audioStream), {
    headers: {
      'Content-Type': 'audio/mpeg',
    },
  });
}
