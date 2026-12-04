const models = ["gemini-2.5-flash", "gemini-flash-lite-latest"];

type Schema<T> = {
  safeParse(value: unknown): { success: true; data: T } | { success: false };
};

export async function generateWithGemini<T>({
  key, parts, schema, measure, fetcher = fetch,
  totalMs = 24000, attemptMs = 14000,
}: {
  key: string;
  parts: Array<Record<string, unknown>>;
  schema: Schema<T>;
  measure: <R>(phase: string, action: () => Promise<R>) => Promise<R>;
  fetcher?: typeof fetch;
  totalMs?: number;
  attemptMs?: number;
}) {
  const deadline = performance.now() + totalMs;
  const body = JSON.stringify({
    contents: [{ parts }],
    generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
  });

  for (const model of models) {
    const remaining = Math.floor(deadline - performance.now());
    if (remaining <= 0) break;
    try {
      const attempt = await measure("gemini", async () => {
        const response = await fetcher(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-goog-api-key": key },
            body,
            signal: AbortSignal.timeout(Math.min(remaining, attemptMs)),
          }
        );
        if (!response.ok) {
          return { retry: [404, 408, 429].includes(response.status) || response.status >= 500 };
        }
        const output = await response.json();
        const text = output.candidates?.[0]?.content?.parts
          ?.filter((part: { thought?: boolean }) => !part.thought)
          .map((part: { text?: string }) => part.text ?? "").join("") ?? "";
        const result = schema.safeParse(JSON.parse(text.trim().replace(/^```(?:json)?\s*|```$/gi, "")));
        return result.success ? { data: result.data } : { retry: true };
      });
      if ("data" in attempt && attempt.data !== undefined) return { data: attempt.data, model };
      if (!attempt.retry) break;
    } catch {
      // Transporte, timeout e corpo inválido podem ser recuperados pelo fallback.
    }
  }
  return null;
}
