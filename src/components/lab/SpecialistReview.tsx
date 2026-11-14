import { SPECIALISTS, type Collaboration } from "@/lib/hive/specialists";

export function SpecialistReview({ collaboration }: { collaboration: Collaboration | undefined }) {
  return <div className="space-y-3 text-xs" aria-label="Joint specialist review">
    <div className="flex flex-wrap gap-x-3 gap-y-2 font-mono text-primary">{SPECIALISTS.map(name => <span key={name}>{name}</span>)}</div>
    {collaboration ? <>
      <p className="text-muted-foreground">Cycle {collaboration.cycle} · {collaboration.candidatesReviewed.toLocaleString()} candidates · all six reviewed</p>
      {collaboration.findings.map(f => <details key={f.specialist} className="border-t border-border pt-2"><summary className="cursor-pointer">{f.specialist} <span className={f.status === "challenged" ? "text-destructive" : "text-muted-foreground"}>· {f.status}</span></summary><p className="mt-2 leading-relaxed">{f.evidence}</p><p className="mt-2 text-muted-foreground">Responds to: {f.respondsTo.join(", ")}</p><p className="mt-2 text-muted-foreground">{f.limitations}</p></details>)}
      <p className="border-t border-border pt-2"><span className="font-mono text-primary">Research Director · </span>{collaboration.decision}</p>
    </> : <p className="text-muted-foreground">Awaiting the first jointly reviewed cycle. Historical reports remain unchanged.</p>}
  </div>;
}