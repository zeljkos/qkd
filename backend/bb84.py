"""
@file        bb84.py
@brief       BB84 Quantum Key Distribution protocol simulation using Cirq.

Ported from the 3-daemon socket demo (alice.py, bob.py, eve.py)
into a single-call simulator for the web dashboard.

Protocol:
  1. Alice generates random bits and random bases (Z or X)
  2. Alice encodes qubits: Z-basis |0>,|1>  X-basis |+>,|->
  3. (Optional) Eve intercepts with random bases, measures, re-sends
  4. Bob picks random bases and measures
  5. Basis reconciliation: keep only bits where Alice & Bob used same basis
  6. QBER check on the sifted key
  7. Key established or rejected based on error threshold

@author      Zeljko Susnjar
@version     1.0.0
@date        2026-03-01

@copyright   Copyright (c) 2026 Zeljko Susnjar
             All rights reserved.

@license     MIT License
"""

from dataclasses import dataclass, field
from typing import Optional
import random

import cirq


@dataclass
class QubitTrace:
    index: int
    alice_bit: int
    alice_basis: str       # "Z" or "X"
    bob_basis: str
    bob_bit: int
    eve_basis: Optional[str] = None
    eve_bit: Optional[int] = None
    basis_match: bool = False
    in_sifted_key: bool = False


@dataclass
class BB84Result:
    n_qubits: int
    eve_present: bool
    noise_level: float
    traces: list[QubitTrace] = field(default_factory=list)
    sifted_key_alice: list[int] = field(default_factory=list)
    sifted_key_bob: list[int] = field(default_factory=list)
    qber: float = 0.0
    eavesdropper_detected: bool = False
    secure_key: list[int] = field(default_factory=list)
    sample_size: int = 0
    sample_errors: int = 0


def _encode_qubit(qc: cirq.Circuit, qubit: cirq.Qid, bit: int, basis: str):
    """Encode a classical bit into a qubit using the given basis.

    Z basis: bit 0 -> |0>, bit 1 -> |1>  (X gate for 1)
    X basis: bit 0 -> |+>, bit 1 -> |->  (H gate, then X for 1 before H)
    """
    if bit == 1:
        qc.append(cirq.X(qubit))
    if basis == "X":
        qc.append(cirq.H(qubit))


def _measure_in_basis(qc: cirq.Circuit, qubit: cirq.Qid, basis: str):
    """Measure a qubit in the given basis.

    Z basis: measure directly
    X basis: apply H then measure in Z (equivalent to X-basis measurement)
    """
    if basis == "X":
        qc.append(cirq.H(qubit))
    qc.append(cirq.measure(qubit, key='m'))


def _apply_noise(qc: cirq.Circuit, qubit: cirq.Qid, noise_level: float):
    """Apply depolarizing-like noise by randomly inserting gates."""
    if random.random() < noise_level:
        gate = random.choice(["x", "z", "h"])
        if gate == "x":
            qc.append(cirq.X(qubit))
        elif gate == "z":
            qc.append(cirq.Z(qubit))
        else:
            qc.append(cirq.H(qubit))


def run_bb84(
    n_qubits: int = 16,
    eve_intercept_rate: float = 0.0,
    noise_level: float = 0.0,
    seed: Optional[int] = None,
) -> BB84Result:
    """
    Run a complete BB84 protocol simulation using Cirq.

    Args:
        n_qubits: Number of qubits to transmit (8-64)
        eve_intercept_rate: Fraction of qubits Eve intercepts (0.0 = no Eve)
        noise_level: Channel noise probability per qubit
        seed: Optional RNG seed for reproducibility
    """
    if seed is not None:
        random.seed(seed)

    sim = cirq.Simulator()
    eve_present = eve_intercept_rate > 0.0

    # Step 1: Alice generates random bits and bases
    alice_bits = [random.randint(0, 1) for _ in range(n_qubits)]
    alice_bases = [random.choice(["Z", "X"]) for _ in range(n_qubits)]

    # Step 2: Bob chooses random measurement bases
    bob_bases = [random.choice(["Z", "X"]) for _ in range(n_qubits)]

    # Step 3: Eve's bases (if present)
    eve_bases = [random.choice(["Z", "X"]) for _ in range(n_qubits)] if eve_present else [None] * n_qubits
    eve_intercepted = [eve_present and random.random() < eve_intercept_rate for _ in range(n_qubits)]

    # Step 4: Build and run quantum circuits (one per qubit for trace clarity)
    bob_bits = []
    eve_bits: list[Optional[int]] = [None] * n_qubits
    qubit = cirq.LineQubit(0)

    for i in range(n_qubits):
        if eve_intercepted[i]:
            # --- Eve intercepts: Alice encodes → Eve measures → Eve re-sends → Bob measures ---

            # Circuit 1: Alice encodes, Eve measures in her random basis
            qc_eve = cirq.Circuit()
            _encode_qubit(qc_eve, qubit, alice_bits[i], alice_bases[i])
            _apply_noise(qc_eve, qubit, noise_level)
            _measure_in_basis(qc_eve, qubit, eve_bases[i])

            result_eve = sim.run(qc_eve, repetitions=1)
            eve_bit = int(result_eve.measurements['m'][0][0])
            eve_bits[i] = eve_bit

            # Circuit 2: Eve re-encodes in HER basis, Bob measures in his basis
            qc_bob = cirq.Circuit()
            _encode_qubit(qc_bob, qubit, eve_bit, eve_bases[i])
            _measure_in_basis(qc_bob, qubit, bob_bases[i])

            result_bob = sim.run(qc_bob, repetitions=1)
            bob_bit = int(result_bob.measurements['m'][0][0])
            bob_bits.append(bob_bit)
        else:
            # --- No Eve: Alice encodes → (noise) → Bob measures ---
            qc = cirq.Circuit()
            _encode_qubit(qc, qubit, alice_bits[i], alice_bases[i])
            _apply_noise(qc, qubit, noise_level)
            _measure_in_basis(qc, qubit, bob_bases[i])

            result = sim.run(qc, repetitions=1)
            bob_bit = int(result.measurements['m'][0][0])
            bob_bits.append(bob_bit)

    # Step 5: Build per-qubit traces
    traces = []
    for i in range(n_qubits):
        match = alice_bases[i] == bob_bases[i]
        traces.append(QubitTrace(
            index=i,
            alice_bit=alice_bits[i],
            alice_basis=alice_bases[i],
            bob_basis=bob_bases[i],
            bob_bit=bob_bits[i],
            eve_basis=eve_bases[i] if eve_intercepted[i] else None,
            eve_bit=eve_bits[i],
            basis_match=match,
        ))

    # Step 6: Basis reconciliation — sift key
    sifted_alice = []
    sifted_bob = []
    for t in traces:
        if t.basis_match:
            t.in_sifted_key = True
            sifted_alice.append(t.alice_bit)
            sifted_bob.append(t.bob_bit)

    # Step 7: QBER estimation on a sample
    sample_size = len(sifted_alice) if sifted_alice else 0
    sample_errors = sum(
        a != b for a, b in zip(sifted_alice[:sample_size], sifted_bob[:sample_size])
    )
    qber = sample_errors / sample_size if sample_size > 0 else 0.0

    # Step 8: Secure key = full sifted key
    secure_key = list(sifted_alice)

    eavesdropper_detected = qber > 0.11  # >11% threshold

    return BB84Result(
        n_qubits=n_qubits,
        eve_present=eve_present,
        noise_level=noise_level,
        traces=traces,
        sifted_key_alice=sifted_alice,
        sifted_key_bob=sifted_bob,
        qber=qber,
        eavesdropper_detected=eavesdropper_detected,
        secure_key=secure_key,
        sample_size=sample_size,
        sample_errors=sample_errors,
    )


if __name__ == "__main__":
    print("=== No Eve ===")
    r = run_bb84(n_qubits=16, eve_intercept_rate=0.0)
    print(f"Sifted key length: {len(r.sifted_key_alice)}")
    print(f"QBER: {r.qber:.2%}")
    print(f"Secure key: {r.secure_key}")
    print(f"Detected: {r.eavesdropper_detected}")

    print("\n=== With Eve (100% intercept) ===")
    r = run_bb84(n_qubits=32, eve_intercept_rate=1.0)
    print(f"Sifted key length: {len(r.sifted_key_alice)}")
    print(f"QBER: {r.qber:.2%}")
    print(f"Secure key: {r.secure_key}")
    print(f"Detected: {r.eavesdropper_detected}")
