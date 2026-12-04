import { createInterface } from 'node:readline';

const metrics = new Map();
const edge = new Map();
const interactions = new Map();

for await (const line of createInterface({ input: process.stdin })) {
  let entry;
  try {
    entry = JSON.parse(line);
  } catch {
    continue;
  }
  const { event, version, flow, id } = entry;
  const key = JSON.stringify([version, flow]);
  if (!metrics.has(key)) metrics.set(key, new Map());
  const group = metrics.get(key);
  function count(name, value) {
    if (!Number.isFinite(value)) return;
    if (!group.has(name)) group.set(name, []);
    group.get(name).push(value);
  }

  if (event === 'ai_edge' && !edge.has(id)) {
    edge.set(id, key);
    count('edge.total.ms', entry.durationMs);
    count('edge.erro', Number(entry.status >= 400));
    count('edge.tentativas', entry.attempts);
    for (const [phase, durations] of Object.entries(entry.phases ?? {})) {
      for (const duration of durations) count('edge.' + phase + '.ms', duration);
    }
  }
  if (event === 'ai_interaction') {
    if (!interactions.has(id)) interactions.set(id, new Set());
    const phases = interactions.get(id);
    if (phases.has(entry.phase)) continue;
    phases.add(entry.phase);
    count('ui.' + entry.phase + '.ms', entry.durationMs);
    if (['result', 'error'].includes(entry.phase)) count('ui.erro', Number(entry.phase === 'error'));
  }
}

function quantile(values, q) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil(q * sorted.length) - 1];
}

for (const [key, group] of metrics) {
  const [version, flow] = JSON.parse(key);
  for (const [metric, values] of group) {
    const stats = metric.endsWith('.erro')
      ? { rate: values.reduce((sum, value) => sum + value, 0) / values.length }
      : { p50: quantile(values, .5), p95: quantile(values, .95) };
    console.log(JSON.stringify({ version, flow, metric, samples: values.length, ...stats }));
  }
}
