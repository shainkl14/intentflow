"use client";

import Link from "next/link";
import { ONBOARDING_STEPS, type OnboardingStep } from "./steps";

interface OnboardingModalProps {
  open: boolean;
  step: OnboardingStep;
  stepIndex: number;
  total: number;
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
  onClose: () => void;
}

export function OnboardingModal({
  open,
  step,
  stepIndex,
  total,
  onNext,
  onBack,
  onSkip,
  onClose,
}: OnboardingModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[200] flex items-end justify-center bg-[rgba(20,24,22,0.55)] p-4 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="intentflow-onboard-title"
    >
      <div className="relative w-full max-w-lg overflow-hidden rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface)] shadow-xl">
        <div className="absolute inset-x-0 top-0 h-1 bg-[var(--line)]">
          <div
            className="h-full bg-[var(--accent)] transition-all duration-300 motion-reduce:transition-none"
            style={{ width: `${((stepIndex + 1) / total) * 100}%` }}
          />
        </div>

        <div className="flex items-start justify-between gap-3 px-5 pb-0 pt-6 sm:px-6 sm:pt-7">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--accent)]">
              Getting started
            </p>
            <p className="mt-0.5 text-xs text-[var(--muted)]">
              Step {stepIndex + 1} of {total}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-[var(--radius)] text-[var(--muted)] transition hover:bg-[var(--accent-soft)] hover:text-[var(--ink)]"
            aria-label="Close onboarding"
          >
            ×
          </button>
        </div>

        <div className="px-5 py-5 sm:px-6 sm:pb-6">
          <h2
            id="intentflow-onboard-title"
            className="text-2xl font-semibold tracking-tight text-[var(--ink)]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {step.title}
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[var(--ink-soft)]">{step.body}</p>

          <ol className="mt-5 flex gap-1.5">
            {ONBOARDING_STEPS.map((s, i) => (
              <li
                key={s.id}
                className={`h-1.5 flex-1 rounded-full ${
                  i <= stepIndex ? "bg-[var(--accent)]" : "bg-[var(--line)]"
                }`}
                title={s.title}
              />
            ))}
          </ol>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={onSkip}
              className="min-h-11 px-2 text-sm text-[var(--muted)] transition hover:text-[var(--ink)]"
            >
              Skip guide
            </button>
            <div className="flex flex-wrap gap-2">
              {stepIndex > 0 && (
                <button type="button" onClick={onBack} className="btn-outline min-h-11 px-5">
                  Back
                </button>
              )}
              <Link href={step.href} onClick={onNext} className="btn-accent min-h-11 px-6">
                {stepIndex >= total - 1 ? "Finish" : "Continue"}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
