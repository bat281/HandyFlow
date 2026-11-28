import "server-only";
import { UserFacingError } from "./errors";

/**
 * Speech-to-text. All providers speak the same OpenAI-style multipart API:
 * - Groq Whisper (default, free plan), Mistral Voxtral (EU, paid), OpenAI gpt-4o-transcribe (paid).
 * The provider is TRANSCRIPTION_PROVIDER, else the first one whose key is set (groq, mistral, openai).
 */
type Provider = { name: "groq" | "mistral" | "openai"; url: string; key: string; model: string };

export class TranscriptionConfigError extends Error {}

const PROVIDERS = {
  // Free plan, no card: Whisper large-v3 turbo, very good at French.
  groq: { url: "https://api.groq.com/openai/v1/audio/transcriptions", env: "GROQ_API_KEY", model: "whisper-large-v3-turbo" },
  mistral: { url: "https://api.mistral.ai/v1/audio/transcriptions", env: "MISTRAL_API_KEY", model: "voxtral-mini-latest" },
  openai: { url: "https://api.openai.com/v1/audio/transcriptions", env: "OPENAI_API_KEY", model: "gpt-4o-transcribe" },
} as const;

function provider(): Provider {
  const wanted = process.env.TRANSCRIPTION_PROVIDER?.toLowerCase() as keyof typeof PROVIDERS | undefined;
  const order = wanted && wanted in PROVIDERS ? [wanted] : (["groq", "mistral", "openai"] as const);
  for (const name of order) {
    const p = PROVIDERS[name];
    const key = process.env[p.env];
    if (key) return { name, url: p.url, key, model: process.env.TRANSCRIPTION_MODEL || p.model };
  }
  throw new TranscriptionConfigError(
    "Transcription non configurée : ajoutez GROQ_API_KEY dans les variables d'environnement.",
  );
}

export async function transcribe(audio: Blob, filename: string): Promise<{ text: string; seconds: number | null; provider: string }> {
  const p = provider();
  const form = new FormData();
  form.append("model", p.model);
  form.append("language", "fr");
  form.append("file", audio, filename);

  const res = await fetch(p.url, {
    method: "POST",
    headers: { Authorization: `Bearer ${p.key}` },
    body: form,
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error(`[transcribe] ${p.name} ${res.status}`, detail.slice(0, 500));
    throw new UserFacingError(`${res.status === 402 || res.status === 401 ? "Le service de transcription refuse la clé API (compte non activé ou payant)" : res.status === 429 ? "Limite du service de transcription atteinte, réessayez dans une minute" : "Le service de transcription a refusé l'enregistrement"} (${p.name}, ${res.status}).`);
  }
  const data = (await res.json()) as { text?: string; usage?: { prompt_audio_seconds?: number }; duration?: number };
  return {
    text: (data.text ?? "").trim(),
    seconds: data.usage?.prompt_audio_seconds ?? data.duration ?? null,
    provider: p.name,
  };
}
