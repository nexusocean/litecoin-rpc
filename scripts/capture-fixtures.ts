/**
 * Capture Fixtures
 *
 * Saves raw RPC responses and `help` text from a live node into
 * tests/fixtures/<chain>/, as a local reference for typing and e2e tests.
 * The directory is gitignored: it holds wallet and node data.
 * Read-only: no wallets are created, nothing is signed or sent.
 *
 * Wallet responses (balances, addresses, UTXOs) are skipped unless --wallet
 * is passed.
 *
 * --mweb <txid>... (needs --wallet) saves, for each wallet txid, the wallet
 * transaction and its decoded hex, then the mempool entry if unconfirmed, or
 * the raw transaction and its block and header if confirmed, into
 * tests/fixtures/<chain>/mweb/. It also saves listunspent and getbalances,
 * named by whether the wallet is locked, so run it once locked and once
 * unlocked to capture both.
 *
 * Usage:
 *   npx tsx scripts/capture-fixtures.ts
 *   npx tsx scripts/capture-fixtures.ts --wallet
 *   npx tsx scripts/capture-fixtures.ts --wallet --mweb <txid>...
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import dotenv from 'dotenv';
import { createLitecoinRpcClient, RpcCallError } from '../src/index.js';

const { parsed } = dotenv.config({ path: '.env.test' });
const { LTC_HOST, LTC_USER, LTC_PASS, LTC_PORT, LTC_PROTOCOL } =
  parsed as Record<string, string>;

if (!LTC_HOST || !LTC_USER || !LTC_PASS || !LTC_PORT || !LTC_PROTOCOL) {
  throw new Error('Missing required LTC_* env vars in .env.test');
}

const client = createLitecoinRpcClient({
  host: LTC_HOST,
  port: parseInt(LTC_PORT, 10),
  user: LTC_USER,
  pass: LTC_PASS,
  protocol: LTC_PROTOCOL as 'http' | 'https',
});

const HELP_METHODS = [
  'getblockchaininfo',
  'getblock',
  'getblockheader',
  'getmempoolentry',
  'getrawtransaction',
  'getnewaddress',
  'getbalances',
  'getwalletinfo',
  'createwallet',
  'importmulti',
  'signrawtransactionwithwallet',
  'signrawtransactionwithkey',
  'getdescriptorinfo',
  'deriveaddresses',
];

let dir: string;
const failures: string[] = [];

async function save(name: string, method: string, params: unknown[] = []) {
  try {
    const result = await client.call(method, params);
    await writeFile(
      join(dir, `${name}.json`),
      `${JSON.stringify(result, null, 2)}\n`,
    );
    console.log(`  saved  ${name}.json`);
    return result;
  } catch (err) {
    const msg =
      err instanceof RpcCallError ? `${err.code} ${err.message}` : String(err);
    failures.push(`${name}: ${msg}`);
    console.log(`  failed ${name}: ${msg}`);
    return undefined;
  }
}

// Values after --mweb, up to the next flag.
function mwebArgs(): string[] | undefined {
  const i = process.argv.indexOf('--mweb');
  if (i === -1) return undefined;
  const rest = process.argv.slice(i + 1);
  const end = rest.findIndex((a) => a.startsWith('--'));
  return end === -1 ? rest : rest.slice(0, end);
}

async function captureMweb(txids: string[]) {
  console.log('\nMWEB data');
  const mempool = new Set(await client.call<string[]>('getrawmempool'));

  for (const txid of txids) {
    const short = txid.slice(0, 8);
    const wtx = (await save(`mweb/gettransaction-${short}`, 'gettransaction', [
      txid,
    ])) as { hex?: string; blockhash?: string } | undefined;
    if (wtx?.hex) {
      // Shows which inputs the wallet spent, MWEB ones included.
      await save(`mweb/decoderawtransaction-${short}`, 'decoderawtransaction', [
        wtx.hex,
      ]);
    }

    if (mempool.has(txid)) {
      await save(`mweb/getmempoolentry-${short}`, 'getmempoolentry', [txid]);
      await save(`mweb/getrawtransaction-${short}`, 'getrawtransaction', [
        txid,
        true,
      ]);
    } else if (wtx?.blockhash) {
      // Without -txindex, a confirmed tx is only found through its block.
      const hash = wtx.blockhash;
      await save(`mweb/getrawtransaction-${short}`, 'getrawtransaction', [
        txid,
        true,
        hash,
      ]);
      await save(`mweb/getblock-${short}`, 'getblock', [hash]);
      await save(`mweb/getblock-verbosity2-${short}`, 'getblock', [hash, 2]);
      await save(`mweb/getblockheader-${short}`, 'getblockheader', [hash]);
    }
  }

  const info = await client.getWalletInfo();
  const state = info.unlocked_until === 0 ? 'locked' : 'unlocked';
  await save(`mweb/listunspent-${state}`, 'listunspent');
  await save(`mweb/getbalances-${state}`, 'getbalances');
}

async function main() {
  const withWallet = process.argv.includes('--wallet');
  const mweb = mwebArgs();
  if (mweb && !mweb[0]) throw new Error('--mweb needs at least one txid');
  if (mweb && !withWallet) throw new Error('--mweb needs --wallet');

  const { chain } = await client.getBlockchainInfo();
  dir = join('tests', 'fixtures', chain);
  await mkdir(join(dir, 'help'), { recursive: true });
  if (mweb) await mkdir(join(dir, 'mweb'), { recursive: true });
  console.log(`Chain: ${chain}, writing to ${dir}/\n`);

  console.log('Chain data');
  await save('getblockchaininfo', 'getblockchaininfo');
  await save('getnetworkinfo', 'getnetworkinfo');
  await save('getmempoolinfo', 'getmempoolinfo');

  const bestHash = await client.call<string>('getbestblockhash');
  const block = (await save('getblock', 'getblock', [bestHash])) as
    { tx: string[] } | undefined;
  await save('getblock-verbosity2', 'getblock', [bestHash, 2]);
  await save('getblockheader', 'getblockheader', [bestHash]);

  // The first tx is the coinbase; take a regular one when there is one.
  const txid = block?.tx[1] ?? block?.tx[0];
  if (txid) {
    await save('getrawtransaction', 'getrawtransaction', [
      txid,
      true,
      bestHash,
    ]);
  }

  const mempool = await client.call<string[]>('getrawmempool');
  if (mempool[0]) {
    await save('getmempoolentry', 'getmempoolentry', [mempool[0]]);
  } else {
    console.log('  skip   getmempoolentry (mempool is empty)');
  }

  if (withWallet) {
    console.log('\nWallet data');
    await save('getwalletinfo', 'getwalletinfo');
    await save('getbalances', 'getbalances');
    await save('listunspent', 'listunspent');
    const address = await client.getNewAddress();
    await save('getaddressinfo', 'getaddressinfo', [address]);
  }

  if (mweb) await captureMweb(mweb);

  console.log('\nHelp text');
  for (const method of HELP_METHODS) {
    try {
      const text = await client.call<string>('help', [method]);
      await writeFile(join(dir, 'help', `${method}.txt`), `${text}\n`);
      console.log(`  saved  help/${method}.txt`);
    } catch (err) {
      failures.push(`help ${method}: ${String(err)}`);
      console.log(`  failed help ${method}`);
    }
  }

  if (failures.length > 0) {
    console.log(`\n${failures.length} failed:`);
    for (const f of failures) console.log(`  ${f}`);
    process.exitCode = 1;
  } else {
    console.log('\nDone.');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
