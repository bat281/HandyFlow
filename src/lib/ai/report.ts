import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { UserFacingError } from "./errors";


export const aiReportSchema = z.object({
  work_type: z.string().describe("Type de travaux, court (ex. « Dépannage », « Installation »). Chaîne vide si inconnu."),
  description: z
    .string()
    .describe("Travaux effectués, rédigés pour le client : constat puis travaux réalisés. Phrases complètes, ton professionnel."),
  materials: z
    .array(
      z.object({
        name: z.string(),
        quantity: z.number().nullable(),
        unit: z.string().nullable().describe("pce, m, kg, l…"),
      }),
    )
    .describe("Matériel posé ou utilisé. Liste vide si aucun n'est mentionné."),
  duration_minutes: z.number().nullable().describe("Temps passé sur place en minutes, null si non mentionné."),
  observations: z.string().describe("Remarques et recommandations pour le client. Chaîne vide s'il n'y en a pas."),
  internal_notes: z
    .string()
    .describe("Ce qui ne doit pas figurer sur le rapport client (prix d'achat, rappel interne, suivi). Chaîne vide sinon."),
});
export type AiReport = z.infer<typeof aiReportSchema>;

export class AiConfigError extends Error {}

const SYSTEM = `Tu es l'assistant administratif d'un artisan en Suisse romande.
Tu reçois la transcription brute d'une note vocale dictée par l'artisan après une intervention.
Tu en tires un rapport d'intervention clair, destiné au client final.

Règles :
- Écris en français, avec l'usage de Suisse romande (septante, huitante, nonante), un ton professionnel et factuel. Écris les quantités et les nombres en chiffres.
- N'invente rien : uniquement ce que la note dit ou implique clairement. Si une information manque, laisse le champ vide ou null.
- Corrige les hésitations, répétitions et erreurs de transcription évidentes (termes de métier mal reconnus).
- « Travaux effectués » : décris d'abord le problème constaté, puis ce qui a été fait. Pas de listes à puces sauf si l'artisan énumère des étapes.
- Matériel : une ligne par article avec quantité et unité quand elles sont dites. N'indique jamais de prix.
- Durée : convertis en minutes (« une heure et demie » = 90). Ne compte pas le trajet sauf si l'artisan le demande.
- Mets dans les notes internes ce qui n'a pas sa place devant le client.`;

type Context = { workType?: string; customer?: string; date?: string };
type Result = { report: AiReport; usage: { input: number | null; output: number | null }; provider: string };

function userMessage(transcript: string, context: Context) {
  const ctx = [
    context.customer && `Client : ${context.customer}`,
    context.date && `Date : ${context.date}`,
    context.workType && `Type de travaux déjà saisi : ${context.workType}`,
  ]
    .filter(Boolean)
    .join("\n");
  return `${ctx ? `${ctx}\n\n` : ""}<transcription>\n${transcript}\n</transcription>`;
}

/**
 * Turns a transcript into a structured report.
 * Provider: AI_REPORT_PROVIDER ("anthropic" | "groq" | "mistral"), else the first key set:
 * ANTHROPIC_API_KEY (Claude, paid), GROQ_API_KEY (free plan), MISTRAL_API_KEY.
 */
export async function generateReport(transcript: string, context: Context): Promise<Result> {
  const wanted = process.env.AI_REPORT_PROVIDER?.toLowerCase();
  const pick = (name: string, env: string) => wanted === name || (!wanted && !!process.env[env]);
  if (pick("anthropic", "ANTHROPIC_API_KEY")) return withClaude(transcript, context);
  if (pick("groq", "GROQ_API_KEY")) return withOpenAICompatible(transcript, context, CHAT_PROVIDERS.groq);
  if (pick("mistral", "MISTRAL_API_KEY")) return withOpenAICompatible(transcript, context, CHAT_PROVIDERS.mistral);
  throw new AiConfigError("IA non configurée : ajoutez GROQ_API_KEY (ou ANTHROPIC_API_KEY) dans les variables d'environnement.");
}

async function withClaude(transcript: string, context: Context): Promise<Result> {
  if (!process.env.ANTHROPIC_API_KEY) throw new AiConfigError("IA non configurée : ANTHROPIC_API_KEY manquante.");
  const client = new Anthropic({ timeout: 90_000, maxRetries: 1 });
  const response = await client.beta.messages.parse({
    model: process.env.AI_REPORT_MODEL || "claude-opus-5-5",
    max_tokens: 8000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(aiReportSchema) },
    system: SYSTEM,
    messages: [{ role: "user", content: userMessage(transcript, context) }],
  });

  if (response.stop_reason === "refusal") throw new UserFacingError("L'IA n'a pas pu traiter cette note. Réessayez ou saisissez le rapport à la main.");
  if (response.stop_reason === "max_tokens" || !response.parsed_output) throw new UserFacingError("La réponse de l'IA est incomplète. Réessayez.");

  return {
    report: response.parsed_output,
    usage: { input: response.usage.input_tokens, output: response.usage.output_tokens },
    provider: "anthropic",
  };
}

// OpenAI-compatible chat providers. Models are tried in order: on free plans some have no quota (429/403)
// or get retired, so we move on to the next one. AI_REPORT_MODEL overrides the list (comma-separated).
type ChatProvider = { name: string; url: string; env: string; models: string[]; schemaMode: "json_schema" | "json_object" };
const CHAT_PROVIDERS: Record<"groq" | "mistral", ChatProvider> = {
  groq: {
    name: "groq",
    url: "https://api.groq.com/openai/v1/chat/completions",
    env: "GROQ_API_KEY",
    models: ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"],
    schemaMode: "json_object",
  },
  mistral: {
    name: "mistral",
    url: "https://api.mistral.ai/v1/chat/completions",
    env: "MISTRAL_API_KEY",
    models: ["mistral-small-latest", "ministral-14b-latest", "ministral-8b-latest"],
    schemaMode: "json_schema",
  },
};

const { $schema: _ignored, ...reportJsonSchema } = z.toJSONSchema(aiReportSchema, { target: "draft-7" });
void _ignored;

async function withOpenAICompatible(transcript: string, context: Context, p: ChatProvider): Promise<Result> {
  const key = process.env[p.env];
  if (!key) throw new AiConfigError(`IA non configurée : ${p.env} manquante.`);
  const models = process.env.AI_REPORT_MODEL ? process.env.AI_REPORT_MODEL.split(",").map((m) => m.trim()).filter(Boolean) : p.models;
  const system = `${SYSTEM}\n\nRéponds uniquement avec un objet JSON conforme à ce schéma JSON :\n${JSON.stringify(reportJsonSchema)}`;
  const response_format =
    p.schemaMode === "json_schema"
      ? { type: "json_schema", json_schema: { name: "rapport_intervention", schema: reportJsonSchema, strict: true } }
      : { type: "json_object" };

  let lastStatus = 0;
  for (const model of models) {
    const res = await fetch(p.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 4000,
        response_format,
        messages: [
          { role: "system", content: system },
          { role: "user", content: userMessage(transcript, context) },
        ],
      }),
      signal: AbortSignal.timeout(90_000),
    });
    if (!res.ok) {
      lastStatus = res.status;
      console.error(`[report] ${p.name} ${model} ${res.status}`, (await res.text().catch(() => "")).slice(0, 300));
      // No quota / model not allowed or retired on this plan: try the next one.
      if ([400, 403, 404, 429].includes(res.status)) continue;
      break;
    }
    const data = (await res.json()) as {
      choices?: { message?: { content?: string | { type: string; text?: string }[] }; finish_reason?: string }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const choice = data.choices?.[0];
    const raw = choice?.message?.content;
    const text = typeof raw === "string" ? raw : (raw ?? []).map((c) => c.text ?? "").join("");
    if (choice?.finish_reason === "length") throw new UserFacingError("La réponse de l'IA est incomplète. Réessayez.");
    let json: unknown;
    try {
      json = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ""));
    } catch {
      console.error(`[report] ${p.name} ${model} returned invalid JSON`, text.slice(0, 300));
      continue;
    }
    const parsed = aiReportSchema.safeParse(json);
    if (!parsed.success) {
      console.error(`[report] ${p.name} ${model} JSON did not match schema`, parsed.error.issues.slice(0, 3));
      continue;
    }
    return {
      report: parsed.data,
      usage: { input: data.usage?.prompt_tokens ?? null, output: data.usage?.completion_tokens ?? null },
      provider: `${p.name}:${model}`,
    };
  }
  const reason =
    lastStatus === 429
      ? "Le service d'IA est momentanément saturé (limite du plan gratuit). Réessayez dans une minute."
      : lastStatus === 401 || lastStatus === 402
        ? "Le service d'IA refuse la clé API (compte non activé ou payant)."
        : "Le rapport n'a pas pu être généré. Réessayez.";
  throw new UserFacingError(`${reason} (${p.name}${lastStatus ? `, ${lastStatus}` : ""})`);
}
