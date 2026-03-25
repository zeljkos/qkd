"""
@file        main.py
@brief       FastAPI backend for QKD Live BB84 simulator.

Endpoints:
  POST /simulate        - Run BB84 protocol, return structured JSON
  POST /bloch           - Single quantum state to Bloch sphere coordinates
  POST /bloch/sequence  - List of states to list of Bloch coordinates
  POST /bloch/circuit   - Cirq gate sequence to final state Bloch coordinates
  GET  /health          - Health check

@author      Zeljko Susnjar
@version     1.0.0
@date        2026-03-01

@copyright   Copyright (c) 2026 Zeljko Susnjar
             All rights reserved.

@license     MIT License
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from dataclasses import asdict
from typing import Optional

from bb84 import run_bb84
from bloch import resolve_state, from_circuit_json

app = FastAPI(title="QKD Live (Cirq)", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---- BB84 Simulation ----

class SimulateRequest(BaseModel):
    n_qubits: int = Field(default=16, ge=8, le=64)
    eve_intercept_rate: float = Field(default=0.0, ge=0.0, le=1.0)
    noise_level: float = Field(default=0.0, ge=0.0, le=0.5)


@app.post("/simulate")
def simulate(req: SimulateRequest):
    result = run_bb84(
        n_qubits=req.n_qubits,
        eve_intercept_rate=req.eve_intercept_rate,
        noise_level=req.noise_level,
    )
    return asdict(result)


# ---- Bloch Sphere ----

class BlochStateRequest(BaseModel):
    basis: Optional[str] = None
    bit: Optional[int] = None
    theta: Optional[float] = None
    phi: Optional[float] = None
    statevector: Optional[list] = None
    circuit: Optional[list[str]] = None
    label: Optional[str] = None


class BlochSequenceRequest(BaseModel):
    states: list[BlochStateRequest]


class BlochCircuitRequest(BaseModel):
    gates: list[str]
    label: Optional[str] = None


@app.post("/bloch")
def bloch_single(req: BlochStateRequest):
    state_dict = req.model_dump(exclude_none=True)
    return resolve_state(state_dict)


@app.post("/bloch/sequence")
def bloch_sequence(req: BlochSequenceRequest):
    results = []
    for s in req.states:
        state_dict = s.model_dump(exclude_none=True)
        results.append(resolve_state(state_dict))
    return results


@app.post("/bloch/circuit")
def bloch_circuit(req: BlochCircuitRequest):
    result = from_circuit_json(req.gates)
    if req.label:
        result["label"] = req.label
    return result


@app.get("/health")
def health():
    return {"status": "ok"}
