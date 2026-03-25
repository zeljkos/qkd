"""
@file        bloch.py
@brief       Bloch sphere coordinate math with Cirq circuit support.

Convert quantum states (statevector, basis+bit, angles, or Cirq circuits)
to Bloch sphere coordinates {x, y, z, theta, phi, label}.

Bloch sphere parameterisation:
  |psi> = cos(theta/2)|0> + e^(i*phi)*sin(theta/2)|1>
  x = sin(theta)*cos(phi)
  y = sin(theta)*sin(phi)
  z = cos(theta)

@author      Zeljko Susnjar
@version     1.0.0
@date        2026-03-01

@copyright   Copyright (c) 2026 Zeljko Susnjar
             All rights reserved.

@license     MIT License
"""

import math
import cmath
from typing import Optional

import numpy as np


# ---------------------------------------------------------------------------
# Basis+bit shorthand lookup
# ---------------------------------------------------------------------------

_BASIS_BIT_MAP: dict[tuple[str, int], dict] = {
    ("Z", 0): {"theta": 0.0,        "phi": 0.0, "label": "|0⟩"},
    ("Z", 1): {"theta": math.pi,    "phi": 0.0, "label": "|1⟩"},
    ("X", 0): {"theta": math.pi/2,  "phi": 0.0, "label": "|+⟩"},
    ("X", 1): {"theta": math.pi/2,  "phi": math.pi, "label": "|-⟩"},
    ("Y", 0): {"theta": math.pi/2,  "phi": math.pi/2, "label": "|i⟩"},
    ("Y", 1): {"theta": math.pi/2,  "phi": 3*math.pi/2, "label": "|-i⟩"},
}


def angles_to_xyz(theta: float, phi: float) -> dict:
    """Convert Bloch angles to Cartesian coordinates."""
    return {
        "x": round(math.sin(theta) * math.cos(phi), 8),
        "y": round(math.sin(theta) * math.sin(phi), 8),
        "z": round(math.cos(theta), 8),
    }


def statevector_to_bloch(alpha: complex, beta: complex) -> dict:
    """Convert a single-qubit statevector [α, β] to Bloch coordinates."""
    norm = math.sqrt(abs(alpha)**2 + abs(beta)**2)
    if norm < 1e-12:
        return {"x": 0, "y": 0, "z": 0, "theta": math.pi/2, "phi": 0, "label": ""}

    alpha = alpha / norm
    beta = beta / norm

    if abs(alpha) > 1e-12:
        phase = cmath.exp(-1j * cmath.phase(alpha))
        alpha = alpha * phase
        beta = beta * phase
    elif abs(beta) > 1e-12:
        phase = cmath.exp(-1j * cmath.phase(beta))
        alpha = alpha * phase
        beta = beta * phase

    cos_half_theta = min(abs(alpha.real), 1.0)
    theta = 2 * math.acos(cos_half_theta)

    if abs(beta) > 1e-12:
        phi = cmath.phase(beta)
        if phi < 0:
            phi += 2 * math.pi
    else:
        phi = 0.0

    coords = angles_to_xyz(theta, phi)
    coords["theta"] = round(theta, 8)
    coords["phi"] = round(phi, 8)
    coords["label"] = ""
    return coords


def from_basis_bit(basis: str, bit: int) -> dict:
    """Convert basis and bit to Bloch coordinates."""
    key = (basis.upper(), int(bit))
    entry = _BASIS_BIT_MAP.get(key)
    if entry is None:
        raise ValueError(f"Unknown basis/bit combination: {basis}/{bit}")

    coords = angles_to_xyz(entry["theta"], entry["phi"])
    coords["theta"] = entry["theta"]
    coords["phi"] = entry["phi"]
    coords["label"] = entry["label"]
    return coords


def from_angles(theta: float, phi: float, label: str = "") -> dict:
    """Pass-through: angles directly to Bloch coordinates."""
    coords = angles_to_xyz(theta, phi)
    coords["theta"] = theta
    coords["phi"] = phi
    coords["label"] = label
    return coords


def from_statevector_array(sv: list) -> dict:
    """Convert a statevector [alpha, beta] to Bloch coordinates."""
    def to_complex(v) -> complex:
        if isinstance(v, (list, tuple)):
            return complex(v[0], v[1])
        return complex(v)

    if len(sv) != 2:
        raise ValueError("Statevector must have exactly 2 components (single qubit)")

    alpha = to_complex(sv[0])
    beta = to_complex(sv[1])
    return statevector_to_bloch(alpha, beta)


def from_circuit_json(circuit_ops: list) -> dict:
    """Run a sequence of quantum gates using Cirq and return Bloch coordinates."""
    import cirq

    qubit = cirq.LineQubit(0)
    circuit = cirq.Circuit()

    for op in circuit_ops:
        op_lower = op.lower().strip()
        if op_lower == "h":
            circuit.append(cirq.H(qubit))
        elif op_lower == "x":
            circuit.append(cirq.X(qubit))
        elif op_lower == "y":
            circuit.append(cirq.Y(qubit))
        elif op_lower == "z":
            circuit.append(cirq.Z(qubit))
        elif op_lower == "s":
            circuit.append(cirq.S(qubit))
        elif op_lower == "sdg":
            circuit.append(cirq.S(qubit)**-1)
        elif op_lower == "t":
            circuit.append(cirq.T(qubit))
        elif op_lower == "tdg":
            circuit.append(cirq.T(qubit)**-1)
        elif op_lower.startswith("rx("):
            angle = float(op_lower[3:-1])
            circuit.append(cirq.rx(angle)(qubit))
        elif op_lower.startswith("ry("):
            angle = float(op_lower[3:-1])
            circuit.append(cirq.ry(angle)(qubit))
        elif op_lower.startswith("rz("):
            angle = float(op_lower[3:-1])
            circuit.append(cirq.rz(angle)(qubit))
        else:
            raise ValueError(f"Unsupported gate: {op}")

    sim = cirq.Simulator()
    result = sim.simulate(circuit)
    sv = result.final_state_vector
    return statevector_to_bloch(complex(sv[0]), complex(sv[1]))


def resolve_state(state: dict) -> dict:
    """Resolve any supported state format to Bloch coordinates."""
    label = state.get("label", "")

    if "basis" in state and "bit" in state:
        result = from_basis_bit(state["basis"], state["bit"])
        if label:
            result["label"] = label
        return result

    if "theta" in state and "phi" in state:
        return from_angles(float(state["theta"]), float(state["phi"]), label)

    if "statevector" in state:
        result = from_statevector_array(state["statevector"])
        if label:
            result["label"] = label
        return result

    if "circuit" in state:
        result = from_circuit_json(state["circuit"])
        if label:
            result["label"] = label
        return result

    raise ValueError(
        "State must contain one of: basis+bit, theta+phi, statevector, or circuit"
    )
