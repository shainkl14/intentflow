"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import "./landing.css";

const PROBLEM_POINTS = [
  {
    title: "Venue hopping",
    detail:
      "Liquidity sits split across native SDEX, protocol AMMs, and Soroban DEXs. Traders chase quotes by hand and still leave fill on the table.",
  },
  {
    title: "Incomplete aggregators",
    detail:
      "Soroswap-style routers cover Soroban pools — not the classic order book. Horizon path payments cover SDEX — not the Soroban matrix.",
  },
  {
    title: "Protocol split",
    detail:
      "Classic ops and Soroban invokes cannot share one transaction. Cross-venue routes need solvers with inventory, not another single-venue button.",
  },
] as const;

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Quote",
    body: "Pathfinder builds a unified liquidity graph and returns sdex_only, soroban_only, and best_combined routes for the same pair.",
  },
  {
    step: "02",
    title: "Sign once",
    body: "You sign a swap intent — amount, asset pair, slippage, expiry — not a brittle multi-step venue script.",
  },
  {
    step: "03",
    title: "Order Flow Auction",
    body: "Solvers compete on amount_out, speed, and capital. On Stellar that is price discovery across fragmented books — not Ethereum-style sandwich racing.",
  },
  {
    step: "04",
    title: "Fill & settle",
    body: "Winner executes: atomic for single-environment routes, or hybrid via solver inventory when SDEX and Soroban must both clear. (IntentReactor on-chain auth — shipping)",
  },
] as const;

const SCOPE_LIVE = [
  "Unified Pathfinder quotes across SDEX + Soroban venues (XLM ↔ USDC corridor)",
  "Signed swap intents and Order Flow Auction with a reference solver",
  "Trading console: quote → sign → auction → fill on testnet",
] as const;

const SCOPE_NEXT = [
  "Competitive multi-solver network with open bidding",
  "Broader venue coverage and hybrid inventory at scale",
  "IntentReactor composable-auth settlement path hardened for production",
] as const;

export default function LandingPage() {
  useEffect(() => {
    const VIDEO_URL =
      "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260616_212935_bbf608da-62d1-4f25-9be4-c346e4d09cc8.mp4";
    const canvas = document.getElementById("video-canvas") as HTMLCanvasElement | null;
    const videoEl = document.getElementById("video-fallback") as HTMLVideoElement | null;
    if (!canvas || !videoEl) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let frames: ImageBitmap[] = [];
    let framesReady = false;
    let lastFrameIndex = -1;
    let videoSeeking = false;
    let animationFrameId = 0;

    function resizeCanvas() {
      const dpr = Math.min(window.devicePixelRatio, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.round(rect.width * dpr);
      const h = Math.round(rect.height * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      lastFrameIndex = -1;
    }

    async function extractFrames() {
      try {
        const response = await fetch(VIDEO_URL, { mode: "cors" });
        const blob = await response.blob();
        const objectUrl = URL.createObjectURL(blob);
        const video = document.createElement("video");
        video.muted = true;
        video.playsInline = true;
        video.crossOrigin = "anonymous";
        video.preload = "auto";
        video.src = objectUrl;

        await new Promise<void>((resolve, reject) => {
          video.onloadedmetadata = () => resolve();
          video.onerror = () => reject();
          setTimeout(() => reject(), 15000);
        });

        const scale = Math.min(1, 1280 / video.videoWidth);
        const scaledWidth = Math.round(video.videoWidth * scale);
        const scaledHeight = Math.round(video.videoHeight * scale);
        const frameCount = Math.max(30, Math.min(90, Math.round(video.duration * 20)));

        for (let i = 0; i < frameCount; i++) {
          const time = (i / (frameCount - 1)) * (video.duration - 0.05);
          video.currentTime = time;
          await new Promise<void>((resolve, reject) => {
            const onSeeked = () => {
              video.removeEventListener("seeked", onSeeked);
              resolve();
            };
            video.addEventListener("seeked", onSeeked);
            setTimeout(() => {
              video.removeEventListener("seeked", onSeeked);
              reject();
            }, 3000);
          });
          const bitmap = await createImageBitmap(video, {
            resizeWidth: scaledWidth,
            resizeHeight: scaledHeight,
          });
          frames.push(bitmap);
        }

        if (frames.length > 0) {
          framesReady = true;
          canvas.style.visibility = "visible";
          videoEl.style.display = "none";
        }
        URL.revokeObjectURL(objectUrl);
      } catch {
        /* fallback to video seeking */
      }
    }

    function getProgress() {
      const vh = window.innerHeight;
      return Math.max(0, Math.min(1, window.scrollY / Math.max(vh * 0.85, 1)));
    }

    function drawFrame(frame: ImageBitmap) {
      const cw = canvas.width;
      const ch = canvas.height;
      const s = Math.max(cw / frame.width, ch / frame.height);
      const dw = frame.width * s;
      const dh = frame.height * s;
      ctx.drawImage(frame, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
    }

    function videoTick() {
      const progress = getProgress();
      if (framesReady && frames.length > 0) {
        const idx = Math.round(progress * (frames.length - 1));
        if (idx !== lastFrameIndex && frames[idx]) {
          lastFrameIndex = idx;
          drawFrame(frames[idx]);
        }
      } else if (videoEl.duration && isFinite(videoEl.duration) && videoEl.readyState >= 1) {
        const target = progress * videoEl.duration;
        if (!videoSeeking && Math.abs(videoEl.currentTime - target) > 0.001) {
          videoSeeking = true;
          videoEl.currentTime = target;
        }
      }
      animationFrameId = requestAnimationFrame(videoTick);
    }

    videoEl.addEventListener("seeked", () => {
      videoSeeking = false;
    });
    canvas.style.visibility = "hidden";
    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);
    animationFrameId = requestAnimationFrame(videoTick);
    void extractFrames();

    const pCanvas = document.getElementById("particles-canvas") as HTMLCanvasElement | null;
    let pAnimFrameId = 0;
    let particles: { x: number; y: number; vx: number; vy: number; size: number; opacity: number }[] =
      [];
    const pCtx = pCanvas?.getContext("2d") ?? null;

    function resizeParticles() {
      if (!pCanvas) return;
      pCanvas.width = window.innerWidth;
      pCanvas.height = window.innerHeight;
      particles = [];
      const count = Math.floor((pCanvas.width * pCanvas.height) / 14000);
      for (let i = 0; i < count; i++) {
        particles.push({
          x: Math.random() * pCanvas.width,
          y: Math.random() * pCanvas.height,
          vx: (Math.random() - 0.5) * 0.3,
          vy: (Math.random() - 0.5) * 0.3,
          size: Math.random() * 1.5 + 0.5,
          opacity: Math.random() * 0.55 + 0.15,
        });
      }
    }

    function animateParticles() {
      if (!pCanvas || !pCtx) return;
      pCtx.clearRect(0, 0, pCanvas.width, pCanvas.height);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0) p.x = pCanvas.width;
        if (p.x > pCanvas.width) p.x = 0;
        if (p.y < 0) p.y = pCanvas.height;
        if (p.y > pCanvas.height) p.y = 0;
        pCtx.beginPath();
        pCtx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        pCtx.fillStyle = `rgba(255,255,255,${p.opacity})`;
        pCtx.fill();
      }
      pAnimFrameId = requestAnimationFrame(animateParticles);
    }

    if (pCanvas && pCtx) {
      resizeParticles();
      window.addEventListener("resize", resizeParticles);
      animateParticles();
    }

    function updateHeroOpacity() {
      const fade = Math.max(0, 1 - window.scrollY / (window.innerHeight * 0.45));
      const hero = document.getElementById("hero");
      if (hero) hero.style.opacity = fade.toString();
    }
    window.addEventListener("scroll", updateHeroOpacity, { passive: true });

    return () => {
      window.removeEventListener("resize", resizeCanvas);
      window.removeEventListener("resize", resizeParticles);
      window.removeEventListener("scroll", updateHeroOpacity);
      cancelAnimationFrame(animationFrameId);
      cancelAnimationFrame(pAnimFrameId);
    };
  }, []);

  return (
    <>
      <div id="scroll-video-container">
        <canvas id="video-canvas" />
        <video
          id="video-fallback"
          muted
          playsInline
          preload="auto"
          crossOrigin="anonymous"
          src="https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260616_212935_bbf608da-62d1-4f25-9be4-c346e4d09cc8.mp4"
        />
        <div className="overlay" />
      </div>

      <canvas id="particles-canvas" />

      <nav>
        <div className="nav-brand">
          <span className="logo">IntentFlow</span>
          <div className="nav-links">
            <a href="#problem">Problem</a>
            <a href="#example">Example</a>
            <a href="#how-it-works">How it works</a>
            <a href="#roadmap">Status</a>
            <Link href="/swap">Swap</Link>
          </div>
        </div>
        <Link href="/swap" className="nav-cta">
          Launch app
        </Link>
      </nav>

      <div id="content">
        <section id="hero">
          <div className="gradient-overlay" />
          <div className="content">
            <p className="brand">IntentFlow</p>
            <h1>Sign once. Best path wins.</h1>
            <p className="hero-support">
              Intent-centric swaps across Stellar&apos;s fragmented liquidity — SDEX, AMMs, and
              Soroban DEXs — with solvers competing to fill.
            </p>
            <div className="ctas">
              <Link href="/swap" className="cta-btn">
                Start swapping <span>&rarr;</span>
              </Link>
              <Link href="/swap?onboard=1" className="cta-btn cta-ghost">
                Getting started <span>&rarr;</span>
              </Link>
            </div>
          </div>
          <div className="bounce-arrow">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth="2"
              stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
            </svg>
          </div>
        </section>

        <section id="problem" className="story-section">
          <div className="story-inner">
            <p className="eyebrow">The problem</p>
            <h2>Liquidity on Stellar is real — and split</h2>
            <p className="lede">
              Native order books, protocol AMMs, and Soroban DEXs (Soroswap, Phoenix, Aquarius) do
              not share one price surface. Manual venue hopping costs fill quality; incomplete
              aggregators leave half the graph behind.
            </p>
            <div className="point-grid">
              {PROBLEM_POINTS.map((point, i) => (
                <div key={point.title} className="point">
                  <p className="point-num">{String(i + 1).padStart(2, "0")}</p>
                  <h3>{point.title}</h3>
                  <p>{point.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="example" className="story-section alt">
          <div className="story-inner">
            <p className="eyebrow">Concrete example</p>
            <h2>Swapping USDC → XLM for best execution</h2>
            <p className="lede">Same trade. Two different journeys across the Stellar stack.</p>

            <div className="compare">
              <article>
                <p className="compare-label bad">Without IntentFlow</p>
                <h3>Manual venues</h3>
                <ol>
                  <li>
                    <strong>Shop around.</strong> Check SDEX path payments, then hop to a Soroban
                    AMM UI, then maybe another pool.
                  </li>
                  <li>
                    <strong>Incomplete view.</strong> A Soroban-only aggregator never sees the
                    classic book; Horizon paths never see Soroban depth.
                  </li>
                  <li>
                    <strong>Multi-step friction.</strong> Complex routes get abandoned — pitch
                    research cites high drop-off when users must stitch venues themselves.
                  </li>
                  <li>
                    <strong>Outcome.</strong> Worse average fill (tens of bps left on the table) and
                    no competition for your order flow.
                  </li>
                </ol>
              </article>
              <article>
                <p className="compare-label good">With IntentFlow</p>
                <h3>Quote → sign → OFA</h3>
                <ol>
                  <li>
                    <strong>One quote surface.</strong> Pathfinder returns{" "}
                    <code>sdex_only</code>, <code>soroban_only</code>, and{" "}
                    <code>best_combined</code> for USDC→XLM.
                  </li>
                  <li>
                    <strong>Sign once.</strong> You authorize the intent — not a brittle chain of
                    venue-specific txs.
                  </li>
                  <li>
                    <strong>Solvers bid.</strong> Order Flow Auction opens; the reference (or
                    competing) solver wins on amount_out and speed. Hybrid legs use inventory when
                    classic and Soroban cannot share one tx.
                  </li>
                  <li>
                    <strong>Outcome.</strong> Best available path fills without you becoming the
                    router. Sign once. Execute everywhere.
                  </li>
                </ol>
              </article>
            </div>

            <p className="closing">
              Without a unified intent layer, Stellar DeFi stays a collection of half-books. With
              IntentFlow, solvers compete to stitch them — and you keep the better fill.
            </p>
          </div>
        </section>

        <section id="how-it-works" className="story-section">
          <div className="story-inner">
            <p className="eyebrow">How it works</p>
            <h2>From quote to settlement</h2>
            <p className="lede">
              Indexer → Pathfinder → Intent API → OFA → fill. One lifecycle for traders, solvers,
              and integrators.
            </p>
            <div className="steps">
              {HOW_IT_WORKS.map((item) => (
                <div key={item.step} className="step-row">
                  <span className="step-num">{item.step}</span>
                  <div>
                    <h3>{item.title}</h3>
                    <p>{item.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="roadmap" className="story-section alt">
          <div className="story-inner">
            <p className="eyebrow">Status</p>
            <h2>Built now — coming next</h2>
            <p className="lede">
              The quote → intent → auction → fill path runs on testnet today. Open solver
              competition and production settlement harden in later phases — not as a mock of the
              console you can use now.
            </p>
            <div className="scope-grid">
              <div>
                <h3 className="scope-live">Live today</h3>
                <ul>
                  {SCOPE_LIVE.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="scope-next">Coming next</h3>
                <ul>
                  {SCOPE_NEXT.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="story-ctas">
              <Link href="/swap" className="cta-btn">
                Open trading console <span>&rarr;</span>
              </Link>
              <Link href="/swap?onboard=1" className="cta-btn cta-ghost">
                Guided setup
              </Link>
            </div>
          </div>
        </section>

        <footer className="landing-footer">
          IntentFlow · Stellar intent settlement · Sign once. Best path wins.
        </footer>
      </div>
    </>
  );
}
