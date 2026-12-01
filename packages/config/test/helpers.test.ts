import { describe, expect, it } from "vitest";
import { envValue } from "../src/paths.js";
import { describeIssues, isHttpUrl, storedConfigSchema } from "../src/schema.js";

/** The message describeIssues gives for a config that fails the schema. */
function problemsWith(config: unknown): string {
  const result = storedConfigSchema.safeParse(config);
  if (result.success) throw new Error("expected the config to be rejected");
  return describeIssues(result.error);
}

// Five problems in `version` and `model`: one for each field.
const fiveProblems = { version: 2, model: { preset: "nope", apiKey: " ", model: " ", baseUrl: "ftp://example.com" } };

describe("isHttpUrl", () => {
  it("accepts http and https URLs", () => {
    expect(isHttpUrl("http://localhost:11434/v1")).toBe(true);
    expect(isHttpUrl("https://api.openai.com/v1")).toBe(true);
  });

  it("accepts the scheme in any case", () => {
    expect(isHttpUrl("HTTPS://API.OPENAI.COM/v1")).toBe(true);
  });

  it("rejects other schemes", () => {
    expect(isHttpUrl("ftp://example.com")).toBe(false);
    expect(isHttpUrl("file:///etc/hosts")).toBe(false);
    expect(isHttpUrl("ws://localhost:1234")).toBe(false);
  });

  it("rejects text that is not a URL instead of throwing", () => {
    expect(isHttpUrl("")).toBe(false);
    expect(isHttpUrl("not a url")).toBe(false);
    expect(isHttpUrl("localhost:11434")).toBe(false);
  });
});

describe("envValue", () => {
  it("returns the value with spaces trimmed", () => {
    expect(envValue({ CLIPY_X: "  ollama \n" }, "CLIPY_X")).toBe("ollama");
  });

  it("treats a missing, empty or blank variable as unset", () => {
    expect(envValue({}, "CLIPY_X")).toBeUndefined();
    expect(envValue({ CLIPY_X: "" }, "CLIPY_X")).toBeUndefined();
    expect(envValue({ CLIPY_X: "   " }, "CLIPY_X")).toBeUndefined();
  });

  it("reads only the environment it is given", () => {
    process.env.CLIPY_ENV_VALUE_TEST = "from process.env";
    try {
      expect(envValue({}, "CLIPY_ENV_VALUE_TEST")).toBeUndefined();
    } finally {
      delete process.env.CLIPY_ENV_VALUE_TEST;
    }
  });
});

describe("describeIssues", () => {
  it("names the field with its full path", () => {
    expect(problemsWith({ transcription: { kind: "openai-compatible", baseUrl: "ftp://example.com", model: "m" } })).toBe(
      '"transcription.baseUrl": must be an http:// or https:// URL',
    );
  });

  it("lists every transcription kind when the kind is unknown", () => {
    expect(problemsWith({ transcription: { kind: "whisper-cloud" } })).toBe(
      '"transcription.kind": must be one of none, local, openai, groq, openai-compatible, deepgram, assemblyai, elevenlabs, gemini, revai',
    );
  });

  it("says the file must hold a JSON object when it holds something else", () => {
    expect(problemsWith("hello")).toBe("the file must contain a JSON object");
    expect(problemsWith([])).toBe("the file must contain a JSON object");
  });

  it("never repeats a key from the file in the message", () => {
    const message = problemsWith({
      transcription: { kind: "openai-compatible", baseUrl: "ftp://example.com", model: "m", apiKey: "sk-secret-123" },
    });
    expect(message).not.toContain("sk-secret-123");
  });

  it("lists five problems in full with no summary", () => {
    const message = problemsWith(fiveProblems);
    expect(message.split("; ")).toHaveLength(5);
    expect(message).not.toContain("more problem");
  });

  it("summarises a sixth problem as one more problem", () => {
    const message = problemsWith({ ...fiveProblems, transcription: { kind: "nope" } });
    expect(message.split("; ")).toHaveLength(6);
    expect(message.endsWith("; and 1 more problem")).toBe(true);
  });

  it("counts the rest in the plural past six", () => {
    const message = problemsWith({ ...fiveProblems, model: { ...fiveProblems.model, extra: 1 }, transcription: { kind: "nope" } });
    expect(message.endsWith("; and 2 more problems")).toBe(true);
  });
});
