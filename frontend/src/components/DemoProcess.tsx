"use client";

export type DemoStage =
  | "idle"
  | "quoting"
  | "signing"
  | "auction"
  | "settling"
  | "filled"
  | "failed";

const STAGES: { id: DemoStage; label: string }[] = [
  { id: "quoting", label: "Quote" },
  { id: "signing", label: "Sign intent" },
  { id: "auction", label: "OFA auction" },
  { id: "settling", label: "Reactor.fill" },
  { id: "filled", label: "Confirmed" },
];

function stageIndex(stage: DemoStage): number {
  if (stage === "idle") return -1;
  if (stage === "failed") return 3;
  return STAGES.findIndex((s) => s.id === stage);
}

export function DemoProcessTimeline({
  stage,
  detail,
}: {
  stage: DemoStage;
  detail?: string | null;
}) {
  const active = stageIndex(stage);
  return (
    <div className="space-y-3" data-tour="demo-timeline">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
          Live demo process
        </h3>
        {stage === "failed" && (
          <span className="status-pill status-failed">failed</span>
        )}
        {stage === "filled" && (
          <span className="status-pill status-closed">filled</span>
        )}
      </div>
      <ol className="space-y-2">
        {STAGES.map((s, i) => {
          const done = active > i || (stage === "filled" && i <= active);
          const current = active === i && stage !== "filled";
          return (
            <li
              key={s.id}
              className={`flex items-start gap-3 rounded-[var(--radius)] border px-3 py-2 text-xs ${
                current
                  ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                  : done
                    ? "border-[var(--line)] bg-[var(--bg)]"
                    : "border-[var(--line)] opacity-50"
              }`}
            >
              <span
                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                  done || current
                    ? "bg-[var(--accent)] text-white"
                    : "bg-[var(--line-strong)] text-[var(--muted)]"
                }`}
              >
                {done && !current ? "✓" : i + 1}
              </span>
              <div className="min-w-0">
                <p className="font-semibold text-[var(--ink)]">{s.label}</p>
                {current && detail && (
                  <p className="mt-0.5 text-[var(--ink-soft)]">{detail}</p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export interface InvocationRow {
  step: number;
  contract: string;
  method: string;
  args: Record<string, unknown>;
  status: string;
}

export function ContractInvocationPanel({
  reactorId,
  invocations,
  txHash,
  explorer,
  network,
}: {
  reactorId?: string | null;
  invocations: InvocationRow[];
  txHash?: string | null;
  explorer?: string | null;
  network: string;
}) {
  if (!reactorId && invocations.length === 0) return null;
  return (
    <div
      className="rounded-[var(--radius)] border border-[var(--line)] bg-[var(--bg)] p-3"
      data-tour="demo-contract"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold text-[var(--ink)]">
          Soroban invocations
        </h3>
        {reactorId && (
          <a
            className="mono text-[0.65rem] text-[var(--accent)] underline"
            href={`https://stellar.expert/explorer/${network}/contract/${reactorId}`}
            target="_blank"
            rel="noreferrer"
          >
            {reactorId.slice(0, 8)}…{reactorId.slice(-4)}
          </a>
        )}
      </div>
      <ul className="mt-2 space-y-2">
        {invocations.map((inv) => (
          <li
            key={`${inv.step}-${inv.method}`}
            className="rounded border border-[var(--line)] px-2 py-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="mono text-[0.7rem] font-semibold text-[var(--ink)]">
                {inv.method}()
              </span>
              <span className={`status-pill status-${inv.status === "success" ? "closed" : inv.status === "failed" ? "failed" : "open"}`}>
                {inv.status}
              </span>
            </div>
            <pre className="mt-1 max-h-24 overflow-auto whitespace-pre-wrap break-all text-[0.65rem] text-[var(--muted)]">
              {JSON.stringify(inv.args, null, 0)}
            </pre>
          </li>
        ))}
      </ul>
      {txHash && (
        <p className="mt-2 text-xs text-[var(--ink-soft)]">
          Tx{" "}
          {explorer && !txHash.startsWith("dry_") ? (
            <a
              className="mono text-[var(--accent)] underline"
              href={explorer}
              target="_blank"
              rel="noreferrer"
            >
              {txHash.slice(0, 18)}…
            </a>
          ) : (
            <span className="mono">{txHash}</span>
          )}
        </p>
      )}
    </div>
  );
}
