export function measureAiInteraction(flow: "analyze-job" | "analyze-skill" | "analyze-skill-file") {
  const id = crypto.randomUUID();
  const start = performance.now();
  function record(phase: string) {
    console.info(JSON.stringify({
      event: "ai_interaction", version: "v2", id, flow, phase,
      durationMs: Math.round(performance.now() - start),
    }));
  }
  function afterPaint(phase: string) {
    requestAnimationFrame(() => requestAnimationFrame(() => record(phase)));
  }
  return { id, record, afterPaint };
}
