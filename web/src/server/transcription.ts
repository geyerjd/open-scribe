import {
  aiBaseUrl,
  createGatewayFetch,
  gatewayRefusal,
  refusalFromError,
} from "@every-app/sdk/server";
import { env } from "cloudflare:workers";
import type { z } from "zod";
import type {
  TranscriptionToken,
  transcriptionTokenInput,
} from "@/api/contract";

/** OpenAI's audio model, reached through OpenRouter's Responses API. */
const CHUNK_MODEL = "openai/gpt-audio-mini";
/** A 30 s mono chunk of 24 kHz PCM16 is 1.4 MB; leave room for stereo. */
export const MAX_CHUNK_BYTES = 5 * 1024 * 1024;

/**
 * Compatibility endpoint for the current Mac recorder. OpenRouter does not
 * expose OpenAI's Realtime client-secret API, so the deliberate
 * `ai_route_not_allowed` response makes the recorder use its existing
 * short-chunk path instead. No OpenAI credential reaches the app or Mac.
 */
export async function mintTranscriptionToken(
  _request: Request,
  _input: z.infer<typeof transcriptionTokenInput>,
): Promise<TranscriptionToken> {
  throw new TranscriptionRefused(
    "ai_route_not_allowed",
    "Realtime transcription is unavailable through OpenRouter; use audio chunks.",
    403,
  );
}

/** The Gateway's OpenRouter fetch; local dev without a key throws the same refusal. */
function openrouter(request: Request): ReturnType<typeof createGatewayFetch> {
  try {
    return createGatewayFetch({ env, for: request });
  } catch (error) {
    const refusal = refusalFromError(error);
    if (refusal) {
      throw new TranscriptionRefused(
        refusal.code,
        refusal.setup ?? refusal.message,
        refusal.status,
      );
    }
    throw error;
  }
}

/**
 * The Mac app posts a short WAV chunk. The Worker sends base64 audio to an
 * OpenAI audio model through OpenRouter's allowed Responses route and keeps
 * the returned transcript only. The audio is read once and dropped.
 */
export async function transcribeChunk(
  request: Request,
  file: File,
  language?: string,
): Promise<string> {
  const ai = openrouter(request);
  const audio = bytesToBase64(await file.arrayBuffer());
  const response = await ai(`${aiBaseUrl("openrouter")}/responses`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: CHUNK_MODEL,
      store: false,
      input: [
        {
          role: "user",
          content: [
            {
              type: "input_text",
              text: transcriptionInstruction(language),
            },
            {
              type: "input_audio",
              input_audio: { data: audio, format: "wav" },
            },
          ],
        },
      ],
    }),
  });
  const refused = await gatewayRefusal(response);
  if (refused) {
    throw new TranscriptionRefused(
      refused.code,
      refused.setup ?? refused.message,
      refused.status,
    );
  }
  if (!response.ok) {
    throw new TranscriptionRefused(
      "openrouter_error",
      `OpenRouter answered ${response.status}`,
      502,
    );
  }
  const text = responseText(await response.json());
  if (!text) {
    throw new TranscriptionRefused(
      "openrouter_error",
      "OpenRouter answered no transcript",
      502,
    );
  }
  return text;
}

function transcriptionInstruction(language?: string): string {
  const hint = language ? ` The spoken language is ${language}.` : "";
  return `Transcribe this meeting audio accurately.${hint} Return only the transcript, with no commentary or formatting.`;
}

function bytesToBase64(buffer: ArrayBuffer): string {
  return btoa(encodeChunks(new Uint8Array(buffer)).join(""));
}

function encodeChunks(bytes: Uint8Array): string[] {
  if (!bytes.length) return [];
  const size = 0x8000;
  return [
    String.fromCharCode(...bytes.subarray(0, size)),
    ...encodeChunks(bytes.subarray(size)),
  ];
}

function responseText(body: unknown): string {
  return (
    outputItems(body).flatMap(contentItems).map(partText).find(Boolean) ?? ""
  );
}

function outputItems(body: unknown): unknown[] {
  if (!body) return [];
  const output = (body as { output?: unknown }).output;
  return Array.isArray(output) ? output : [];
}

function contentItems(item: unknown): unknown[] {
  if (!item) return [];
  const content = (item as { content?: unknown }).content;
  return Array.isArray(content) ? content : [];
}

function partText(part: unknown): string {
  if (!part) return "";
  const text = (part as { text?: unknown }).text;
  return typeof text === "string" ? text.trim() : "";
}

export class TranscriptionRefused extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
