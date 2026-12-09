const models: Array<{ name: string; thinkingBudget?: number }> = [
  { name: "gemini-3.5-flash", thinkingBudget: 0 },
  { name: "gemini-3.1-flash-lite" },
  { name: "gemini-3.5-flash-lite" },
  { name: "gemini-flash-lite-latest" },
];

type Schema<T> = {
  safeParse(value: unknown): { success: true; data: T } | { success: false };
};

export async function generateWithGemini<T>({
  key, parts, schema, measure, fetcher = fetch,
  totalMs = 45000, attemptMs = 25000,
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

  for (const { name: model, thinkingBudget } of models) {
    const remaining = Math.floor(deadline - performance.now());
    if (remaining <= 0) break;
    const body = JSON.stringify({
      contents: [{ parts }],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.2,
        ...(thinkingBudget !== undefined && { thinkingConfig: { thinkingBudget } }),
      },
    });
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
          console.warn(JSON.stringify({ event: "gemini_http_error", model, status: response.status }));
          return { retry: [404, 408, 429].includes(response.status) || response.status >= 500 };
        }
        const output = await response.json();
        const text = output.candidates?.[0]?.content?.parts
          ?.filter((part: { thought?: boolean }) => !part.thought)
          .map((part: { text?: string }) => part.text ?? "").join("") ?? "";
        const result = schema.safeParse(JSON.parse(text.trim().replace(/^```(?:json)?\s*|```$/gi, "")));
        if (!result.success) {
          console.warn(JSON.stringify({ event: "gemini_schema_error", model }));
          return { retry: true };
        }
        return { data: result.data };
      });
      if ("data" in attempt && attempt.data !== undefined) return { data: attempt.data, model };
      if (!attempt.retry) break;
    } catch (error) {
      console.warn(JSON.stringify({
        event: "gemini_attempt_error",
        model,
        message: error instanceof Error ? error.message : String(error),
      }));
      // Transporte, timeout e corpo inválido podem ser recuperados pelo fallback.
    }
  }
  return null;
}
