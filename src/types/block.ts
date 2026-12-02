import type { Transaction } from './transactions.js';

/** MWEB extension block header, as reported by getblock and getblockheader. */
export interface MwebHeader {
  hash: string;
  height: number;
  kernel_offset: string;
  stealth_offset: string;
  num_kernels: number;
  num_txos: number;
  kernel_root: string;
  output_root: string;
  leaf_root: string;
}

export interface MwebInput {
  output_id: string;
  commit: string;
  output_pubkey: string;
  input_pubkey: string;
  sig: string;
}

export interface MwebOutput {
  output_id: string;
  commit: string;
  sender_pubkey: string;
  receiver_pubkey: string;
  range_proof: string;
  message: string;
}

export interface MwebKernel {
  kernel_id: string;
  /** Feature bit flags. */
  features: number;
  commit: string;
  /** In litoshis, unlike the LTC `fee` in a decoded transaction's `vkern`. */
  fee: number;
  lock_height: number;
  excess: string;
  signature: string;
}

/** The `mweb` field of a getblock result (verbosity 2). */
export interface MwebBlock extends MwebHeader {
  inputs: MwebInput[];
  outputs: MwebOutput[];
  kernels: MwebKernel[];
}

export interface Block {
  hash: string;
  confirmations: number;
  strippedsize: number;
  size: number;
  weight: number;
  height: number;
  version: number;
  versionHex: string;
  merkleroot: string;
  tx: Transaction[];
  time: number;
  mediantime: number;
  nonce: number;
  bits: string;
  difficulty: number;
  chainwork: string;
  nTx: number;
  /** Absent on blocks before MWEB activation. */
  mweb?: MwebBlock;
  previousblockhash: string;
  nextblockhash?: string;
}

export interface BlockHeader {
  hash: string;
  confirmations: number;
  height: number;
  version: number;
  versionHex: string;
  merkleroot: string;
  time: number;
  mediantime: number;
  nonce: number;
  bits: string;
  difficulty: number;
  chainwork: string;
  nTx: number;
  /** Absent on blocks before MWEB activation. */
  mweb_header?: MwebHeader;
  /**
   * Total value in the MWEB after this block, in litoshis. Matches the
   * block's HogEx output.
   */
  mweb_amount?: number;
  /** Total value in the MWEB before this block, in litoshis. */
  prev_mweb_amount?: number;
  previousblockhash?: string;
  nextblockhash?: string;
}
