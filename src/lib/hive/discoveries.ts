import type { Discovery } from "./engine";

export function discoveryReport(d: Discovery): string {
  return [`## Cycle ${d.cycle}: ${d.text}`, `Type: ${d.kind ?? "legacy observation"}`,
    `Evidence: ${d.evidence ?? "Not recorded in the earlier model."}`,
    `Method: ${d.method ?? "Not recorded in the earlier model."}`,
    `Limitations: ${d.limitations ?? "Educational model observation; not independently validated."}`].join("\n\n");
}