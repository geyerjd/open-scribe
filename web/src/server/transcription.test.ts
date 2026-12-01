import { beforeEach, describe, expect, it, vi } from "vitest";

// The Gateway's OpenRouter fetch, faked: records the request, answers what the
// test sets. The Worker env is empty; nothing reads it past createGatewayFetch.
const fake = vi.hoisted(() => ({
  requests: [] as { url: string; init: RequestInit }[],
  createError: null as Error | null,
  answer: () =>
    Response.json({
      output: [{ content: [{ type: "output_text", text: " Hello there " }] }],
    }),
}));
vi.mock("cloudflare:workers", () => ({ env: {} }));
vi.mock("@every-app/sdk/server", async (original) => ({
  ...(await original<typeof import("@every-app/sdk/server")>()),
  createGatewayFetch: () => {
    if (fake.createError) throw fake.createError;
    return async (url: string, init: RequestInit) => {
      fake.requests.push({ url, init });
      return fake.answer();
    };
  },
}));

const { mintTranscriptionToken, transcribeChunk, TranscriptionRefused } =
  await import("./transcription");

const request = new Request("https://scribe.test/api/v1/x");
const wav = new File([new Uint8Array(44)], "chunk.wav", { type: "audio/wav" });

beforeEach(() => {
  fake.requests = [];
  fake.createError = null;
  fake.answer = () =>
    Response.json({
      output: [{ content: [{ type: "output_text", text: " Hello there " }] }],
    });
});

describe("transcribeChunk", () => {
  it("posts the chunk to an OpenAI audio model through OpenRouter", async () => {
    expect(await transcribeChunk(request, wav, "en")).toBe("Hello there");
    const [sent] = fake.requests;
    expect(sent?.url).toBe(
      "http://every-app-gateway.internal/api/ai/openrouter/api/v1/responses",
    );
    const body = JSON.parse(String(sent?.init.body));
    expect(body).toMatchObject({
      model: "openai/gpt-audio-mini",
      store: false,
      input: [
        {
          role: "user",
          content: [
            { type: "input_text" },
            {
              type: "input_audio",
              input_audio: { format: "wav" },
            },
          ],
        },
      ],
    });
    expect(body.input[0].content[0].text).toContain("language is en");
    expect(atob(body.input[0].content[1].input_audio.data)).toHaveLength(44);
    expect(sent?.init.method).toBe("POST");
    expect(new Headers(sent?.init.headers).get("content-type")).toBe(
      "application/json",
    );
  });

  it("preserves a multi-block WAV exactly and omits an absent language hint", async () => {
    const bytes = Uint8Array.from(
      { length: 0x8001 },
      (_, index) => index % 251,
    );
    const large = new File([bytes], "large.wav", { type: "audio/wav" });
    await transcribeChunk(request, large);
    const body = JSON.parse(String(fake.requests[0]?.init.body));
    const decoded = Uint8Array.from(
      atob(body.input[0].content[1].input_audio.data),
      (character) => character.charCodeAt(0),
    );
    expect(decoded).toEqual(bytes);
    expect(body.input[0].content[0].text).toBe(
      "Transcribe this meeting audio accurately. Return only the transcript, with no commentary or formatting.",
    );
  });

  it("turns a Gateway refusal into the code and sentence the API shows", async () => {
    fake.answer = () =>
      Response.json(
        {
          error: "forbidden",
          code: "ai_route_not_allowed",
          message: "Not allowed",
        },
        {
          status: 403,
          headers: { "x-everyapp-error": "ai_route_not_allowed" },
        },
      );
    await expect(transcribeChunk(request, wav)).rejects.toMatchObject({
      name: "Error",
      code: "ai_route_not_allowed",
      status: 403,
      message: "Not allowed",
    });
    await expect(transcribeChunk(request, wav)).rejects.toBeInstanceOf(
      TranscriptionRefused,
    );
  });

  it("uses the Gateway setup sentence when a refusal provides one", async () => {
    fake.answer = () =>
      Response.json(
        {
          code: "ai_provider_not_configured",
          message: "Provider missing",
          setup: "Configure OpenRouter.",
        },
        {
          status: 503,
          headers: { "x-everyapp-error": "ai_provider_not_configured" },
        },
      );
    await expect(transcribeChunk(request, wav)).rejects.toMatchObject({
      message: "Configure OpenRouter.",
    });
  });

  it("converts a local Gateway setup error and preserves unrelated errors", async () => {
    const { GatewayRefusalError } = await import("@every-app/sdk/server");
    fake.createError = new GatewayRefusalError({
      status: 503,
      code: "ai_provider_not_configured",
      message: "Provider missing",
      setup: "Configure OpenRouter.",
    });
    await expect(transcribeChunk(request, wav)).rejects.toMatchObject({
      name: "Error",
      code: "ai_provider_not_configured",
      status: 503,
      message: "Configure OpenRouter.",
    });

    const unrelated = new Error("network down");
    fake.createError = unrelated;
    await expect(transcribeChunk(request, wav)).rejects.toBe(unrelated);
  });

  it("reports a non-refusal provider error", async () => {
    fake.answer = () => new Response("provider failed", { status: 500 });
    await expect(transcribeChunk(request, wav)).rejects.toMatchObject({
      code: "openrouter_error",
      status: 502,
      message: "OpenRouter answered 500",
    });
  });

  it("refuses an empty OpenRouter transcript", async () => {
    fake.answer = () => Response.json({ output: [] });
    await expect(transcribeChunk(request, wav)).rejects.toMatchObject({
      code: "openrouter_error",
      status: 502,
      message: "OpenRouter answered no transcript",
    });
  });

  it.each([
    null,
    "not an object",
    { output: [null] },
    { output: [{ content: [null] }] },
    { output: [{ content: [{ text: 42 }] }] },
  ])("refuses a malformed transcript payload: %j", async (payload) => {
    fake.answer = () => Response.json(payload);
    await expect(transcribeChunk(request, wav)).rejects.toMatchObject({
      message: "OpenRouter answered no transcript",
    });
  });
});

describe("mintTranscriptionToken", () => {
  it("forces the recorder onto chunked OpenRouter transcription", async () => {
    await expect(
      mintTranscriptionToken(request, { source: "mixed" }),
    ).rejects.toMatchObject({
      code: "ai_route_not_allowed",
      status: 403,
      message:
        "Realtime transcription is unavailable through OpenRouter; use audio chunks.",
    });
    expect(fake.requests).toEqual([]);
  });
});
