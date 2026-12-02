import { setTimeout as sleep } from 'node:timers/promises';
import console from 'node:console';
import type { UnspentOutputRef } from '../src/index.js';
import {
  lockWallet,
  makeClient,
  shouldTestSend,
  unlockWallet,
} from './setup.js';

// Moves real testnet coins through the MWEB: peg-in, MWEB to MWEB, peg-out.
// Each step waits for the previous one to confirm, so the suite takes several
// blocks. Needs a funded wallet and LTC_TEST_SEND=1; you only lose the fees.
//
// Each step checks the decoded wallet transaction: listunspent can't show
// which coins were spent, since MWEB outputs are listed by the txid that
// created them and a recipient output shares it with its change.

const client = makeClient();

const MINUTE = 60_000;
const STEP_TIMEOUT = 20 * MINUTE;
const POLL_INTERVAL = 15_000;

// The peg-in is the wallet's MWEB balance plus this; see the peg-in test.
const PEG_IN_MARGIN = 0.01;
const MWEB_SEND = 0.0005;
// The peg-out moves the MWEB balance back, less this for fees, so the MWEB
// balance doesn't grow with each run.
const PEG_OUT_RESERVE = 0.001;

const round8 = (n: number) => Math.round(n * 1e8) / 1e8;

async function waitForConfirmation(txid: string): Promise<string> {
  const deadline = Date.now() + STEP_TIMEOUT - MINUTE;
  while (Date.now() < deadline) {
    const tx = await client.getTransaction(txid);
    if (tx.confirmations > 0 && tx.blockhash) return tx.blockhash;
    await sleep(POLL_INTERVAL);
  }
  throw new Error(`${txid} not confirmed in time`);
}

// MWEB-only transactions aren't in the block's tx list, so getrawtransaction
// can't find them; the wallet copy can be decoded instead.
async function decodeWalletTx(txid: string) {
  const { hex } = await client.getTransaction(txid);
  return client.decodeRawTransaction(hex);
}

// Needs the wallet unlocked: MWEB amounts read as 0 while it is locked.
async function mwebBalance(minconf = 0): Promise<number> {
  const utxos = await client.listUnspent(minconf);
  return utxos
    .filter((u) => u.vout === undefined)
    .reduce((sum, u) => sum + u.amount, 0);
}

async function mwebOutputsAt(address: string) {
  const utxos = await client.listUnspent(0);
  return utxos.filter((u) => u.vout === undefined && u.address === address);
}

(shouldTestSend ? describe : describe.skip)('MWEB transaction flows', () => {
  // Canonical outputs locked so that sends have to spend MWEB coins.
  let lockedCanonical: UnspentOutputRef[] = [];

  beforeAll(() => unlockWallet(client, 3600));

  afterAll(async () => {
    if (lockedCanonical.length > 0) {
      await client.lockUnspent(true, lockedCanonical);
    }
    await lockWallet(client);
  });

  let mwebAddress = '';

  it(
    'pegs in from canonical to MWEB',
    async () => {
      // createrawtransaction and send (add_to_wallet: false) both leave an
      // empty-script placeholder where the MWEB output should be; only the
      // wallet's own commit (sendToAddress) builds the MWEB part. To make
      // sendToAddress spend canonical coins, peg in more than the wallet's
      // whole MWEB balance. It may still add MWEB inputs alongside.
      const pegIn = round8((await mwebBalance()) + PEG_IN_MARGIN);

      mwebAddress = await client.getNewAddress('', 'mweb');
      const txid = await client.sendToAddress(mwebAddress, pegIn);
      expect(txid).toMatch(/^[0-9a-f]{64}$/);
      console.log(`peg-in ${txid} sent ${pegIn} to ${mwebAddress}`);

      const entry = await client.getMempoolEntry(txid);
      console.log(
        `peg-in mempool mwebweight=${entry.mwebweight} ` +
          `ancestor=${entry.ancestormwebweight} ` +
          `descendant=${entry.descendantmwebweight}`,
      );

      const blockhash = await waitForConfirmation(txid);
      console.log(`peg-in ${txid} confirmed in ${blockhash}`);

      const decoded = await decodeWalletTx(txid);
      expect(decoded.vin.some((v) => !v.ismweb)).toBe(true);
      expect(decoded.vout.some((v) => v.ismweb)).toBe(true);
      expect(
        decoded.vout.some((v) => !v.ismweb && v.scriptPubKey.hex === ''),
      ).toBe(false);
      expect(decoded.vkern).toBeDefined();
      const pegin = decoded.vkern!.reduce((sum, k) => sum + k.pegin, 0);
      expect(pegin).toBeGreaterThan(0);

      // Checked after the decode so a failure here still shows what was sent.
      expect(entry.mwebweight).toBeGreaterThan(0);
      expect(entry.ancestormwebweight).toBeGreaterThanOrEqual(entry.mwebweight);
      expect(entry.descendantmwebweight).toBeGreaterThanOrEqual(
        entry.mwebweight,
      );

      const block = await client.getBlock(blockhash);
      expect(block.mweb).toBeDefined();
      const kernelIds = block.mweb!.kernels.map((k) => k.kernel_id);
      for (const k of decoded.vkern!) expect(kernelIds).toContain(k.kernel_id);

      const header = await client.getBlockHeader(blockhash);
      expect(header.mweb_header?.hash).toBe(block.mweb!.hash);
      expect(header.mweb_amount! - header.prev_mweb_amount!).toBeGreaterThan(0);

      const outputs = await mwebOutputsAt(mwebAddress);
      expect(outputs).toHaveLength(1);
      expect(outputs[0]!.amount).toBeCloseTo(pegIn, 8);
    },
    STEP_TIMEOUT,
  );

  let mwebAddress2 = '';

  it(
    'sends from MWEB to MWEB',
    async () => {
      expect(mwebAddress).not.toBe('');

      const unspent = await client.listUnspent(0);
      lockedCanonical = unspent.flatMap((u) =>
        typeof u.vout === 'number' ? [{ txid: u.txid, vout: u.vout }] : [],
      );
      if (lockedCanonical.length > 0) {
        await client.lockUnspent(false, lockedCanonical);
      }

      mwebAddress2 = await client.getNewAddress('', 'mweb');
      const txid = await client.sendToAddress(mwebAddress2, MWEB_SEND);
      const blockhash = await waitForConfirmation(txid);
      console.log(`mweb-to-mweb ${txid} to ${mwebAddress2} in ${blockhash}`);

      const decoded = await decodeWalletTx(txid);
      expect(decoded.vin.length).toBeGreaterThan(0);
      expect(decoded.vin.every((v) => v.ismweb)).toBe(true);
      expect(decoded.vout.every((v) => v.ismweb)).toBe(true);
      for (const k of decoded.vkern ?? []) {
        expect(k.pegin).toBe(0);
        expect(k.pegout).toEqual([]);
      }

      const received = await mwebOutputsAt(mwebAddress2);
      expect(received).toHaveLength(1);
      expect(received[0]!.amount).toBeCloseTo(MWEB_SEND, 8);
    },
    STEP_TIMEOUT,
  );

  it(
    'pegs out from MWEB to canonical',
    async () => {
      expect(mwebAddress2).not.toBe('');
      // Canonical outputs are still locked from the previous step.
      const pegOut = round8((await mwebBalance(1)) - PEG_OUT_RESERVE);
      expect(pegOut).toBeGreaterThan(0);
      const address = await client.getNewAddress();
      const txid = await client.sendToAddress(address, pegOut);
      const blockhash = await waitForConfirmation(txid);
      console.log(`peg-out ${txid} to ${address} in ${blockhash}`);

      const decoded = await decodeWalletTx(txid);
      expect(decoded.vin.every((v) => v.ismweb)).toBe(true);
      const pegouts = (decoded.vkern ?? []).flatMap((k) => k.pegout);
      expect(
        pegouts.some(
          (p) =>
            p.scriptPubKey.addresses?.includes(address) &&
            Math.abs(p.value - pegOut) < 1e-8,
        ),
      ).toBe(true);

      // The coins arrive in the block's last transaction, the HogEx. They
      // stay out of listunspent until the output matures, so check the
      // block instead of waiting.
      const block = await client.getBlock(blockhash);
      const hogex = block.tx[block.tx.length - 1]!;
      expect(
        hogex.vout.some(
          (v) =>
            !v.ismweb &&
            v.scriptPubKey.addresses?.includes(address) &&
            Math.abs(v.value - pegOut) < 1e-8,
        ),
      ).toBe(true);
    },
    STEP_TIMEOUT,
  );

  it('reports MWEB amounts as 0 while the wallet is locked', async () => {
    const info = await client.getWalletInfo();
    // Only an encrypted wallet can be locked.
    if (info.unlocked_until === undefined) return;

    await client.walletLock();
    try {
      const mweb = (await client.listUnspent(0)).filter(
        (u) => u.vout === undefined,
      );
      expect(mweb.length).toBeGreaterThan(0);
      for (const u of mweb) expect(u.amount).toBe(0);
    } finally {
      await unlockWallet(client, 3600);
    }
  });
});
