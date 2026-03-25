/**
 * @file        types.ts
 * @brief       TypeScript interfaces for BB84 simulation data.
 *
 * @author      Zeljko Susnjar
 * @version     1.0.0
 * @date        2026-03-01
 *
 * @copyright   Copyright (c) 2026 Zeljko Susnjar. All rights reserved.
 * @license     MIT License
 */

export interface QubitTrace {
  index: number;
  alice_bit: number;
  alice_basis: string;
  bob_basis: string;
  bob_bit: number;
  eve_basis: string | null;
  eve_bit: number | null;
  basis_match: boolean;
  in_sifted_key: boolean;
}

export interface SimResult {
  n_qubits: number;
  eve_present: boolean;
  noise_level: number;
  traces: QubitTrace[];
  sifted_key_alice: number[];
  sifted_key_bob: number[];
  qber: number;
  eavesdropper_detected: boolean;
  secure_key: number[];
  sample_size: number;
  sample_errors: number;
}
