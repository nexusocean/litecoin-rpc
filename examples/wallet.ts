/**
 * Wallet
 *
 * Print a wallet overview: balances, keypool, and spendable outputs.
 * MWEB outputs show an amount of 0 while the wallet is locked.
 *
 * Usage:
 *   npx tsx examples/wallet.ts            # the only loaded wallet
 *   npx tsx examples/wallet.ts <wallet>   # a named wallet
 */

import dotenv from 'dotenv';
import { createLitecoinRpcClient } from '../src/index.js';

const { parsed } = dotenv.config({ path: '.env.test' });
const { LTC_HOST, LTC_USER, LTC_PASS, LTC_PORT, LTC_PROTOCOL } =
  parsed as Record<string, string>;

const client = createLitecoinRpcClient({
  host: LTC_HOST,
  port: parseInt(LTC_PORT, 10),
  user: LTC_USER,
  pass: LTC_PASS,
  protocol: LTC_PROTOCOL as 'http' | 'https',
});

async function main() {
  const name = process.argv[2];
  const wallet = name ? client.wallet(name) : client;

  const [info, balances, unspent] = await Promise.all([
    wallet.getWalletInfo(),
    wallet.getBalances(),
    wallet.listUnspent(),
  ]);

  console.log(`Wallet:    ${info.walletname} (${info.format})`);
  console.log(`Trusted:   ${balances.mine.trusted} LTC`);
  console.log(`Pending:   ${balances.mine.untrusted_pending} LTC`);
  if (balances.watchonly) {
    console.log(`Watch-only: ${balances.watchonly.trusted} LTC`);
  }
  console.log(`Keypool:   ${info.keypoolsize}`);
  console.log(`Locked:    ${info.unlocked_until === 0 ? 'yes' : 'no'}`);

  const mweb = unspent.filter((u) => typeof u.vout !== 'number');
  console.log(
    `Outputs:   ${unspent.length} (${unspent.length - mweb.length} canonical, ${mweb.length} MWEB)`,
  );
}

main().catch(console.error);
