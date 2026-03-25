/**
 * @file        App.tsx
 * @brief       Main QKD Live dashboard — controls, reconciliation table,
 *              Bloch sphere, results panel, and encrypted messaging.
 *
 * @author      Zeljko Susnjar
 * @version     1.0.0
 * @date        2026-03-01
 *
 * @copyright   Copyright (c) 2026 Zeljko Susnjar. All rights reserved.
 * @license     MIT License
 */

import { useState, useEffect, useCallback } from "react";
import "./App.css";
import type { SimResult, QubitTrace } from "./types";
import BlochSphere from "./BlochSphere";

const API = "";

function basisClass(b: string) {
  return b === "Z" ? "basis-z" : "basis-x";
}

function stateLabel(bit: number, basis: string) {
  if (basis === "Z") return bit === 0 ? "|0\u27E9" : "|1\u27E9";
  return bit === 0 ? "|+\u27E9" : "|-\u27E9";
}

/* ---- QBER Gauge SVG ---- */
function QBERGauge({ qber }: { qber: number }) {
  const r = 56;
  const circ = 2 * Math.PI * r;
  const pct = Math.min(qber, 1);
  const offset = circ * (1 - pct);
  const color = qber > 0.11 ? "var(--red)" : qber > 0.05 ? "var(--yellow)" : "var(--green)";

  return (
    <div className="qber-gauge">
      <svg className="gauge-ring" viewBox="0 0 140 140">
        <circle className="gauge-bg" cx="70" cy="70" r={r} />
        <circle
          className="gauge-fill"
          cx="70"
          cy="70"
          r={r}
          stroke={color}
          strokeDasharray={circ}
          strokeDashoffset={offset}
        />
        <text className="gauge-text" x="70" y="66" textAnchor="middle" dominantBaseline="middle">
          {(qber * 100).toFixed(1)}%
        </text>
        <text className="gauge-label" x="70" y="90" textAnchor="middle">
          QBER
        </text>
      </svg>
      <div className="threshold-label">Threshold: 11%</div>
    </div>
  );
}

/* ---- Qubit Channel Row ---- */
function QubitRow({ t, delay }: { t: QubitTrace; delay: number }) {
  const rowClass = t.basis_match ? "match" : "mismatch";
  return (
    <div className="qubit-row" style={{ animationDelay: `${delay}ms` }}>
      <span className="idx">{t.index}</span>

      {/* Alice */}
      <span className={`basis-cell ${basisClass(t.alice_basis)}`}>{t.alice_basis}</span>
      <span className={`bit-cell ${rowClass}`}>{stateLabel(t.alice_bit, t.alice_basis)}</span>

      <span className="arrow">{"\u2192"}</span>

      {/* Eve (if present) */}
      {t.eve_basis !== null && (
        <>
          <span className="eve-section">
            <span className={`basis-cell ${basisClass(t.eve_basis)}`}>{t.eve_basis}</span>
            <span className={`bit-cell ${t.eve_basis !== t.alice_basis ? "eve-wrong" : ""}`}>
              {stateLabel(t.eve_bit!, t.eve_basis)}
            </span>
          </span>
          <span className="arrow">{"\u2192"}</span>
        </>
      )}

      {/* Bob */}
      <span className={`basis-cell ${basisClass(t.bob_basis)}`}>{t.bob_basis}</span>
      <span className={`bit-cell ${rowClass}`}>{stateLabel(t.bob_bit, t.bob_basis)}</span>

      {/* Match indicator */}
      <span style={{ marginLeft: 8, fontSize: 11, opacity: 0.5 }}>
        {t.basis_match ? (t.alice_bit === t.bob_bit ? "\u2713" : "\u2717 err") : "\u00B7"}
      </span>
    </div>
  );
}

/* ---- XOR helpers (mirrors alice.py / bob.py encrypt/decrypt) ---- */
function textToBits(text: string): string {
  return text
    .split("")
    .map((c) => c.charCodeAt(0).toString(2).padStart(8, "0"))
    .join("");
}

function bitsToText(bits: string): string {
  let out = "";
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    out += String.fromCharCode(parseInt(bits.slice(i, i + 8), 2));
  }
  return out;
}

function xorBits(a: string, b: string): string {
  return a
    .split("")
    .map((ch, i) => (parseInt(ch) ^ parseInt(b[i % b.length])).toString())
    .join("");
}

interface EveBitTrace {
  index: number;
  encodingBasis: string;  // "Z" or "X"
  eveBasis: string;       // "Z" or "X"
  originalBit: string;
  measuredBit: string;
  collapsed: boolean;     // true if Eve used wrong basis
  flipped: boolean;       // true if bit changed
}

function quantumScramble(bits: string): {
  scrambled: string;
  flipped: number;
  traces: EveBitTrace[];
} {
  let flipped = 0;
  const traces: EveBitTrace[] = [];
  const scrambled = bits
    .split("")
    .map((b, i) => {
      // Each bit is "encoded" in a random basis on the quantum channel
      const encodingBasis = Math.random() < 0.5 ? "Z" : "X";
      // Eve picks her own random basis to measure
      const eveBasis = Math.random() < 0.5 ? "Z" : "X";
      const wrongBasis = eveBasis !== encodingBasis;

      let result = b;
      if (wrongBasis && Math.random() < 0.5) {
        // Wrong basis → 50% chance of collapse to wrong value
        result = b === "0" ? "1" : "0";
        flipped++;
      }

      traces.push({
        index: i,
        encodingBasis,
        eveBasis,
        originalBit: b,
        measuredBit: result,
        collapsed: wrongBasis,
        flipped: result !== b,
      });

      return result;
    })
    .join("");
  return { scrambled, flipped, traces };
}

interface MessageExchange {
  plaintext: string;
  msgBits: string;
  keyBits: string;
  keyHeader: string;
  cipher: string;
  eveScrambled: string | null;
  eveFlipped: number;
  eveTraces: EveBitTrace[];
  receivedKeyHeader: string;
  bobReceived: string;
  bobKeyBits: string;
  bobDecryptedBits: string;
  bobText: string;
  keyMatch: boolean;
}

/* ---- Main App ---- */
interface EstablishedKey {
  alice: number[];
  bob: number[];
}

function App() {
  const [nQubits, setNQubits] = useState(16);
  const [eveOn, setEveOn] = useState(false);
  const [eveRate, setEveRate] = useState(1.0);
  const [noise, setNoise] = useState(0.0);

  // Invalidate key & results when quantum channel parameters change
  // Eve toggle does NOT invalidate — she only affects messaging, not QKD
  useEffect(() => {
    setEstablishedKey(null);
    setMessages([]);
    setResult(null);
  }, [noise, nQubits]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SimResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [msgInput, setMsgInput] = useState("");
  const [messages, setMessages] = useState<MessageExchange[]>([]);
  const [establishedKey, setEstablishedKey] = useState<EstablishedKey | null>(null);

  // Bloch sphere playback state
  const [selectedQubit, setSelectedQubit] = useState(0);
  const [blochStep, setBlochStep] = useState(0); // 0=Alice prep, 1=Eve measure, 2=Bob measure
  const [playing, setPlaying] = useState(false);
  const [blochTrail, setBlochTrail] = useState<{ x: number; y: number; z: number }[]>([]);

  // Compute Bloch coordinates from a trace + step
  function basisToCoords(basis: string, bit: number) {
    if (basis === "Z") {
      return bit === 0
        ? { x: 0, y: 0, z: 1, label: "|0\u27E9" }
        : { x: 0, y: 0, z: -1, label: "|1\u27E9" };
    }
    return bit === 0
      ? { x: 1, y: 0, z: 0, label: "|+\u27E9" }
      : { x: -1, y: 0, z: 0, label: "|-\u27E9" };
  }

  const getBlochCoords = useCallback(
    (trace: QubitTrace, step: number): { x: number; y: number; z: number; label: string } => {
      if (step === 0) {
        return basisToCoords(trace.alice_basis, trace.alice_bit);
      }
      if (step === 1 && trace.eve_basis !== null && trace.eve_bit !== null) {
        // Eve measures — state collapses to Eve's result
        return basisToCoords(trace.eve_basis, trace.eve_bit);
      }
      // Bob's step: determine what state he's actually measuring
      // If no Eve, the state is still Alice's original state
      // If Eve intercepted, Eve re-encoded in her basis so that's the incoming state
      // Either way, Bob's measurement doesn't move the arrow on the sphere —
      // the state before his measurement is what matters.
      // On basis mismatch the result is random and the qubit is discarded,
      // so keep the arrow where it was (Alice's or Eve's state).
      const hasEve = trace.eve_basis !== null;
      const incomingBasis = hasEve ? trace.eve_basis! : trace.alice_basis;
      const incomingBit = hasEve ? trace.eve_bit! : trace.alice_bit;
      if (trace.bob_basis !== incomingBasis) {
        // Basis mismatch → arrow stays at the incoming state (discarded qubit)
        return basisToCoords(incomingBasis, incomingBit);
      }
      // Basis match → Bob gets a definite result, arrow stays in same place
      return basisToCoords(trace.bob_basis, trace.bob_bit);
    },
    []
  );

  // Get actor color for the current step
  function getStepColor(trace: QubitTrace, step: number): string {
    if (step === 0) return "var(--accent)";
    if (step === 1 && trace.eve_basis !== null) return "var(--red)";
    return "var(--blue)";
  }

  // Get narrative text for what's happening at each step
  function getStepNarrative(trace: QubitTrace, step: number): string {
    const hasEve = trace.eve_basis !== null;
    if (step === 0) {
      const s = stateLabel(trace.alice_bit, trace.alice_basis);
      return `Alice: ${s} in ${trace.alice_basis}-basis`;
    }
    if (step === 1 && hasEve) {
      const wrongBasis = trace.eve_basis !== trace.alice_basis;
      const s = stateLabel(trace.eve_bit!, trace.eve_basis!);
      if (wrongBasis) {
        return `Eve: ${trace.eve_basis}-basis (WRONG!) \u2192 ${s}`;
      }
      return `Eve: ${trace.eve_basis}-basis \u2192 ${s}`;
    }
    const incomingBasis = hasEve ? trace.eve_basis! : trace.alice_basis;
    const bobMatch = trace.bob_basis === incomingBasis;
    const s = stateLabel(trace.bob_bit, trace.bob_basis);
    if (!bobMatch) {
      return `Bob: ${s} in ${trace.bob_basis}-basis`;
    }
    if (hasEve && trace.alice_bit !== trace.bob_bit && trace.basis_match) {
      return `Bob: ${s} in ${trace.bob_basis}-basis`;
    }
    return `Bob: ${s} in ${trace.bob_basis}-basis`;
  }

  // Auto-play through steps
  useEffect(() => {
    if (!playing || !result) return;
    const trace = result.traces[selectedQubit];
    const maxStep = trace.eve_basis !== null ? 2 : 1;

    const timer = setTimeout(() => {
      if (blochStep < maxStep) {
        const coords = getBlochCoords(trace, blochStep);
        setBlochTrail((prev) => [...prev, { x: coords.x, y: coords.y, z: coords.z }]);
        setBlochStep((s) => s + 1);
      } else if (selectedQubit < result.traces.length - 1) {
        setSelectedQubit((q) => q + 1);
        setBlochStep(0);
        setBlochTrail([]);
      } else {
        setPlaying(false);
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [playing, blochStep, selectedQubit, result, getBlochCoords]);

  // Reset Bloch when qubit selection changes
  useEffect(() => {
    setBlochStep(0);
    setBlochTrail([]);
  }, [selectedQubit]);

  async function runSim() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API}/simulate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          n_qubits: nQubits,
          eve_intercept_rate: 0.0,  // Key exchange is always clean — Eve only affects messaging
          noise_level: noise,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: SimResult = await res.json();
      setResult(data);
      // Clean QKD → accept and save key. Compromised QKD → reject, keep previous key.
      if (!data.eavesdropper_detected && data.secure_key.length > 0) {
        setEstablishedKey({
          alice: data.secure_key,
          bob: data.sifted_key_bob,
        });
        setMessages([]);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  function sendMessage() {
    if (!establishedKey || !msgInput.trim()) return;

    const keyStr = establishedKey.alice.join("");
    const bobKeyStr = establishedKey.bob.join("");
    const eveActive = eveOn;

    const plaintext = msgInput.trim();
    const msgBits = textToBits(plaintext);

    // Expand key to cover message length (same as original alice.py)
    let expandedKey = keyStr;
    while (expandedKey.length < msgBits.length) expandedKey += keyStr;
    expandedKey = expandedKey.slice(0, msgBits.length);

    let expandedBobKey = bobKeyStr;
    while (expandedBobKey.length < msgBits.length) expandedBobKey += bobKeyStr;
    expandedBobKey = expandedBobKey.slice(0, msgBits.length);

    // Alice encrypts: key_header + cipher (mirrors alice.py send_message)
    const cipher = xorBits(msgBits, expandedKey);
    const fullMessage = keyStr + cipher; // [KEY_HEADER][CIPHER]

    // Eve intercepts on quantum channel — measures each bit with random basis
    let eveScrambled: string | null = null;
    let eveFlipped = 0;
    let eveTraces: EveBitTrace[] = [];
    let bobReceived = fullMessage;

    if (eveActive) {
      const s = quantumScramble(fullMessage);
      eveScrambled = s.scrambled;
      eveFlipped = s.flipped;
      eveTraces = s.traces;
      bobReceived = s.scrambled;
    }

    // Bob receives and checks key header
    const receivedKeyHeader = bobReceived.slice(0, keyStr.length);
    const receivedCipher = bobReceived.slice(keyStr.length);
    const keyMatch = receivedKeyHeader === bobKeyStr;

    // Bob decrypts
    const bobDecryptedBits = xorBits(receivedCipher, expandedBobKey);
    const bobText = bitsToText(bobDecryptedBits);

    setMessages((prev) => [
      ...prev,
      {
        plaintext,
        msgBits,
        keyBits: expandedKey,
        keyHeader: keyStr,
        cipher,
        eveScrambled,
        eveFlipped,
        eveTraces,
        receivedKeyHeader,
        bobReceived: receivedCipher,
        bobKeyBits: expandedBobKey,
        bobDecryptedBits,
        bobText,
        keyMatch,
      },
    ]);
    setMsgInput("");
  }

  return (
    <>
      {/* Header */}
      <div className="header">
        <h1>
          <span>QKD</span>
        </h1>
        <span className="subtitle">BB84 Simulator</span>
      </div>

      {/* Controls */}
      <div className="controls">
        <div className="control-group">
          <label htmlFor="qubits">Qubits</label>
          <input
            id="qubits"
            type="range"
            min={8}
            max={64}
            step={4}
            value={nQubits}
            onChange={(e) => setNQubits(+e.target.value)}
          />
          <span className="value">{nQubits}</span>
        </div>

        <div className="toggle-group">
          <label>Eve</label>
          <button
            className={`toggle ${eveOn ? "active" : ""}`}
            onClick={() => setEveOn(!eveOn)}
            aria-label="Toggle Eve eavesdropper"
            aria-pressed={eveOn}
          />
        </div>

        {eveOn && (
          <div className="control-group">
            <label htmlFor="eve-rate">Intercept</label>
            <input
              id="eve-rate"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={eveRate}
              onChange={(e) => setEveRate(+e.target.value)}
            />
            <span className="value">{(eveRate * 100).toFixed(0)}%</span>
          </div>
        )}

        <div className="control-group">
          <label htmlFor="noise">Noise</label>
          <input
            id="noise"
            type="range"
            min={0}
            max={0.5}
            step={0.01}
            value={noise}
            onChange={(e) => setNoise(+e.target.value)}
          />
          <span className="value">{(noise * 100).toFixed(0)}%</span>
        </div>

        <button className="run-btn" onClick={runSim} disabled={loading}>
          {loading ? "Running..." : "Run BB84"}
        </button>
      </div>

      {/* Bloch Sphere Visualization */}
      {result && (() => {
        const trace = result.traces[selectedQubit];
        const hasEve = trace.eve_basis !== null;
        const stepNames = ["Alice Prep", ...(hasEve ? ["Eve Measure"] : []), "Bob Measure"];
        const stepColors = ["var(--accent)", ...(hasEve ? ["var(--red)"] : []), "var(--blue)"];
        const eveWrongBasis = hasEve && trace.eve_basis !== trace.alice_basis;
        const eveError = trace.basis_match && trace.alice_bit !== trace.bob_bit && hasEve;

        return (
          <div className={`bloch-section ${hasEve ? "bloch-eve-active" : ""}`}>
            <div className="bloch-container">
              <BlochSphere
                {...getBlochCoords(trace, blochStep)}
                size={280}
                animate
                duration={600}
                color={getStepColor(trace, blochStep)}
                trailPoints={blochTrail}
              />
              {/* Narrative under the sphere */}
              <div className="bloch-narrative" style={{ color: stepColors[blochStep] }}>
                {getStepNarrative(trace, blochStep)}
              </div>
            </div>
            <div className="bloch-controls">
              {/* Qubit nav */}
              <div className="bloch-qubit-nav">
                <label>Qubit</label>
                <button
                  className="bloch-nav-btn"
                  onClick={() => setSelectedQubit((q) => Math.max(0, q - 1))}
                  disabled={selectedQubit === 0}
                >
                  {"\u25C0"}
                </button>
                <span className="bloch-qubit-idx">{selectedQubit}</span>
                <button
                  className="bloch-nav-btn"
                  onClick={() =>
                    setSelectedQubit((q) => Math.min(result.traces.length - 1, q + 1))
                  }
                  disabled={selectedQubit === result.traces.length - 1}
                >
                  {"\u25B6"}
                </button>
                <button
                  className={`bloch-play-btn ${playing ? "active" : ""}`}
                  onClick={() => {
                    if (playing) {
                      setPlaying(false);
                    } else {
                      setBlochStep(0);
                      setBlochTrail([]);
                      setPlaying(true);
                    }
                  }}
                >
                  {playing ? "Stop" : "Play"}
                </button>
              </div>

              {/* Step buttons */}
              <div className="bloch-step-nav">
                {stepNames.map((stepLabel, i) => (
                  <button
                    key={i}
                    className={`bloch-step-btn ${blochStep === i ? "active" : ""}`}
                    style={
                      blochStep === i
                        ? { background: stepColors[i], borderColor: stepColors[i] }
                        : undefined
                    }
                    onClick={() => {
                      if (i > 0) {
                        const coords = getBlochCoords(trace, i - 1);
                        setBlochTrail((prev) => [...prev, { x: coords.x, y: coords.y, z: coords.z }]);
                      } else {
                        setBlochTrail([]);
                      }
                      setBlochStep(i);
                    }}
                  >
                    {stepLabel}
                  </button>
                ))}
              </div>

              {/* Actor summary cards */}
              <div className="bloch-actors">
                <div className={`bloch-actor-card alice ${blochStep === 0 ? "active" : ""}`}>
                  <span className="bloch-actor-name">Alice</span>
                  <span className={basisClass(trace.alice_basis)}>
                    {trace.alice_basis}-basis
                  </span>
                  <span className="bloch-actor-state">{stateLabel(trace.alice_bit, trace.alice_basis)}</span>
                </div>
                {hasEve && (
                  <div className={`bloch-actor-card eve ${blochStep === 1 ? "active" : ""} ${eveWrongBasis ? "wrong-basis" : ""}`}>
                    <span className="bloch-actor-name">Eve</span>
                    <span className={basisClass(trace.eve_basis!)}>
                      {trace.eve_basis}-basis
                      {eveWrongBasis && <span className="wrong-badge">WRONG</span>}
                    </span>
                    <span className="bloch-actor-state">{stateLabel(trace.eve_bit!, trace.eve_basis!)}</span>
                  </div>
                )}
                <div className={`bloch-actor-card bob ${blochStep === (hasEve ? 2 : 1) ? "active" : ""}`}>
                  <span className="bloch-actor-name">Bob</span>
                  <span className={basisClass(trace.bob_basis)}>
                    {trace.bob_basis}-basis
                  </span>
                  <span className="bloch-actor-state">{stateLabel(trace.bob_bit, trace.bob_basis)}</span>
                </div>
              </div>

              {/* Eve disturbance indicator */}
              {hasEve && (
                <div className={`bloch-eve-indicator ${eveWrongBasis ? "disturbed" : "clean"}`}>
                  {eveWrongBasis ? (
                    <>
                      <span className="indicator-icon">{"\u26A0"}</span>
                      Eve used wrong basis — state disturbed!
                      {eveError && <span className="error-tag"> Bob got wrong bit!</span>}
                    </>
                  ) : (
                    <>
                      <span className="indicator-icon">{"\u00B7"}</span>
                      Eve guessed correct basis — no disturbance
                    </>
                  )}
                </div>
              )}

              {/* Match result */}
              <div className="bloch-match-result">
                {trace.basis_match ? (
                  trace.alice_bit === trace.bob_bit ? (
                    <span style={{ color: "var(--green)" }}>{"\u2713"} Bases match, bits agree — kept in sifted key</span>
                  ) : (
                    <span style={{ color: "var(--red)" }}>{"\u2717"} Bases match, bits DISAGREE — error detected</span>
                  )
                ) : (
                  <span style={{ opacity: 0.5 }}>{"\u00B7"} Bases differ — discarded</span>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Three panels */}
      <div className="panels">
        {/* LEFT: Basis Reconciliation */}
        <div className="panel">
          <div className="panel-title">Basis Reconciliation</div>
          {result ? (
            <>
              <div className="basis-legend">
                <span><b>Z:</b> |0⟩ = 0 &nbsp; |1⟩ = 1</span>
                <span><b>X:</b> |+⟩ = 0 &nbsp; |-⟩ = 1</span>
              </div>
              <table className="recon-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Alice Basis</th>
                    <th>Alice Bit</th>
                    {result.eve_present && <th>Eve Basis</th>}
                    {result.eve_present && <th>Eve Bit</th>}
                    {result.eve_present && <th>Disturbed</th>}
                    <th>Bob Basis</th>
                    <th>Bob Bit</th>
                    <th>Match</th>
                    <th>Agree</th>
                  </tr>
                </thead>
                <tbody>
                  {result.traces.map((t) => {
                    const isError = t.basis_match && t.alice_bit !== t.bob_bit;
                    return (
                      <tr
                        key={t.index}
                        className={`${isError ? "error" : t.in_sifted_key ? "sifted" : ""} ${selectedQubit === t.index ? "selected" : ""}`}
                        onClick={() => setSelectedQubit(t.index)}
                        style={{ cursor: "pointer" }}
                      >
                        <td>{t.index}</td>
                        <td className={basisClass(t.alice_basis)}>{t.alice_basis}</td>
                        <td>{t.alice_bit}</td>
                        {result.eve_present && (
                          <td className={t.eve_basis ? basisClass(t.eve_basis) : ""}>
                            {t.eve_basis ?? "-"}
                          </td>
                        )}
                        {result.eve_present && (
                          <td>{t.eve_bit !== null ? t.eve_bit : "-"}</td>
                        )}
                        {result.eve_present && (
                          <td>
                            {t.eve_basis !== null ? (
                              t.eve_basis !== t.alice_basis ? (
                                <span className="cross-mark">{"\u2717"}</span>
                              ) : (
                                <span style={{ opacity: 0.3 }}>{"\u00B7"}</span>
                              )
                            ) : "-"}
                          </td>
                        )}
                        <td className={basisClass(t.bob_basis)}>{t.bob_basis}</td>
                        <td>{t.bob_bit}</td>
                        <td>
                          {t.basis_match ? (
                            <span className="check-mark">{"\u2713"}</span>
                          ) : (
                            <span className="cross-mark">{"\u00B7"}</span>
                          )}
                        </td>
                        <td>
                          {t.basis_match ? (
                            t.alice_bit === t.bob_bit ? (
                              <span className="check-mark">{"\u2713"}</span>
                            ) : (
                              <span className="cross-mark">{"\u2717"}</span>
                            )
                          ) : (
                            "-"
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </>
          ) : (
            <div className="empty-state">
              <div className="icon">&#x1F4CA;</div>
              <div>Run a simulation to see basis reconciliation</div>
            </div>
          )}
        </div>

        {/* RIGHT: Results */}
        <div className="panel">
          <div className="panel-title">Results</div>
          {result ? (
            <div className="results-panel">
              <QBERGauge qber={result.qber} />

              <div
                className={`verdict-banner ${
                  result.eavesdropper_detected || (messages.length > 0 && !messages[messages.length - 1].keyMatch)
                    ? "detected"
                    : "secure"
                }`}
              >
                {result.eavesdropper_detected
                  ? "EAVESDROPPER DETECTED"
                  : messages.length > 0 && !messages[messages.length - 1].keyMatch
                    ? "CHANNEL COMPROMISED"
                    : "CHANNEL SECURE"}
              </div>

              <div>
                <div className="stat-row">
                  <span className="stat-label">Qubits sent</span>
                  <span className="stat-value">{result.n_qubits}</span>
                </div>
                <div className="stat-row">
                  <span className="stat-label">Sifted key length</span>
                  <span className="stat-value">{result.sifted_key_alice.length}</span>
                </div>
                <div className="stat-row">
                  <span className="stat-label">Sample checked</span>
                  <span className="stat-value">{result.sample_size}</span>
                </div>
                <div className="stat-row">
                  <span className="stat-label">Sample errors</span>
                  <span className="stat-value">{result.sample_errors}</span>
                </div>
                <div className="stat-row">
                  <span className="stat-label">QBER</span>
                  <span className="stat-value">{(result.qber * 100).toFixed(1)}%</span>
                </div>
                <div className="stat-row">
                  <span className="stat-label">Secure key bits</span>
                  <span className="stat-value">{result.secure_key.length}</span>
                </div>
                {result.eve_present && (
                  <div className="stat-row">
                    <span className="stat-label">Eve detected</span>
                    <span className="stat-value" style={{ color: result.eavesdropper_detected ? "var(--red)" : "var(--green)" }}>
                      {result.eavesdropper_detected ? "Yes" : "No"}
                    </span>
                  </div>
                )}
              </div>

              {/* Key status */}
              {!result.eavesdropper_detected && result.secure_key.length > 0 && (
                <div>
                  <div className="key-status-banner accepted">KEY ESTABLISHED</div>
                  <div className="key-display">{result.secure_key.join("")}</div>
                </div>
              )}
              {result.eavesdropper_detected && establishedKey && (
                <div>
                  <div className="key-status-banner rejected">KEY REJECTED</div>
                  <div style={{ fontSize: 12, color: "var(--text)", opacity: 0.7, marginBottom: 6 }}>
                    Using previously established key:
                  </div>
                  <div className="key-display">{establishedKey.alice.join("")}</div>
                </div>
              )}
              {result.eavesdropper_detected && !establishedKey && (
                <div>
                  <div className="key-status-banner rejected">KEY REJECTED</div>
                  <div style={{ fontSize: 12, color: "var(--text)", opacity: 0.7 }}>
                    Run without Eve first to establish a key
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="empty-state">
              <div className="icon">&#x1F512;</div>
              <div>Results will appear here</div>
            </div>
          )}
          {error && (
            <div style={{ color: "var(--red)", marginTop: 12, fontSize: 13 }}>
              Error: {error}
            </div>
          )}
        </div>
      </div>

      {/* Messaging Section */}
      {establishedKey && (
        <div className="messaging-section">
          <div className="panel-title">Encrypted Messaging</div>
          <div className="msg-input-row">
            <label htmlFor="msg-input">Alice says:</label>
            <input
              id="msg-input"
              type="text"
              value={msgInput}
              onChange={(e) => setMsgInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && sendMessage()}
              placeholder="Type a message to encrypt and send..."
              className="msg-input"
            />
            <button className="run-btn" onClick={sendMessage} disabled={!msgInput.trim()}>
              Send
            </button>
          </div>

          {messages.map((m, i) => (
            <div key={i} className="msg-exchange">
              {/* Alice encrypts */}
              <div className="msg-step">
                <div className="msg-step-label alice-label">Alice</div>
                <div className="msg-step-body">
                  <div className="msg-row">
                    <span className="msg-field">Message:</span>
                    <span className="msg-value">'{m.plaintext}'</span>
                  </div>
                  <div className="msg-row">
                    <span className="msg-field">Bits:</span>
                    <span className="msg-bits">{m.msgBits}</span>
                  </div>
                  <div className="msg-row">
                    <span className="msg-field">Key:</span>
                    <span className="msg-bits">{m.keyBits}</span>
                  </div>
                  <div className="msg-row">
                    <span className="msg-field">Cipher:</span>
                    <span className="msg-bits cipher-bits">{m.cipher}</span>
                  </div>
                  <div className="msg-row">
                    <span className="msg-field">Sends:</span>
                    <span className="msg-bits">[<span style={{ color: "var(--green)" }}>{m.keyHeader}</span>|<span className="cipher-bits">{m.cipher}</span>]</span>
                  </div>
                </div>
              </div>

              <div className="msg-arrow-down">{"\u2193"}</div>

              {/* Eve intercepts — quantum measurement with random basis */}
              {m.eveScrambled !== null && (
                <>
                  <div className="msg-step eve-step">
                    <div className="msg-step-label eve-label">Eve Intercepts</div>
                    <div className="msg-step-body">
                      <div className="msg-row">
                        <span className="msg-field">Scrambled:</span>
                        <span className="msg-bits eve-bits">{m.eveScrambled}</span>
                      </div>
                      <div className="msg-row">
                        <span className="msg-field">Flipped:</span>
                        <span className="msg-value" style={{ color: "var(--red)" }}>
                          {m.eveFlipped} bits ({((m.eveFlipped / (m.eveScrambled?.length || 1)) * 100).toFixed(0)}%)
                        </span>
                      </div>
                      {m.eveTraces.length > 0 && (
                        <div className="eve-trace-grid">
                          <div className="eve-trace-header">
                            <span className="eve-th">#</span>
                            <span className="eve-th">Enc</span>
                            <span className="eve-th">Eve</span>
                            <span className="eve-th">In</span>
                            <span className="eve-th">Out</span>
                            <span className="eve-th">Result</span>
                          </div>
                          {m.eveTraces.map((t) => (
                            <div key={t.index} className={`eve-trace-row ${t.flipped ? "eve-flipped" : ""}`}>
                              <span className="eve-td">{t.index}</span>
                              <span className={`eve-td ${t.encodingBasis === "Z" ? "basis-z" : "basis-x"}`}>{t.encodingBasis}</span>
                              <span className={`eve-td ${t.eveBasis === "Z" ? "basis-z" : "basis-x"}`}>{t.eveBasis}</span>
                              <span className="eve-td">{t.originalBit}</span>
                              <span className="eve-td">{t.measuredBit}</span>
                              <span className="eve-td">
                                {t.collapsed
                                  ? t.flipped
                                    ? <span style={{ color: "var(--red)" }}>COLLAPSED</span>
                                    : <span style={{ opacity: 0.5 }}>wrong basis</span>
                                  : <span style={{ opacity: 0.3 }}>ok</span>}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}

              {/* Bob decrypts */}
              <div className="msg-step">
                <div className="msg-step-label bob-label">Bob</div>
                <div className="msg-step-body">
                  <div className="msg-row">
                    <span className="msg-field">Received header:</span>
                    <span className={`msg-bits ${m.keyMatch ? "" : "eve-bits"}`}>{m.receivedKeyHeader}</span>
                  </div>
                  <div className="msg-row">
                    <span className="msg-field">My key:</span>
                    <span className="msg-bits" style={{ color: "var(--green)" }}>{establishedKey?.bob.join("")}</span>
                  </div>
                  <div className="msg-row">
                    <span className="msg-field">Key check:</span>
                    {m.keyMatch ? (
                      <span className="msg-value" style={{ color: "var(--green)" }}>
                        MATCH — channel secure
                      </span>
                    ) : (
                      <span className="msg-value" style={{ color: "var(--red)" }}>
                        MISMATCH — CHANNEL COMPROMISED!
                      </span>
                    )}
                  </div>
                  <div className="msg-row">
                    <span className="msg-field">Cipher:</span>
                    <span className="msg-bits">{m.bobReceived}</span>
                  </div>
                  <div className="msg-row">
                    <span className="msg-field">Key:</span>
                    <span className="msg-bits">{m.bobKeyBits}</span>
                  </div>
                  <div className="msg-row">
                    <span className="msg-field">Decrypted:</span>
                    <span className={`msg-value ${m.keyMatch ? "msg-ok" : "msg-corrupted"}`}>
                      '{m.bobText}'
                    </span>
                  </div>
                  {!m.keyMatch && (
                    <div className="msg-compromised-banner">
                      EVE HAS INTERCEPTED AND CORRUPTED THE QUANTUM CHANNEL!
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export default App;
