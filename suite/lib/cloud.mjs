// ElevenLabs speech to text, for people who have a key and no Whisper. Only the gated action transcribe-cloud uses it.
import { readFileSync } from 'node:fs';
import { parseWords } from './transcript.mjs';

export const PRICE_PER_HOUR = 0.4; // USD, list price for Scribe; the person's plan may differ
export async function scribe(path, { key, language, base = 'https://api.elevenlabs.io', fetcher = fetch }) {
  if (!key) throw new Error('ElevenLabs needs its key. Connect it in Setup, or use a transcript file.');
  const form = new FormData();
  form.append('model_id', 'scribe_v2');
  form.append('timestamps_granularity', 'word');
  form.append('tag_audio_events', 'false');
  if (language && language !== 'auto') form.append('language_code', language);
  form.append('file', new Blob([readFileSync(path)], { type: 'audio/mpeg' }), 'sound.mp3');
  const answer = await fetcher(`${base}/v1/speech-to-text`, { method: 'POST', headers: { 'xi-api-key': key }, body: form });
  if (!answer.ok) {
    if (answer.status === 401) throw new Error("ElevenLabs didn't accept the key. Check it in Setup.");
    if (answer.status === 429) throw new Error('ElevenLabs is busy or your plan is used up. Try again later.');
    throw new Error(`ElevenLabs couldn't transcribe this (HTTP ${answer.status}).`);
  }
  const read = parseWords(await answer.json());
  if (read.words.length === 0) throw new Error('ElevenLabs heard no words in this clip.');
  return { ...read, source: 'ElevenLabs' };
}
