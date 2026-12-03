export function aiTimings(request: Request, flow: string) {
  const supplied = request.headers.get("x-request-id") ?? "";
  const id = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(supplied)
    ? supplied
    : crypto.randomUUID();
  const start = performance.now();
  const phases: Record<string, number[]> = {};

  return {
    async measure<T>(phase: string, action: () => PromiseLike<T>): Promise<T> {
      const phaseStart = performance.now();
      try {
        return await action();
      } finally {
        (phases[phase] ??= []).push(Math.round(performance.now() - phaseStart));
      }
    },
    finish(status: number) {
      console.info(JSON.stringify({
        event: "ai_edge", version: "v1", id, flow, status, phases,
        attempts: phases.gemini?.length ?? 0,
        durationMs: Math.round(performance.now() - start),
      }));
    },
  };
}
