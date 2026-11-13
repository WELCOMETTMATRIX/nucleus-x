import type { ScientificAudit } from "./science";

export function downloadText(filename: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a"); a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function exportTrace(id: string, audit: ScientificAudit) {
  const header = "experiment_id,time_s,temperature_keV,density_1e20_m-3,fusion_MW,alpha_MW,neutron_MW,heating_MW,bremsstrahlung_MW,transport_MW,confinement_s,plasma_Q";
  const rows = audit.trace.map(s => [id, s.t, s.TkeV, s.n20, s.Pfus, s.Palpha, 0.8 * s.Pfus, audit.design.Pheat, s.Pbrem, s.Ploss, s.tauE, s.Q].join(","));
  downloadText(`${id}.csv`, [header, ...rows].join("\n"), "text/csv");
}
export async function exportPdf(id: string, body: string) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF();
  doc.setFont("helvetica"); doc.setFontSize(10);
  // Standard PDF font is ASCII; avoid silently dropping scientific symbols.
  const text = body.replaceAll("τ", "tau").replaceAll("κ", "kappa").replaceAll("β", "beta").replaceAll("μ", "mu").replaceAll("²", "^2").replaceAll("³", "^3").replaceAll("⁻", "-").replaceAll("⁰", "0").replaceAll("¹", "1").replaceAll("⁹", "9").replaceAll("⁸", "8").replaceAll("⁴", "4").replaceAll("⁵", "5").replaceAll("⁶", "6").replaceAll("⁷", "7").replaceAll("Σ", "sum").replaceAll("Δ", "delta").replaceAll("−", "-").replaceAll("–", "-").replaceAll("—", "-").replaceAll("±", "+/-").replaceAll("·", "*").replaceAll("×", "x").replaceAll("’", "'");
  const lines: string[] = doc.splitTextToSize(text, 178);
  let y = 20;
  for (const line of lines) { if (y > 277) { doc.addPage(); y = 20; } doc.text(line, 16, y); y += 4.7; }
  for (let i = 1; i <= doc.getNumberOfPages(); i++) { doc.setPage(i); doc.setFontSize(8); doc.text(`NUCLEUS X | ${id} | ${i}/${doc.getNumberOfPages()} | Simulation only`, 16, 290); }
  doc.save(`${id}.pdf`);
}