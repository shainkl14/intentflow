"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { Joyride, ACTIONS, EVENTS, STATUS, type EventData } from "react-joyride";
import { useTour } from "@/hooks/useTour";
import { TOUR_STEPS, type TourHref } from "./tourSteps";

type TourApi = {
  hydrated: boolean;
  run: boolean;
  completed: boolean;
  restart: () => void;
  openTour: () => void;
};

const TourContext = createContext<TourApi | null>(null);

function pathMatches(pathname: string, href: TourHref) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function TourProvider({ children }: { children: ReactNode }) {
  const tour = useTour();
  const router = useRouter();
  const pathname = usePathname();
  const [stepIndex, setStepIndex] = useState(0);
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;

  const ensureRoute = useCallback(
    async (href: TourHref) => {
      if (pathMatches(pathnameRef.current, href)) return;
      router.push(href);
      await new Promise<void>((resolve) => {
        const started = Date.now();
        const tick = () => {
          if (pathMatches(pathnameRef.current, href) || Date.now() - started > 2500) {
            resolve();
            return;
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      await new Promise((r) => setTimeout(r, 120));
    },
    [router],
  );

  const prepareStep = useCallback(
    async (step: (typeof TOUR_STEPS)[number]) => {
      await ensureRoute(step.data.href);
    },
    [ensureRoute],
  );

  useEffect(() => {
    if (!tour.hydrated || !tour.run) return;
    setStepIndex(0);
    void prepareStep(TOUR_STEPS[0]);
  }, [tour.hydrated, tour.run, prepareStep]);

  const handleEvent = useCallback(
    async (data: EventData) => {
      const { action, index, status, type } = data;

      if (status === STATUS.FINISHED) {
        tour.complete();
        setStepIndex(0);
        return;
      }
      if (status === STATUS.SKIPPED) {
        tour.skip();
        setStepIndex(0);
        return;
      }

      if (type === EVENTS.STEP_AFTER || type === EVENTS.TARGET_NOT_FOUND) {
        const nextIndex = index + (action === ACTIONS.PREV ? -1 : 1);
        if (nextIndex < 0 || nextIndex >= TOUR_STEPS.length) {
          if (nextIndex >= TOUR_STEPS.length) {
            tour.complete();
            setStepIndex(0);
          }
          return;
        }
        await prepareStep(TOUR_STEPS[nextIndex]);
        setStepIndex(nextIndex);
      }
    },
    [prepareStep, tour],
  );

  const restart = useCallback(() => {
    setStepIndex(0);
    tour.restart();
    void prepareStep(TOUR_STEPS[0]);
  }, [prepareStep, tour]);

  const api: TourApi = {
    hydrated: tour.hydrated,
    run: tour.run,
    completed: tour.completed,
    restart,
    openTour: tour.openTour,
  };

  return (
    <TourContext.Provider value={api}>
      {children}
      {tour.hydrated && (
        <Joyride
          continuous
          run={tour.run}
          stepIndex={stepIndex}
          steps={TOUR_STEPS}
          scrollToFirstStep
          onEvent={handleEvent}
          options={{
            primaryColor: "#1f5a7a",
            backgroundColor: "#ffffff",
            textColor: "#141816",
            arrowColor: "#ffffff",
            overlayColor: "rgba(20, 24, 22, 0.55)",
            width: 420,
            zIndex: 10000,
            spotlightPadding: 8,
            spotlightRadius: 10,
            blockTargetInteraction: false,
            showProgress: true,
            buttons: ["back", "skip", "primary"],
            overlayClickAction: false,
            targetWaitTimeout: 2500,
            skipBeacon: true,
          }}
          locale={{
            back: "Back",
            close: "Close",
            last: "Finish",
            next: "Next",
            skip: "Skip tour",
          }}
        />
      )}
    </TourContext.Provider>
  );
}

export function useTourContext() {
  const ctx = useContext(TourContext);
  if (!ctx) {
    throw new Error("useTourContext must be used within TourProvider");
  }
  return ctx;
}
