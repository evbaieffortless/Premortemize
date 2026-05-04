import { useState, useCallback, useMemo, useRef, useEffect } from "react";

// ─── API ──────────────────────────────────────────────────────────────────────
async function callClaude(prompt, signal) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1000,
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!res.ok) throw new Error(`API error ${res.status}`);
  const data = await res.json();
  return data.content?.map((b) => b.text || "").join("") ?? "";
}

function parseJSON(text) {
  try {
    const cleaned = text.replace(/```json\s*/g, "").replace(/```\s*/g, "").trim();
    const start = cleaned.search(/[\[{]/);
    if (start === -1) return null;
    return JSON.parse(cleaned.slice(start));
  } catch {
    return null;
  }
}

// ─── Design tokens ────────────────────────────────────────────────────────────
const ACCENT = "#ff3b47";
const ACCENT2 = "#ff8c42";
const CARD_COLORS = ["#ff3b47", "#ff8c42", "#ffd166", "#c77dff", "#4cc9f0", "#06d6a0", "#ff6b9d"];

// ─── Global styles ────────────────────────────────────────────────────────────
const STYLES = `
  @import url('https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,300;0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700;1,9..40,300&family=DM+Mono:wght@400;500&display=swap');

  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  body {
    background: #080a10;
    font-family: 'DM Sans', sans-serif;
    -webkit-font-smoothing: antialiased;
  }

  :focus-visible {
    outline: 2px solid ${ACCENT};
    outline-offset: 3px;
    border-radius: 6px;
  }

  ::-webkit-scrollbar { width: 4px; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb { background: #1e2236; border-radius: 4px; }

  @keyframes fadeUp {
    from { opacity: 0; transform: translateY(20px); }
    to   { opacity: 1; transform: translateY(0); }
  }
  @keyframes shimmer {
    0%   { background-position: -400px 0; }
    100% { background-position: 400px 0; }
  }
  @keyframes breathe {
    0%, 100% { opacity: 0.5; transform: scale(1); }
    50%       { opacity: 1;   transform: scale(1.04); }
  }
  @keyframes checkIn {
    0%   { transform: scale(0.6); opacity: 0; }
    60%  { transform: scale(1.2); opacity: 1; }
    100% { transform: scale(1); }
  }
  @keyframes slideReveal {
    from { opacity: 0; transform: translateY(-8px); }
    to   { opacity: 1; transform: translateY(0); }
  }
  @keyframes barFill {
    from { width: 0%; }
  }
  @keyframes orb1 {
    0%, 100% { transform: translate(0px, 0px); }
    50%       { transform: translate(30px, -20px); }
  }
  @keyframes orb2 {
    0%, 100% { transform: translate(0px, 0px); }
    50%       { transform: translate(-20px, 30px); }
  }

  .evan-fade { animation: fadeUp 0.5s cubic-bezier(0.22, 1, 0.36, 1) both; }
  .evan-fade-1 { animation: fadeUp 0.5s 0.05s cubic-bezier(0.22, 1, 0.36, 1) both; }
  .evan-fade-2 { animation: fadeUp 0.5s 0.12s cubic-bezier(0.22, 1, 0.36, 1) both; }
  .evan-fade-3 { animation: fadeUp 0.5s 0.20s cubic-bezier(0.22, 1, 0.36, 1) both; }
  .evan-fade-4 { animation: fadeUp 0.5s 0.28s cubic-bezier(0.22, 1, 0.36, 1) both; }

  .btn-run {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    background: ${ACCENT};
    color: #fff;
    border: none;
    border-radius: 14px;
    padding: 16px 36px;
    font-size: 15px;
    font-weight: 600;
    letter-spacing: -0.1px;
    cursor: pointer;
    font-family: 'DM Sans', sans-serif;
    transition: transform 0.15s ease, box-shadow 0.15s ease, background 0.15s ease;
    position: relative;
    overflow: hidden;
  }
  .btn-run::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(to right, transparent 0%, rgba(255,255,255,0.08) 50%, transparent 100%);
    transform: translateX(-100%);
    transition: transform 0.4s ease;
  }
  .btn-run:hover::after { transform: translateX(100%); }
  .btn-run:hover {
    background: #e02d39;
    transform: translateY(-2px);
    box-shadow: 0 12px 40px rgba(255,59,71,0.35);
  }
  .btn-run:active { transform: translateY(0); box-shadow: none; }

  .btn-back {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: transparent;
    border: 1px solid #1e2236;
    color: #5a5d7a;
    border-radius: 10px;
    padding: 10px 18px;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    font-family: 'DM Sans', sans-serif;
    transition: border-color 0.2s, color 0.2s, background 0.2s;
  }
  .btn-back:hover { border-color: #2e3150; color: #9497b0; background: #0f1120; }

  .plan-textarea {
    width: 100%;
    min-height: 160px;
    background: #0c0e1a;
    border: 1px solid #1a1d30;
    border-radius: 16px;
    color: #d8d4cd;
    font-size: 15px;
    line-height: 1.8;
    padding: 20px 24px;
    resize: vertical;
    font-family: 'DM Sans', sans-serif;
    transition: border-color 0.2s, box-shadow 0.2s;
  }
  .plan-textarea::placeholder { color: #2e3150; }
  .plan-textarea:focus {
    outline: none;
    border-color: rgba(255,59,71,0.4);
    box-shadow: 0 0 0 4px rgba(255,59,71,0.08);
  }

  .failure-card {
    background: #0c0e1a;
    border: 1px solid #1a1d30;
    border-radius: 18px;
    overflow: hidden;
    margin-bottom: 12px;
    transition: border-color 0.2s;
  }
  .failure-card:hover { border-color: #252844; }

  .card-trigger {
    width: 100%;
    background: none;
    border: none;
    cursor: pointer;
    text-align: left;
    padding: 22px 26px;
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 16px;
    font-family: 'DM Sans', sans-serif;
  }
  .card-trigger:focus-visible { outline-offset: -2px; }

  .check-btn {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    width: 100%;
    background: none;
    border: none;
    text-align: left;
    padding: 10px 0;
    cursor: pointer;
    font-family: 'DM Sans', sans-serif;
    border-radius: 8px;
    transition: opacity 0.2s;
  }
  .check-btn.done { opacity: 0.38; }
  .check-btn:hover:not(.done) { opacity: 0.85; }

  .check-box {
    width: 20px;
    height: 20px;
    border-radius: 6px;
    border: 1.5px solid #2e3a4a;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    margin-top: 2px;
    transition: background 0.15s, border-color 0.15s;
  }
  .check-box.checked {
    background: #06d6a0;
    border-color: #06d6a0;
    animation: checkIn 0.25s cubic-bezier(0.22, 1, 0.36, 1);
  }

  .insight-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 12px;
    border-radius: 20px;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    font-family: 'DM Mono', monospace;
  }

  .step-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    transition: all 0.35s ease;
  }

  .shimmer-line {
    height: 14px;
    border-radius: 7px;
    background: linear-gradient(90deg, #111325 0%, #1a1d35 50%, #111325 100%);
    background-size: 400px 100%;
    animation: shimmer 1.4s ease-in-out infinite;
  }

  .progress-track {
    background: #111325;
    border-radius: 99px;
    height: 3px;
    overflow: hidden;
  }
  .progress-fill {
    height: 100%;
    border-radius: 99px;
    background: linear-gradient(90deg, ${ACCENT}, ${ACCENT2});
    transition: width 0.7s cubic-bezier(0.22, 1, 0.36, 1);
  }

  .reveal { animation: slideReveal 0.3s cubic-bezier(0.22, 1, 0.36, 1) both; }
`;

// ─── Eyebrow label ─────────────────────────────────────────────────────────────
function Eyebrow({ children, color = ACCENT }) {
  return (
    <p style={{
      fontSize: 11, fontFamily: "'DM Mono', monospace", letterSpacing: "0.12em",
      textTransform: "uppercase", color, marginBottom: 16,
    }}>
      {children}
    </p>
  );
}

// ─── Section divider ──────────────────────────────────────────────────────────
function Divider({ label }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 16, margin: "44px 0 24px" }}>
      <span style={{ fontSize: 12, fontWeight: 600, color: "#2e3150", textTransform: "uppercase", letterSpacing: "0.1em", whiteSpace: "nowrap" }}>
        {label}
      </span>
      <div style={{ flex: 1, height: 1, background: "#111325" }} aria-hidden="true" />
    </div>
  );
}

// ─── Input Screen ─────────────────────────────────────────────────────────────
function InputScreen({ plan, setPlan, onRun, err, setErr }) {
  const charCount = plan.trim().length;
  const ready = charCount >= 30;

  return (
    <div style={{
      minHeight: "100vh", display: "flex", flexDirection: "column", justifyContent: "center",
      maxWidth: 640, margin: "0 auto", padding: "60px 24px",
      position: "relative",
    }}>
      {/* Ambient orbs */}
      <div aria-hidden="true" style={{
        position: "fixed", top: "15%", left: "50%", transform: "translateX(-50%)",
        width: 600, height: 600, pointerEvents: "none", zIndex: 0,
      }}>
        <div style={{
          position: "absolute", width: 340, height: 340, borderRadius: "50%",
          background: "radial-gradient(circle, rgba(255,59,71,0.07) 0%, transparent 70%)",
          top: 0, left: "10%", animation: "orb1 8s ease-in-out infinite",
        }} />
        <div style={{
          position: "absolute", width: 280, height: 280, borderRadius: "50%",
          background: "radial-gradient(circle, rgba(255,140,66,0.05) 0%, transparent 70%)",
          bottom: 0, right: "10%", animation: "orb2 10s ease-in-out infinite",
        }} />
      </div>

      <div style={{ position: "relative", zIndex: 1 }}>
        <div className="evan-fade">
          <Eyebrow>◈ Premortem · EVAN AI</Eyebrow>
          <h1 style={{
            fontSize: "clamp(40px, 8vw, 68px)", fontWeight: 700, lineHeight: 1.02,
            letterSpacing: "-2.5px", color: "#e0dcd4", marginBottom: 20,
          }}>
            Kill your plan<br />
            <span style={{ color: ACCENT }}>before it dies.</span>
          </h1>
        </div>

        <p className="evan-fade-1" style={{
          fontSize: 16, color: "#4a4d6a", lineHeight: 1.9, marginBottom: 52, maxWidth: 500,
          fontWeight: 300,
        }}>
          Imagine it's 6 months from now and your plan has failed. This works backward
          from that failure — exposing every reason why, before you commit.
        </p>

        <div className="evan-fade-2">
          <label htmlFor="plan-input" style={{
            display: "flex", justifyContent: "space-between", alignItems: "center",
            fontSize: 12, letterSpacing: "0.08em", textTransform: "uppercase",
            color: "#2e3150", marginBottom: 12, fontWeight: 500,
          }}>
            <span>Your plan</span>
            <span style={{ color: ready ? "#06d6a0" : "#2e3150", fontFamily: "'DM Mono', monospace" }}>
              {charCount} / 30+
            </span>
          </label>

          <textarea
            id="plan-input"
            className="plan-textarea"
            value={plan}
            onChange={(e) => { setPlan(e.target.value); if (err) setErr(""); }}
            placeholder="Describe your plan in detail — the more specific, the sharper the analysis…"
            aria-describedby={err ? "plan-error" : undefined}
            aria-invalid={!!err}
            rows={6}
          />

          {err && (
            <div
              id="plan-error"
              role="alert"
              style={{
                marginTop: 12, padding: "12px 16px",
                background: "rgba(255,59,71,0.07)", border: "1px solid rgba(255,59,71,0.2)",
                borderRadius: 10, color: "#ff6b74", fontSize: 13, lineHeight: 1.6,
              }}
            >
              {err}
            </div>
          )}
        </div>

        <div className="evan-fade-3" style={{ marginTop: 28, display: "flex", alignItems: "center", gap: 16 }}>
          <button className="btn-run" onClick={onRun} disabled={false}>
            Run analysis
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <span style={{ fontSize: 12, color: "#1e2236", fontFamily: "'DM Mono', monospace" }}>
            Gary Klein's method
          </span>
        </div>
      </div>
    </div>
  );
}

// ─── Loading Screen ───────────────────────────────────────────────────────────
const STEPS = [
  { label: "Projecting failure",     at: 5  },
  { label: "Finding failure modes",  at: 15 },
  { label: "Deep-diving each mode",  at: 75 },
  { label: "Synthesizing findings",  at: 82 },
];

function LoadingScreen({ msg, pct }) {
  return (
    <div style={{
      minHeight: "100vh", display: "flex", flexDirection: "column", justifyContent: "center",
      maxWidth: 560, margin: "0 auto", padding: "60px 24px",
    }}>
      <div className="evan-fade">
        <div style={{
          display: "inline-flex", alignItems: "center", gap: 8, marginBottom: 48,
          padding: "6px 14px", borderRadius: 20,
          background: "rgba(255,59,71,0.08)", border: "1px solid rgba(255,59,71,0.15)",
        }}>
          <div style={{ width: 6, height: 6, borderRadius: "50%", background: ACCENT, animation: "breathe 1.6s ease-in-out infinite" }} />
          <span style={{ fontSize: 12, color: ACCENT, fontFamily: "'DM Mono', monospace", letterSpacing: "0.1em" }}>
            ANALYSIS RUNNING
          </span>
        </div>

        <h2 style={{ fontSize: 36, fontWeight: 700, letterSpacing: "-1.5px", lineHeight: 1.1, color: "#e0dcd4", marginBottom: 52 }}>
          Investigating<br />
          <span style={{ color: "#2e3150", fontWeight: 300 }}>your failure modes</span>
        </h2>

        {/* Progress */}
        <div style={{ marginBottom: 12 }}>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 48 }}>
          <span style={{ fontSize: 13, color: "#4a4d6a" }}>{msg}</span>
          <span style={{ fontSize: 12, fontFamily: "'DM Mono', monospace", color: "#2e3150" }}>{pct}%</span>
        </div>

        {/* Step indicators */}
        <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
          {STEPS.map((s, i) => {
            const done = pct >= s.at;
            const active = pct >= s.at && (i === STEPS.length - 1 || pct < STEPS[i + 1]?.at);
            return (
              <div key={s.label} style={{
                display: "flex", alignItems: "center", gap: 14,
                padding: "14px 0",
                borderBottom: i < STEPS.length - 1 ? "1px solid #0f1120" : "none",
              }}>
                <div style={{
                  width: 28, height: 28, borderRadius: "50%", flexShrink: 0,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  background: done ? "rgba(255,59,71,0.1)" : "#0c0e1a",
                  border: `1px solid ${done ? "rgba(255,59,71,0.25)" : "#1a1d30"}`,
                  transition: "all 0.35s ease",
                }}>
                  {done ? (
                    <svg width="12" height="10" viewBox="0 0 12 10" fill="none" aria-hidden="true">
                      <path d="M1 5l3.5 3.5L11 1" stroke={ACCENT} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  ) : (
                    <span style={{ fontSize: 10, color: "#2e3150", fontFamily: "'DM Mono', monospace" }}>{i + 1}</span>
                  )}
                </div>
                <span style={{
                  fontSize: 14, color: done ? "#9497b0" : "#2e3150",
                  transition: "color 0.35s",
                  textDecoration: done && !active ? "line-through" : "none",
                  textDecorationColor: "#2e3150",
                }}>
                  {s.label}
                </span>
                {active && (
                  <div style={{ marginLeft: "auto", display: "flex", gap: 4 }}>
                    {[0, 1, 2].map(d => (
                      <div key={d} style={{
                        width: 4, height: 4, borderRadius: "50%", background: ACCENT,
                        animation: `breathe 1.2s ${d * 0.2}s ease-in-out infinite`,
                      }} />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ─── Failure Card ─────────────────────────────────────────────────────────────
function FailureCard({ failure, index }) {
  const [open, setOpen] = useState(false);
  const color = CARD_COLORS[index % CARD_COLORS.length];

  return (
    <div
      className="failure-card evan-fade"
      style={{ animationDelay: `${index * 0.06}s`, borderLeft: `2px solid ${color}20` }}
    >
      <button
        className="card-trigger"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        aria-controls={`failure-body-${failure.id ?? index}`}
      >
        <div style={{ flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
            <span style={{
              fontSize: 10, fontFamily: "'DM Mono', monospace", letterSpacing: "0.12em",
              textTransform: "uppercase", color,
              background: `${color}14`, padding: "3px 8px", borderRadius: 4,
            }}>
              #{index + 1}
            </span>
          </div>
          <p style={{ fontSize: 15, fontWeight: 600, color: "#d8d4cd", marginBottom: 8, lineHeight: 1.4 }}>
            {failure.title}
          </p>
          <p style={{ fontSize: 13, color: "#3e4160", lineHeight: 1.75 }}>{failure.description}</p>
        </div>
        <div style={{
          width: 28, height: 28, borderRadius: "50%", flexShrink: 0,
          display: "flex", alignItems: "center", justifyContent: "center",
          background: "#111325", border: "1px solid #1a1d30",
          transition: "transform 0.2s, background 0.2s",
          transform: open ? "rotate(45deg)" : "rotate(0deg)",
        }}>
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <path d="M6 1v10M1 6h10" stroke="#4a4d6a" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </div>
      </button>

      {open && (
        <div
          id={`failure-body-${failure.id ?? index}`}
          className="reveal"
          style={{
            padding: "0 26px 26px",
            borderTop: "1px solid #111325",
          }}
        >
          {failure.story && (
            <div style={{ marginTop: 22, marginBottom: 22 }}>
              <p style={{ fontSize: 11, fontFamily: "'DM Mono', monospace", letterSpacing: "0.1em", textTransform: "uppercase", color: "#2e3150", marginBottom: 12 }}>
                How it unfolded
              </p>
              <p style={{ fontSize: 14, color: "#6e718a", lineHeight: 1.9, whiteSpace: "pre-line" }}>{failure.story}</p>
            </div>
          )}

          {failure.assumption && (
            <div style={{
              padding: "16px 20px", borderRadius: 12, marginBottom: 16,
              background: `${color}08`, border: `1px solid ${color}20`,
              borderLeft: `2px solid ${color}`,
            }}>
              <p style={{ fontSize: 11, fontFamily: "'DM Mono', monospace", letterSpacing: "0.1em", textTransform: "uppercase", color, marginBottom: 8 }}>
                Root assumption
              </p>
              <p style={{ fontSize: 14, color: "#9497b0", lineHeight: 1.75 }}>{failure.assumption}</p>
            </div>
          )}

          {failure.warnings?.length > 0 && (
            <div>
              <p style={{ fontSize: 11, fontFamily: "'DM Mono', monospace", letterSpacing: "0.1em", textTransform: "uppercase", color: "#2e3150", marginBottom: 12 }}>
                Early warning signs
              </p>
              {failure.warnings.map((w, i) => (
                <div key={`${failure.id ?? index}-w${i}`} style={{
                  display: "flex", gap: 12, marginBottom: 10, fontSize: 14, color: "#4a4d6a", lineHeight: 1.7,
                }}>
                  <span style={{ color: ACCENT2, flexShrink: 0, fontFamily: "'DM Mono', monospace", fontSize: 13, marginTop: 1 }}>→</span>
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Interactive Checklist ────────────────────────────────────────────────────
function Checklist({ items }) {
  const [checked, setChecked] = useState(() => new Set());

  const toggle = useCallback((i) => {
    setChecked(prev => {
      const next = new Set(prev);
      next.has(i) ? next.delete(i) : next.add(i);
      return next;
    });
  }, []);

  const done = checked.size;
  const all = items.length;
  const pct = all > 0 ? Math.round((done / all) * 100) : 0;

  return (
    <div style={{
      background: "#0c0e1a", border: "1px solid #1a1d30",
      borderRadius: 18, padding: "24px 26px",
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <span style={{ fontSize: 12, fontFamily: "'DM Mono', monospace", letterSpacing: "0.1em", textTransform: "uppercase", color: "#4cc9f0" }}>
          Pre-launch checklist
        </span>
        <span style={{
          fontSize: 12, fontFamily: "'DM Mono', monospace",
          color: done === all ? "#06d6a0" : "#2e3150",
          transition: "color 0.3s",
        }}>
          {done}/{all}
        </span>
      </div>

      <div className="progress-track" style={{ marginBottom: 22 }}>
        <div className="progress-fill" style={{ width: `${pct}%`, background: done === all ? "#06d6a0" : "linear-gradient(90deg, #4cc9f0, #06d6a0)" }} />
      </div>

      {items.map((item, i) => {
        const isDone = checked.has(i);
        return (
          <button
            key={`check-${i}`}
            className={`check-btn${isDone ? " done" : ""}`}
            onClick={() => toggle(i)}
            aria-pressed={isDone}
          >
            <div className={`check-box${isDone ? " checked" : ""}`} aria-hidden="true">
              {isDone && (
                <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
                  <path d="M1 4l3 3 5-6" stroke="#080a10" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
            </div>
            <span style={{ fontSize: 13, lineHeight: 1.75, color: isDone ? "#2e3150" : "#6e718a" }}>{item}</span>
          </button>
        );
      })}
    </div>
  );
}

// ─── Insight Block ─────────────────────────────────────────────────────────────
function InsightBlock({ label, labelColor, title, body, bg, border }) {
  return (
    <div style={{
      padding: "22px 24px", borderRadius: 16,
      background: bg, border: `1px solid ${border}`,
    }}>
      <p style={{
        fontSize: 11, fontFamily: "'DM Mono', monospace", letterSpacing: "0.1em",
        textTransform: "uppercase", color: labelColor, marginBottom: 10,
      }}>
        {label}
      </p>
      {title && <p style={{ fontWeight: 600, fontSize: 15, marginBottom: 8, color: "#d8d4cd", lineHeight: 1.4 }}>{title}</p>}
      <p style={{ fontSize: 13, color: "#4a4d6a", lineHeight: 1.8 }}>{body}</p>
    </div>
  );
}

// ─── Results Screen ───────────────────────────────────────────────────────────
function ResultsScreen({ failures, synthesis, plan, onReset }) {
  const mostLikely = useMemo(() =>
    synthesis && failures.length
      ? failures.find(f => f.id === synthesis.mostLikelyId) ?? failures[0]
      : null,
    [synthesis, failures]
  );
  const mostDangerous = useMemo(() =>
    synthesis && failures.length
      ? failures.find(f => f.id === synthesis.mostDangerousId) ?? failures[Math.min(1, failures.length - 1)]
      : null,
    [synthesis, failures]
  );

  const planPreview = plan.length > 220 ? plan.slice(0, 220) + "…" : plan;

  return (
    <div className="evan-fade" style={{ maxWidth: 820, margin: "0 auto", padding: "48px 24px 120px" }}>

      {/* ── Header ── */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 44 }}>
        <div>
          <Eyebrow>◈ Premortem report</Eyebrow>
          <h1 style={{ fontSize: 30, fontWeight: 700, letterSpacing: "-1px", color: "#e0dcd4", lineHeight: 1.2 }}>
            {failures.length} failure mode{failures.length !== 1 ? "s" : ""} identified
          </h1>
        </div>
        <button className="btn-back" onClick={onReset}>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
            <path d="M8 2L3 7l5 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          New plan
        </button>
      </div>

      {/* ── Plan recap ── */}
      <div style={{
        padding: "16px 20px", background: "#0c0e1a", borderRadius: 12,
        border: "1px solid #1a1d30", marginBottom: 48,
        fontSize: 13, color: "#2e3150", lineHeight: 1.7,
      }}>
        <span style={{ fontSize: 11, fontFamily: "'DM Mono', monospace", textTransform: "uppercase", letterSpacing: "0.08em", color: "#1e2236" }}>
          Plan analyzed{" "}
        </span>
        <span style={{ color: "#3e4160" }}>{planPreview}</span>
      </div>

      {/* ── Synthesis ── */}
      {synthesis && (
        <>
          <Divider label="Synthesis" />

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(280px,1fr))", gap: 12, marginBottom: 12 }}>
            <InsightBlock
              label="⚑ Most likely failure"
              labelColor={ACCENT}
              title={mostLikely?.title ?? `Failure #${synthesis.mostLikelyId}`}
              body={synthesis.mostLikelyReason}
              bg="rgba(255,59,71,0.04)"
              border="rgba(255,59,71,0.15)"
            />
            <InsightBlock
              label="☠ Most dangerous failure"
              labelColor={ACCENT2}
              title={mostDangerous?.title ?? `Failure #${synthesis.mostDangerousId}`}
              body={synthesis.mostDangerousReason}
              bg="rgba(255,140,66,0.04)"
              border="rgba(255,140,66,0.15)"
            />
          </div>

          {/* Hidden assumption */}
          <div style={{
            padding: "22px 24px", background: "#0c0e1a",
            border: "1px solid rgba(199,125,255,0.18)",
            borderLeft: "2px solid #c77dff",
            borderRadius: 16, marginBottom: 12,
          }}>
            <p style={{ fontSize: 11, fontFamily: "'DM Mono', monospace", letterSpacing: "0.1em", textTransform: "uppercase", color: "#c77dff", marginBottom: 10 }}>
              ◈ Hidden assumption
            </p>
            <p style={{ fontSize: 15, lineHeight: 1.85, color: "#9497b0" }}>{synthesis.hiddenAssumption}</p>
          </div>

          {/* Revised plan + checklist */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))", gap: 12, marginBottom: 4 }}>
            {synthesis.revisedPlan?.length > 0 && (
              <div style={{
                padding: "22px 24px",
                background: "rgba(6,214,160,0.04)",
                border: "1px solid rgba(6,214,160,0.15)",
                borderRadius: 16,
              }}>
                <p style={{ fontSize: 11, fontFamily: "'DM Mono', monospace", letterSpacing: "0.1em", textTransform: "uppercase", color: "#06d6a0", marginBottom: 16 }}>
                  ✦ Revised plan
                </p>
                {synthesis.revisedPlan.map((item, i) => (
                  <div key={`rp-${i}`} style={{ display: "flex", gap: 12, marginBottom: 14, fontSize: 13, lineHeight: 1.75 }}>
                    <span style={{ color: "#06d6a0", fontFamily: "'DM Mono', monospace", fontWeight: 500, flexShrink: 0, marginTop: 1 }}>
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span style={{ color: "#6e718a" }}>{item}</span>
                  </div>
                ))}
              </div>
            )}
            {synthesis.checklist?.length > 0 && <Checklist items={synthesis.checklist} />}
          </div>
        </>
      )}

      {/* ── Failure deep-dives ── */}
      <Divider label="Failure mode deep-dives" />
      <p style={{ fontSize: 13, color: "#2e3150", marginBottom: 24, lineHeight: 1.6 }}>
        Tap any card to expand the full investigation.
      </p>
      {failures.map((f, i) => (
        <FailureCard key={f.id ?? `f-${i}`} failure={f} index={i} />
      ))}
    </div>
  );
}

// ─── Root ─────────────────────────────────────────────────────────────────────
export default function PreMortem() {
  const [screen,    setScreen]    = useState("input");
  const [plan,      setPlan]      = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [statusPct, setStatusPct] = useState(0);
  const [failures,  setFailures]  = useState([]);
  const [synthesis, setSynthesis] = useState(null);
  const [err,       setErr]       = useState("");

  const abortRef = useRef(null);
  useEffect(() => () => abortRef.current?.abort(), []);

  const runPremortem = useCallback(async () => {
    if (!plan.trim() || plan.trim().length < 30) {
      setErr("Please describe your plan in at least a sentence or two — more detail means sharper analysis.");
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const { signal } = controller;

    setScreen("loading");
    setStatusMsg("Projecting failure 6 months out…");
    setStatusPct(5);
    setErr("");
    setFailures([]);
    setSynthesis(null);

    try {
      // Step 1: Failure modes
      const failureText = await callClaude(
        `You are a premortem analyst. The following plan has ALREADY FAILED 6 months from now. Identify every genuine reason it failed. Be specific to this exact plan, not generic.

PLAN: ${plan}

Respond ONLY with a valid JSON array. No markdown, no code fences, no preamble:
[{"id":1,"title":"Failure title 5-8 words","description":"2-3 specific sentences on how this caused the failure."},...]

List 4-7 genuine failure modes.`,
        signal
      );

      const parsedFailures = parseJSON(failureText);
      if (!Array.isArray(parsedFailures) || !parsedFailures.length) {
        throw new Error("Could not parse failure modes.");
      }
      setStatusPct(15);

      // Step 2: Parallel deep-dives — FIX: use idx instead of shared mutable counter
      setStatusMsg(`Investigating ${parsedFailures.length} failure modes in parallel…`);

      const enriched = await Promise.all(
        parsedFailures.map(async (f, idx) => {
          const diveText = await callClaude(
            `PREMORTEM DEEP DIVE

PLAN: ${plan}

FAILURE MODE: ${f.title} — ${f.description}

Write a specific failure case study for this one failure. Respond ONLY with valid JSON, no markdown fences, no preamble:
{"story":"2-3 paragraphs narrating exactly how this failure unfolded. Use specific details from the plan. Make it feel like a real postmortem.","assumption":"The single underlying assumption the team took for granted that made this failure possible. One sentence.","warnings":["Specific observable early warning signal #1","Specific observable early warning signal #2"]}`,
            signal
          );

          // FIX: idx+1 avoids shared mutable variable in concurrent closures
          setStatusPct(15 + Math.round(60 * (idx + 1) / parsedFailures.length));
          setStatusMsg(`Investigated ${idx + 1}/${parsedFailures.length} failure mode${idx + 1 !== 1 ? "s" : ""}…`);

          const dive = parseJSON(diveText) || {};
          return {
            ...f,
            story:      dive.story      || f.description,
            assumption: dive.assumption || "",
            warnings:   Array.isArray(dive.warnings) ? dive.warnings : [],
          };
        })
      );

      setFailures(enriched);
      setStatusMsg("Synthesizing all findings…");
      setStatusPct(82);

      // Step 3: Synthesis
      const synthText = await callClaude(
        `PREMORTEM SYNTHESIS

PLAN: ${plan}

FAILURE MODES FOUND:
${enriched.map(f => `[id:${f.id}] ${f.title}: ${f.description}`).join("\n")}

Synthesize these findings. Respond ONLY with valid JSON, no markdown fences, no preamble:
{"mostLikelyId":1,"mostLikelyReason":"Why this failure is most probable given the plan details.","mostDangerousId":2,"mostDangerousReason":"Why this failure causes the most damage even if less likely.","hiddenAssumption":"The single most dangerous unquestioned assumption in the plan. 1-2 sentences.","revisedPlan":["Specific concrete action #1 to address the top failure","Specific concrete action #2","Specific concrete action #3"],"checklist":["Specific verifiable thing to check before executing #1","Specific thing to verify #2","Specific thing to verify #3"]}`,
        signal
      );

      const synth = parseJSON(synthText);
      setSynthesis(synth);
      setStatusPct(100);
      setScreen("results");

    } catch (e) {
      if (e.name === "AbortError") return;
      console.error(e);
      setErr("Analysis failed — please try again.");
      setScreen("input");
    }
  }, [plan]);

  // FIX: reset clears all derived state including err and progress
  const reset = useCallback(() => {
    abortRef.current?.abort();
    setScreen("input");
    setFailures([]);
    setSynthesis(null);
    setErr("");
    setStatusMsg("");
    setStatusPct(0);
  }, []);

  return (
    <>
      <style>{STYLES}</style>
      <div style={{ minHeight: "100vh", background: "#080a10", color: "#e0dcd4", fontFamily: "'DM Sans', sans-serif" }}>
        {screen === "input"   && <InputScreen   plan={plan} setPlan={setPlan} onRun={runPremortem} err={err} setErr={setErr} />}
        {screen === "loading" && <LoadingScreen  msg={statusMsg} pct={statusPct} />}
        {screen === "results" && <ResultsScreen  failures={failures} synthesis={synthesis} plan={plan} onReset={reset} />}
      </div>
    </>
  );
}
