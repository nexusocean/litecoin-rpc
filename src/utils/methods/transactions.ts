import type { AxiosInstance } from 'axios';
import { callRpc } from '../rpc.js';
import type {
  RawTxInput,
  RawTxOutput,
  DecodeRawTransactionResult,
  DecodeScriptResult,
  SignRawTransactionResult,
  PrevTx,
} from '../../types/index.js';

export interface RawTransactionMethods {
  /**
   * Canonical outputs only. Litecoin Core turns an MWEB address here into an
   * output with an empty script, which anyone can spend, so MWEB addresses
   * are rejected before the call. Pay MWEB addresses with `sendToAddress`.
   */
  createRawTransaction(
    inputs: RawTxInput[],
    outputs: RawTxOutput,
    locktime?: number,
  ): Promise<string>;
  decodeRawTransaction(hex: string): Promise<DecodeRawTransactionResult>;
  decodeScript(hex: string): Promise<DecodeScriptResult>;
  /**
   * `maxFeeRate` is in LTC/kvB; the node rejects transactions paying more.
   * Omit it for the node's default, or pass 0 for no limit.
   */
  sendRawTransaction(hex: string, maxFeeRate?: number): Promise<string>;
  signRawTransactionWithKey(
    hex: string,
    privkeys: string[],
    prevtxs?: PrevTx[],
    sighashtype?: string,
  ): Promise<SignRawTransactionResult>;
}

// Mainnet ltcmweb1, testnet and regtest tmweb1.
const MWEB_ADDRESS = /^(ltcmweb1|tmweb1)/i;

export function createRawTransactionMethods(
  http: AxiosInstance,
): RawTransactionMethods {
  return {
    createRawTransaction: (inputs, outputs, locktime = 0) => {
      const mweb = Object.keys(outputs).filter((a) => MWEB_ADDRESS.test(a));
      if (mweb.length > 0) {
        return Promise.reject(
          new Error(
            `createRawTransaction can't pay MWEB addresses (${mweb.join(', ')}): ` +
              'the node would write an output with an empty script. ' +
              'Use sendToAddress instead.',
          ),
        );
      }
      return callRpc<string>(http, 'createrawtransaction', [
        inputs,
        outputs,
        locktime,
      ]);
    },

    decodeRawTransaction: (hex: string) =>
      callRpc<DecodeRawTransactionResult>(http, 'decoderawtransaction', [hex]),

    decodeScript: (hex: string) =>
      callRpc<DecodeScriptResult>(http, 'decodescript', [hex]),

    sendRawTransaction: (hex: string, maxFeeRate?: number) =>
      callRpc<string>(
        http,
        'sendrawtransaction',
        maxFeeRate === undefined ? [hex] : [hex, maxFeeRate],
      ),

    signRawTransactionWithKey: (
      hex,
      privkeys,
      prevtxs = [],
      sighashtype = 'ALL',
    ) =>
      callRpc<SignRawTransactionResult>(http, 'signrawtransactionwithkey', [
        hex,
        privkeys,
        prevtxs,
        sighashtype,
      ]),
  };
}
