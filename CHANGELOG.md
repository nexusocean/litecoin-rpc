# Changelog

## [Unreleased]

## [0.3.0] - 2026-12-02

### Added

- MWEB types, from captured testnet responses: `mweb` on `Block`
  (`MwebBlock`, with `MwebInput`, `MwebOutput` and `MwebKernel`);
  `mweb_header`, `mweb_amount` and `prev_mweb_amount` on `BlockHeader`; `vkern`
  on `DecodeRawTransactionResult` (`MwebTxKernel`, `MwebPegout`); `mweb_out` on
  `WalletTransactionDetail`; `nTx` on `Block` and `BlockHeader`.

### Fixed

- `createRawTransaction` rejects MWEB addresses instead of sending them to
  the node, which writes an output with an empty script (spendable by
  anyone) in their place. Pay MWEB addresses with `sendToAddress`.
- `sendRawTransaction` always failed with "Amount is not a number or
  string": it sent a boolean `allowhighfees`, which Litecoin Core 0.21
  replaced with `maxfeerate`. Breaking: the second argument is now
  `maxFeeRate` (LTC/kvB, 0 for no limit) and is only sent when given.

### Changed

- `Vin` and `Vout` include MWEB entries (`MwebVin`, `MwebVout`) and every
  entry has `ismweb`. Breaking: check `!vout.ismweb` before reading
  `scriptPubKey`, `value` or `n`, and `!vin.ismweb` before reading `txid`.
  The canonical output type is now `CanonicalVout`.
- `WalletTransactionDetail.vout` is optional: MWEB details don't have it.
- `MwebUnspentOutput.txid` docs: it is the txid of the wallet transaction
  that created the output, not the MWEB output ID.

### Removed

- Address index methods: `getAddressBalance`, `getAddressTxIds`,
  `getAddressDeltas`, `getAddressMempool`, `getAddressUtxos` and
  `getSpentInfo`, with their types (`AddressBalance`, `AddressTxIds`,
  `AddressDelta`, `AddressMempoolDelta`, `AddressUtxo`, `SpentInfo`). They
  needed an outdated patched node and Litecoin Core doesn't have them. Call
  them through `client.call()` if your node still supports them.

## [0.2.0] - 2026-11-06

### Removed

These call RPCs that Litecoin Core 0.21 doesn't have, so they always failed
with "Method not found":

- Fee methods: `getFeeRate`, `estimateFee`, `estimatePriority`,
  `estimateSmartPriority`. Use `estimateSmartFee`.
- `getTotalSupply`, `listAddressBalances`, `setMinInput`, `clearMempool`.
- Types: `FeeRate`, `SmartPriorityEstimate`, `TotalSupply`,
  `AddressBalances`.

### Changed

- README: the address index methods need a patched node; stock Litecoin
  Core doesn't have them, with or without `-addressindex`.

## [0.1.0] - 2026-11-06

### Added

- Named wallet support. `client.wallet(name)` returns the wallet methods
  scoped to that wallet, sending requests to `/wallet/<name>`. Required when
  more than one wallet is loaded; with a single wallet the unscoped methods
  keep working as before.
- `wallet` option on `CallOptions`, so `call()` and `batch()` can target a
  named wallet.
- Wallet methods: `createWallet`, `getBalances`,
  `signRawTransactionWithWallet`.
- Raw transaction method: `signRawTransactionWithKey`.
- Util methods: `getDescriptorInfo`, `deriveAddresses`.
- Types: `CreateWalletResult`, `Balances`, `BalanceGroup`, `DescriptorInfo`.
  `Balances.mine.used` is set on wallets created with `avoidReuse`.
- `ImportMultiRequest` accepts descriptor imports (`desc`, `range`) and
  `keypool`; `ImportMultiResult` includes `warnings`.
- `PrevTx` accepts `amount` (required for segwit inputs) and `witnessScript`.
- `WalletInfo` includes `walletname`, `format`, `private_keys_enabled`,
  `avoid_reuse`, `scanning` and `descriptors`.
- `createWallet` accepts `disablePrivateKeys`, `blank` and `avoidReuse`, so
  it can create watch-only wallets (`CreateWalletOptions`).
- Wallet methods: `keypoolRefill`, `rescanBlockchain`.
- `getNewAddress` accepts an `addressType` (`'legacy'`, `'p2sh-segwit'`,
  `'bech32'` or `'mweb'`), typed as `AddressType`.

### Changed

- `SmartFeeEstimate.feerate` is now optional and `errors` was added: the
  node leaves out `feerate` when it has too little fee data.
- `importAddress`, `importPrivKey`, `importPubKey` and `abandonTransaction`
  return `Promise<null>` instead of `Promise<void>`, matching what the node
  sends.
- `fundRawTransaction` moved to the wallet methods, so `client.wallet(name)`
  includes it. It's still available on the client as before.
- `WalletInfo.keypoololdest` is now optional; descriptor wallets omit it.
- `ImportMultiRequest.scriptPubKey` is now optional, since a request may use
  `desc` instead.
- `UnspentOutput` is now a union of `CanonicalUnspentOutput` and
  `MwebUnspentOutput`. MWEB entries from `listunspent` have no `vout`,
  `scriptPubKey`, `solvable` or `safe`; narrow with
  `typeof utxo.vout === 'number'`.
- `CanonicalUnspentOutput` includes `label`, `desc` and `witnessScript`.
- `MwebUnspentOutput` includes `label`.
- `listSinceBlock` and `listReceivedByAddress` no longer send
  `include_watchonly=false` by default. The node default applies, which is
  `true` on watch-only wallets, so imported addresses are no longer hidden.

### Removed

- `WalletInfo.hdmasterkeyid`. The node returns `hdseedid` instead.
- `signRawTransaction`. The `signrawtransaction` RPC was removed in Litecoin
  Core 0.18. Use `signRawTransactionWithWallet` or `signRawTransactionWithKey`.
- `UnspentOutput.account`. Litecoin Core no longer returns it; use `label`.
