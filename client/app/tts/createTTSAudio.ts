import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';

export async function createTTSAudioStream(client: ElevenLabsClient, text: string): Promise<Buffer> {
  const audioStream = await client.textToSpeech.stream('JBFqnCBsd6RMkjVDRZzb', {
    text,
    modelId: 'eleven_multilingual_v2',
    outputFormat: 'mp3_44100_128',
  });

  const reader = audioStream.getReader();
  const chunks: Uint8Array[] = [];

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) chunks.push(value);
  }

  return Buffer.concat(chunks);
}

