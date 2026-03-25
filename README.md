# QKD Live — BB84 Quantum Key Distribution Simulator

Interactive web dashboard demonstrating the BB84 quantum key distribution protocol with Bloch sphere visualization. Built with Cirq and React.

## Demo Flow

1. **Run BB84** — Alice and Bob exchange qubits, sift matching bases, establish a secure key
2. **Adjust Noise** — channel noise introduces errors, visible in QBER
3. **Toggle Eve** — eavesdropper intercepts the messaging channel, measures each bit with a random basis, collapses quantum states
4. **Send Messages** — XOR-encrypted messaging using the established key; Eve's wrong-basis measurements corrupt the ciphertext
5. **Bloch Sphere** — click any qubit row to visualize its quantum state

## Quick Start

### Prerequisites

- Python 3.10+
- Node.js 20+
- Cirq (`pip install cirq`)

### Setup

```bash
# Backend
python3 -m venv venv
source venv/bin/activate
pip install fastapi uvicorn cirq

# Frontend
cd frontend
npm install
cd ..

# Run
./run.sh
```

Open http://localhost:5175

### Ports

- Backend (FastAPI): `localhost:8002`
- Frontend (Vite): `localhost:5175`

## Stack

- **Backend**: Python, FastAPI, Cirq
- **Frontend**: React 19, TypeScript, Vite
- **Visualization**: SVG Bloch sphere with 3D projection

## License

MIT — see [LICENSE](LICENSE)
