import { enrichChart, type EnrichChartInput } from "@/lib/astro/ephemeris";
import type { ChartEnrichment } from "@/types/fieldwork";

export interface EnrichBatchRequest {
  type: "enrich-batch";
  items: { id: string; input: EnrichChartInput }[];
}

export interface EnrichBatchProgress {
  type: "progress";
  done: number;
  total: number;
}

export interface EnrichBatchResult {
  type: "done";
  results: { id: string; enrichment: ChartEnrichment }[];
}

self.onmessage = (ev: MessageEvent<EnrichBatchRequest>) => {
  const msg = ev.data;
  if (msg.type !== "enrich-batch") return;

  const total = msg.items.length;
  const results: { id: string; enrichment: ChartEnrichment }[] = [];

  for (let i = 0; i < total; i++) {
    const item = msg.items[i];
    const enrichment = enrichChart(item.input);
    results.push({ id: item.id, enrichment });

    if ((i + 1) % 25 === 0 || i + 1 === total) {
      const progress: EnrichBatchProgress = {
        type: "progress",
        done: i + 1,
        total,
      };
      self.postMessage(progress);
    }
  }

  const doneMsg: EnrichBatchResult = { type: "done", results };
  self.postMessage(doneMsg);
};
