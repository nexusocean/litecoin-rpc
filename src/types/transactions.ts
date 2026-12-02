import type { ScriptPubKey, ScriptSig } from './shared.js';

export interface CoinbaseVin {
  ismweb: false;
  coinbase: string;
  sequence: number;
}

export interface StandardVin {
  ismweb: false;
  txid: string;
  vout: number;
  scriptSig: ScriptSig;
  sequence: number;
}

/** An MWEB input, which spends an MWEB output by its ID. */
export interface MwebVin {
  ismweb: true;
  output_id: string;
}

/** Narrow with `vin.ismweb`, then `'coinbase' in vin`. */
export type Vin = CoinbaseVin | StandardVin | MwebVin;

export interface CanonicalVout {
  ismweb: false;
  value: number;
  n: number;
  scriptPubKey: ScriptPubKey;
}

/** An MWEB output. Its value is hidden; there is no `n` or `scriptPubKey`. */
export interface MwebVout {
  ismweb: true;
  output_id: string;
}

/** Narrow with `vout.ismweb`. */
export type Vout = CanonicalVout | MwebVout;

/** A peg-out in a decoded MWEB kernel, paid out by the block's HogEx tx. */
export interface MwebPegout {
  value: number;
  scriptPubKey: ScriptPubKey;
}

/** An MWEB kernel in a decoded transaction. Amounts are in LTC. */
export interface MwebTxKernel {
  kernel_id: string;
  fee: number;
  /** Amount moved into the MWEB by this kernel. */
  pegin: number;
  pegout: MwebPegout[];
}

export interface Transaction {
  txid: string;
  hash: string;
  hex: string;
  size: number;
  vsize: number;
  version: number;
  locktime: number;
  vin: Vin[];
  vout: Vout[];
  blockhash: string;
  height: number;
  confirmations: number;
  time: number;
  blocktime: number;
}

export interface RawTxInput {
  txid: string;
  vout: number;
}

export interface RawTxOutput {
  [address: string]: number;
}

export interface PrevTx {
  txid: string;
  vout: number;
  scriptPubKey: string;
  redeemScript?: string;
  witnessScript?: string;
  /** Required when signing segwit inputs. */
  amount?: number;
}

export interface SignRawTransactionResult {
  hex: string;
  complete: boolean;
  errors?: {
    txid: string;
    vout: number;
    scriptSig: string;
    sequence: number;
    error: string;
  }[];
}

export interface DecodeRawTransactionResult {
  txid: string;
  hash: string;
  size: number;
  vsize: number;
  version: number;
  locktime: number;
  vin: Vin[];
  vout: Vout[];
  /** Present when the transaction has an MWEB part. */
  vkern?: MwebTxKernel[];
}

export interface DecodeScriptResult {
  asm: string;
  hex?: string;
  type: string;
  reqSigs?: number;
  addresses?: string[];
  p2sh?: string;
}

export interface FundRawTransactionResult {
  hex: string;
  fee: number;
  changepos: number;
}
