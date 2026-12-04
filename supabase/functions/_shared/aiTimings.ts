export function aiTimings(request: Request, flow: string, version = "v1") {
  let id: string = crypto.randomUUID();
  function correlate(value: unknown) {
    if (typeof value === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)) id = value;
  }
  correlate(request.headers.get("x-request-id"));
  const start = performance.now();
  const phases: Record<string, number[]> = {};

  return {
    correlate,
    setFlow(value: string) { flow = value; },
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
        event: "ai_edge", version, id, flow, status, phases,
        attempts: phases.gemini?.length ?? 0,
        durationMs: Math.round(performance.now() - start),
      }));
    },
  };
}
