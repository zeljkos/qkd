/**
 * @file        BlochSphere.tsx
 * @brief       Standalone SVG Bloch sphere component with 3D projection,
 *              wireframe, axis labels, angle arcs, and animation.
 *
 * @author      Zeljko Susnjar
 * @version     1.0.0
 * @date        2026-03-01
 *
 * @copyright   Copyright (c) 2026 Zeljko Susnjar. All rights reserved.
 * @license     MIT License
 */

import { useEffect, useRef } from "react";

export interface BlochSphereProps {
  x: number;
  y: number;
  z: number;
  label?: string;
  size?: number;
  animate?: boolean;
  duration?: number;
  showAxes?: boolean;
  showGrid?: boolean;
  color?: string;
  trailPoints?: { x: number; y: number; z: number }[];
}

/*
 * 3D→2D projection matching the textbook Bloch sphere look.
 * Viewpoint: slightly above, rotated ~30° around X, ~45° around Y.
 */
const AZ = Math.PI / 5;   // azimuth rotation
const EL = Math.PI / 6;   // elevation
const cosAz = Math.cos(AZ);
const sinAz = Math.sin(AZ);
const cosEl = Math.cos(EL);
const sinEl = Math.sin(EL);

function project(x: number, y: number, z: number, r: number) {
  // Rotate around Y by azimuth, then tilt by elevation
  const x1 = x * cosAz + y * sinAz;
  const y1 = -x * sinAz + y * cosAz;
  const z1 = z;
  const px = x1 * r;
  const py = (-z1 * cosEl + y1 * sinEl) * r;
  return { px, py };
}

function zDepth(x: number, y: number, z: number) {
  const y1 = -x * sinAz + y * cosAz;
  return y1 * cosEl + z * sinEl;
}

/* Generate a circle path in 3D projected to 2D */
function circlePath(
  normal: [number, number, number],
  r: number,
  cx: number,
  cy: number,
  segments: number = 72,
  scale: number = 1,
  offset: [number, number, number] = [0, 0, 0]
) {
  const [nx, ny, nz] = normal;
  // Find two perpendicular vectors
  let ux: number, uy: number, uz: number;
  if (Math.abs(nx) < 0.9) {
    ux = 0; uy = -nz; uz = ny;
  } else {
    ux = nz; uy = 0; uz = -nx;
  }
  const uLen = Math.sqrt(ux * ux + uy * uy + uz * uz);
  ux /= uLen; uy /= uLen; uz /= uLen;
  const vx = ny * uz - nz * uy;
  const vy = nz * ux - nx * uz;
  const vz = nx * uy - ny * ux;

  const points: string[] = [];
  for (let i = 0; i <= segments; i++) {
    const angle = (2 * Math.PI * i) / segments;
    const px3d = Math.cos(angle) * ux * scale + Math.sin(angle) * vx * scale + offset[0];
    const py3d = Math.cos(angle) * uy * scale + Math.sin(angle) * vy * scale + offset[1];
    const pz3d = Math.cos(angle) * uz * scale + Math.sin(angle) * vz * scale + offset[2];
    const { px, py } = project(px3d, py3d, pz3d, r);
    points.push(`${cx + px},${cy + py}`);
  }
  return `M${points.join("L")}`;
}

/* Generate an arc path for angle visualization */
function arcPath(
  from: [number, number, number],
  to: [number, number, number],
  r: number,
  cx: number,
  cy: number,
  arcRadius: number = 0.25,
  segments: number = 24
) {
  // Spherical interpolation (SLERP) between two unit vectors
  const dot = from[0] * to[0] + from[1] * to[1] + from[2] * to[2];
  const omega = Math.acos(Math.max(-1, Math.min(1, dot)));
  if (omega < 0.001) return "";

  const points: string[] = [];
  const sinOmega = Math.sin(omega);
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const a = Math.sin((1 - t) * omega) / sinOmega;
    const b = Math.sin(t * omega) / sinOmega;
    const px3d = (a * from[0] + b * to[0]) * arcRadius;
    const py3d = (a * from[1] + b * to[1]) * arcRadius;
    const pz3d = (a * from[2] + b * to[2]) * arcRadius;
    const { px, py } = project(px3d, py3d, pz3d, r);
    points.push(`${cx + px},${cy + py}`);
  }
  return `M${points.join("L")}`;
}

export default function BlochSphere({
  x,
  y,
  z,
  label = "",
  size = 280,
  animate = true,
  duration = 500,
  showAxes = true,
  showGrid = true,
  color = "#ef4444",
  trailPoints,
}: BlochSphereProps) {
  const r = size * 0.34;
  const cx = size / 2;
  const cy = size / 2;

  // Animated coordinates
  const animX = useRef(x);
  const animY = useRef(y);
  const animZ = useRef(z);
  const frameRef = useRef(0);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!animate) {
      animX.current = x;
      animY.current = y;
      animZ.current = z;
      return;
    }

    const startX = animX.current;
    const startY = animY.current;
    const startZ = animZ.current;
    const startTime = performance.now();

    function tick(now: number) {
      const elapsed = now - startTime;
      const t = Math.min(elapsed / duration, 1);
      const ease = 1 - Math.pow(1 - t, 3);

      animX.current = startX + (x - startX) * ease;
      animY.current = startY + (y - startY) * ease;
      animZ.current = startZ + (z - startZ) * ease;

      const svg = svgRef.current;
      if (svg) {
        const tip = project(animX.current, animY.current, animZ.current, r);
        const arrow = svg.getElementById("bloch-arrow") as SVGLineElement | null;
        const dot = svg.getElementById("bloch-dot") as SVGCircleElement | null;
        const lbl = svg.getElementById("bloch-label") as SVGTextElement | null;
        const proj = svg.getElementById("bloch-proj") as SVGLineElement | null;
        const projH = svg.getElementById("bloch-proj-h") as SVGLineElement | null;
        const projDot = svg.getElementById("bloch-proj-dot") as SVGCircleElement | null;

        if (arrow) {
          arrow.setAttribute("x2", String(cx + tip.px));
          arrow.setAttribute("y2", String(cy + tip.py));
        }
        if (dot) {
          dot.setAttribute("cx", String(cx + tip.px));
          dot.setAttribute("cy", String(cy + tip.py));
        }
        if (lbl) {
          lbl.setAttribute("x", String(cx + tip.px + 10));
          lbl.setAttribute("y", String(cy + tip.py - 6));
        }

        // Projection lines
        const eqPt = project(animX.current, animY.current, 0, r);
        if (proj) {
          proj.setAttribute("x1", String(cx + tip.px));
          proj.setAttribute("y1", String(cy + tip.py));
          proj.setAttribute("x2", String(cx + eqPt.px));
          proj.setAttribute("y2", String(cy + eqPt.py));
        }
        if (projH) {
          projH.setAttribute("x1", String(cx));
          projH.setAttribute("y1", String(cy));
          projH.setAttribute("x2", String(cx + eqPt.px));
          projH.setAttribute("y2", String(cy + eqPt.py));
        }
        if (projDot) {
          projDot.setAttribute("cx", String(cx + eqPt.px));
          projDot.setAttribute("cy", String(cy + eqPt.py));
        }
      }

      if (t < 1) {
        frameRef.current = requestAnimationFrame(tick);
      }
    }

    frameRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameRef.current);
  }, [x, y, z, animate, duration, r, cx, cy]);

  const tip = project(x, y, z, r);
  const eqProj = project(x, y, 0, r);

  // Axis definitions with colors matching the reference image
  const axesDef = [
    { dir: [1, 0, 0] as [number, number, number], neg: [-1, 0, 0] as [number, number, number], label: "x", color: "#22d3ee" },   // cyan
    { dir: [0, 1, 0] as [number, number, number], neg: [0, -1, 0] as [number, number, number], label: "y", color: "#22d3ee" },   // cyan
    { dir: [0, 0, 1] as [number, number, number], neg: [0, 0, -1] as [number, number, number], label: "z", color: "#4ade80" },   // green
  ];

  // Wireframe latitude circles at different z-levels
  const latitudes = [-0.6, -0.3, 0, 0.3, 0.6];

  // Compute theta and phi for angle arcs
  const vecLen = Math.sqrt(x * x + y * y + z * z);
  const theta = vecLen > 0.01 ? Math.acos(Math.max(-1, Math.min(1, z / vecLen))) : 0;
  const phi = Math.atan2(y, x);
  const showAngles = vecLen > 0.01 && Math.abs(theta) > 0.05 && Math.abs(theta - Math.PI) > 0.05;

  // Normalized state vector for angle arcs
  const norm = vecLen > 0.01 ? vecLen : 1;
  const nx = x / norm;
  const ny = y / norm;
  const nz = z / norm;

  // Equator projection of state (for phi arc)
  const eqLen = Math.sqrt(nx * nx + ny * ny);
  const eqX = eqLen > 0.01 ? nx / eqLen : 1;
  const eqY = eqLen > 0.01 ? ny / eqLen : 0;

  return (
    <svg
      ref={svgRef}
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      style={{ overflow: "visible" }}
    >
      {/* Sphere outline */}
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        stroke="rgba(255,255,255,0.25)"
        strokeWidth={1}
      />

      {/* Wireframe: latitude circles (dotted) */}
      {showGrid && latitudes.map((zLevel, i) => {
        const latR = Math.sqrt(1 - zLevel * zLevel);
        return (
          <path
            key={`lat-${i}`}
            d={circlePath([0, 0, 1], r, cx, cy, 72, latR, [0, 0, zLevel])}
            fill="none"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth={0.5}
            strokeDasharray={zLevel === 0 ? "none" : "2,3"}
          />
        );
      })}

      {/* Wireframe: longitude circles (dotted) */}
      {showGrid && [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4].map((angle, i) => {
        const normalX = Math.cos(angle);
        const normalY = Math.sin(angle);
        return (
          <path
            key={`lon-${i}`}
            d={circlePath([normalX, normalY, 0], r, cx, cy)}
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth={0.5}
            strokeDasharray="2,3"
          />
        );
      })}

      {/* Equator circle (solid, more visible) */}
      {showGrid && (
        <path
          d={circlePath([0, 0, 1], r, cx, cy)}
          fill="none"
          stroke="rgba(34,211,238,0.2)"
          strokeWidth={0.8}
        />
      )}

      {/* Axes with arrowheads */}
      {showAxes && axesDef.map((axis) => {
        const negEnd = project(...axis.neg, r);
        const posEnd = project(...axis.dir, r);
        const negDepth = zDepth(...axis.neg);
        const posDepth = zDepth(...axis.dir);

        // Arrowhead for positive axis tip
        const tipX = cx + posEnd.px * 1.05;
        const tipY = cy + posEnd.py * 1.05;
        const aLen = Math.sqrt(posEnd.px * posEnd.px + posEnd.py * posEnd.py);
        const adx = aLen > 0 ? posEnd.px / aLen : 0;
        const ady = aLen > 0 ? posEnd.py / aLen : 0;
        const hLen = 7;
        const hW = 3;
        const bx = tipX - adx * hLen;
        const by = tipY - ady * hLen;

        return (
          <g key={axis.label}>
            {/* Negative half (dashed, dimmer) */}
            <line
              x1={cx}
              y1={cy}
              x2={cx + negEnd.px * 1.05}
              y2={cy + negEnd.py * 1.05}
              stroke={axis.color}
              strokeWidth={0.7}
              opacity={negDepth > 0 ? 0.5 : 0.2}
              strokeDasharray="3,4"
            />
            {/* Positive half (solid) */}
            <line
              x1={cx}
              y1={cy}
              x2={tipX}
              y2={tipY}
              stroke={axis.color}
              strokeWidth={1}
              opacity={posDepth > 0 ? 0.7 : 0.3}
            />
            {/* Arrowhead on positive tip */}
            <polygon
              points={`${tipX},${tipY} ${bx + ady * hW},${by - adx * hW} ${bx - ady * hW},${by + adx * hW}`}
              fill={axis.color}
              opacity={posDepth > 0 ? 0.7 : 0.3}
            />
            {/* Axis label */}
            <text
              x={cx + posEnd.px * 1.18}
              y={cy + posEnd.py * 1.18}
              fill={axis.color}
              fontSize={14}
              fontWeight={600}
              fontStyle="italic"
              textAnchor="middle"
              dominantBaseline="middle"
              opacity={0.9}
            >
              {axis.label}
            </text>
          </g>
        );
      })}

      {/* Quantum state labels at poles and axes */}
      {showAxes && (() => {
        const north = project(0, 0, 1, r);
        const south = project(0, 0, -1, r);
        const plusX = project(1, 0, 0, r);
        const minusX = project(-1, 0, 0, r);
        const font = { fontFamily: "var(--mono, monospace)" } as const;
        return (
          <>
            {/* |0⟩ at north — offset right so it doesn't overlap z */}
            <text x={cx + north.px + 16} y={cy + north.py + 2} fill="#fbbf24" fontSize={13} fontWeight={700} style={font}>|0⟩</text>
            {/* |1⟩ at south */}
            <text x={cx + south.px + 16} y={cy + south.py + 2} fill="#fbbf24" fontSize={13} fontWeight={700} style={font}>|1⟩</text>
            {/* |+⟩ at +x */}
            <text x={cx + plusX.px * 1.12 + 4} y={cy + plusX.py * 1.12 - 6} fill="#fbbf24" fontSize={13} fontWeight={700} style={font}>|+⟩</text>
            {/* |-⟩ at -x */}
            <text x={cx + minusX.px * 1.12 - 20} y={cy + minusX.py * 1.12 - 6} fill="#fbbf24" fontSize={13} fontWeight={700} style={font}>|-⟩</text>
          </>
        );
      })()}

      {/* Projection line: state point down to equator (dashed) */}
      <line
        id="bloch-proj"
        x1={cx + tip.px}
        y1={cy + tip.py}
        x2={cx + eqProj.px}
        y2={cy + eqProj.py}
        stroke="rgba(255,255,255,0.25)"
        strokeWidth={0.8}
        strokeDasharray="3,3"
      />
      {/* Projection line: center to equator point (dashed, for phi) */}
      <line
        id="bloch-proj-h"
        x1={cx}
        y1={cy}
        x2={cx + eqProj.px}
        y2={cy + eqProj.py}
        stroke="rgba(34,211,238,0.25)"
        strokeWidth={0.8}
        strokeDasharray="3,3"
      />
      {/* Equator projection dot */}
      <circle
        id="bloch-proj-dot"
        cx={cx + eqProj.px}
        cy={cy + eqProj.py}
        r={2.5}
        fill="rgba(34,211,238,0.5)"
      />

      {/* Theta arc (from Z-axis to state vector) */}
      {showAngles && (
        <>
          <path
            d={arcPath([0, 0, 1], [nx, ny, nz], r, cx, cy, 0.3)}
            fill="none"
            stroke="rgba(255,255,255,0.5)"
            strokeWidth={1}
          />
          {/* θ label */}
          {(() => {
            const mid = theta / 2;
            const mx = Math.sin(mid) * 0.38 * (eqLen > 0.01 ? eqX : 1);
            const my = Math.sin(mid) * 0.38 * (eqLen > 0.01 ? eqY : 0);
            const mz = Math.cos(mid) * 0.38;
            const mp = project(mx, my, mz, r);
            return (
              <text
                x={cx + mp.px + 6}
                y={cy + mp.py}
                fill="rgba(255,255,255,0.7)"
                fontSize={13}
                fontStyle="italic"
                style={{ fontFamily: "serif" }}
              >
                θ
              </text>
            );
          })()}
        </>
      )}

      {/* Phi arc (from X-axis to equator projection, on equator plane) */}
      {showAngles && eqLen > 0.1 && Math.abs(phi) > 0.05 && (
        <>
          <path
            d={arcPath([1, 0, 0], [eqX, eqY, 0], r, cx, cy, 0.22)}
            fill="none"
            stroke="rgba(34,211,238,0.5)"
            strokeWidth={1}
          />
          {/* φ label */}
          {(() => {
            const midPhi = phi / 2;
            const mp = project(Math.cos(midPhi) * 0.28, Math.sin(midPhi) * 0.28, 0, r);
            return (
              <text
                x={cx + mp.px}
                y={cy + mp.py + 4}
                fill="rgba(34,211,238,0.7)"
                fontSize={13}
                fontStyle="italic"
                style={{ fontFamily: "serif" }}
              >
                φ
              </text>
            );
          })()}
        </>
      )}

      {/* Trail points */}
      {trailPoints &&
        trailPoints.map((pt, i) => {
          const p = project(pt.x, pt.y, pt.z, r);
          return (
            <circle
              key={i}
              cx={cx + p.px}
              cy={cy + p.py}
              r={2.5}
              fill={color}
              opacity={0.15 + 0.35 * (i / (trailPoints.length || 1))}
            />
          );
        })}

      {/* State arrow (red/orange like reference) */}
      <line
        id="bloch-arrow"
        x1={cx}
        y1={cy}
        x2={cx + tip.px}
        y2={cy + tip.py}
        stroke={color}
        strokeWidth={2.5}
        strokeLinecap="round"
      />
      {/* Arrowhead */}
      {vecLen > 0.01 && (() => {
        const len = Math.sqrt(tip.px * tip.px + tip.py * tip.py);
        if (len < 1) return null;
        const dx = tip.px / len;
        const dy = tip.py / len;
        const headLen = 8;
        const headW = 4;
        const base_x = cx + tip.px - dx * headLen;
        const base_y = cy + tip.py - dy * headLen;
        return (
          <polygon
            points={`${cx + tip.px},${cy + tip.py} ${base_x + dy * headW},${base_y - dx * headW} ${base_x - dy * headW},${base_y + dx * headW}`}
            fill={color}
          />
        );
      })()}
      <circle
        id="bloch-dot"
        cx={cx + tip.px}
        cy={cy + tip.py}
        r={3}
        fill={color}
      />

      {/* State label — hide when it duplicates a fixed pole/axis label */}
      {label && !["|0⟩", "|1⟩", "|+⟩", "|-⟩"].includes(label) && (
        <text
          id="bloch-label"
          x={cx + tip.px + 10}
          y={cy + tip.py - 6}
          fill={color}
          fontSize={14}
          fontWeight={700}
          style={{ fontFamily: "var(--mono, monospace)" }}
        >
          {label}
        </text>
      )}
    </svg>
  );
}
