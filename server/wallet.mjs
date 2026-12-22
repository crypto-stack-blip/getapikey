import crypto from 'node:crypto';
import { ethers } from 'ethers';
import { mnemonicToSeedSync, validateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english.js';
import { HDKey } from '@scure/bip32';
import * as btc from '@scure/btc-signer';
import { derivePath } from 'ed25519-hd-key';
import { Keypair, PublicKey, SystemProgram, Transaction, Connection } from '@solana/web3.js';
import bs58 from 'bs58';

/*
 * Self-managed crypto wallet.
 *
 * Reads WALLET_SEED_PHRASE (or WALLET_MNEMONIC) from the server environment.
 * Addresses are derived from that seed phrase:
 *   Bitcoin  BIP84  m/84'/0'/0'/0/{0,1}   (native SegWit, bc1q...)
 *   Ethereum BIP44  m/44'/60'/0'/0/{0,1}
 *   Solana          m/44'/501'/{0,1}'/0'
 *   Tron     BIP44  m/44'/195'/0'/0/0
 *
 * The seed phrase never leaves this module. Only public addresses are returned.
 * Auto-sweep moves the full balance of a receiving address to the treasury
 * address of that coin after a payment is confirmed.
 */

export const COIN_IDS = ['ethereum', 'bitcoin', 'solana', 'tron'];

const STATIC_ADDRESSES = {
  ethereum: [
    '0x02394268670a64Bae101c13967Ee433ECbAD2F29',
    '0xc27a3b7b282a438096b4307fdb1543ca6c6a6281',
  ],
  bitcoin: [
    'bc1qp8h9r0ttauemx67ww9nt880t67yn95c4h85ezc',
    'bc1qdkwcl562vq3y47633d9qadhq5tmz20fa9x7xe9',
  ],
  solana: [
    'oU4Jb4UXn3xPYyjFmrnPNhMFFyWL3b3rnwR2K95ekpR',
    'E1zRKEzxub6UsCotEiUsKyNwxaBpNHA3aSAMaTjxuS7J',
  ],
  tron: ['TCX16mP671fvdEszbZ1zdMr9tSzx4rFQz1'],
};

const COINS = {
  ethereum: {
    name: 'Ethereum',
    symbol: 'ETH',
    network: 'Ethereum',
    decimals: 18,
    displayDecimals: 8,
    addressCount: 2,
    treasuryEnv: 'WALLET_TREASURY_ETH_ADDRESS',
    path: (index) => `m/44'/60'/0'/0/${index}`,
  },
  bitcoin: {
    name: 'Bitcoin',
    symbol: 'BTC',
    network: 'Bitcoin',
    decimals: 8,
    displayDecimals: 8,
    addressCount: 2,
    treasuryEnv: 'WALLET_TREASURY_BTC_ADDRESS',
    path: (index) => `m/84'/0'/0'/0/${index}`,
  },
  solana: {
    name: 'Solana',
    symbol: 'SOL',
    network: 'Solana',
    decimals: 9,
    displayDecimals: 8,
    addressCount: 2,
    treasuryEnv: 'WALLET_TREASURY_SOL_ADDRESS',
    path: (index) => `m/44'/501'/${index}'/0'`,
  },
  tron: {
    name: 'Tron',
    symbol: 'TRX',
    network: 'Tron',
    decimals: 6,
    displayDecimals: 6,
    addressCount: 1,
    treasuryEnv: 'WALLET_TREASURY_TRON_ADDRESS',
    path: (index) => `m/44'/195'/0'/0/${index}`,
  },
};

function ethBaseUrl(name, fallback) {
  return String(process.env[name] || fallback).replace(/\/+$/, '');
}

function btcApiBase() {
  return ethBaseUrl('BTC_API_BASE', 'https://blockstream.info/api');
}
function ethRpcUrl() {
  return process.env.ETH_RPC_URL || 'https://ethereum-rpc.publicnode.com';
}
function solRpcUrl() {
  return process.env.SOL_RPC_URL || 'https://api.mainnet-beta.solana.com';
}
function tronApiBase() {
  return ethBaseUrl('TRON_API_BASE', 'https://api.trongrid.io');
}
function tronHeaders() {
  const key = process.env.TRON_API_KEY || '';
  return key ? { 'TRON-PRO-API-KEY': key } : {};
}

async function fetchJson(url, options = {}, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    const body = await res.text();
    let data = null;
    try {
      data = body ? JSON.parse(body) : null;
    } catch {
      data = null;
    }
    if (!res.ok) throw new Error(`Request failed with status ${res.status}.`);
    return data;
  } finally {
    clearTimeout(timer);
  }
}

async function rpcCall(url, method, params = []) {
  const data = await fetchJson(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  if (data?.error) throw new Error(data.error.message || 'RPC error.');
  return data?.result;
}

export function formatAtomic(atomic, decimals, maxFraction = 8) {
  let value = BigInt(atomic);
  const negative = value < 0n;
  if (negative) value = -value;
  const text = value.toString().padStart(decimals + 1, '0');
  const whole = text.slice(0, text.length - decimals);
  let fraction = text.slice(text.length - decimals).slice(0, maxFraction).replace(/0+$/, '');
  return `${negative ? '-' : ''}${whole}${fraction ? `.${fraction}` : ''}`;
}

function getSeedPhrase() {
  return String(process.env.WALLET_SEED_PHRASE || process.env.WALLET_MNEMONIC || '')
    .trim()
    .replace(/\s+/g, ' ');
}

function tronAddressFromPublicKey(compressedPublicKey) {
  const hash = ethers.keccak256(compressedPublicKey).slice(-40);
  const body = Buffer.from(`41${hash}`, 'hex');
  const checksum = crypto
    .createHash('sha256')
    .update(crypto.createHash('sha256').update(body).digest())
    .digest()
    .subarray(0, 4);
  return bs58.encode(Buffer.concat([body, checksum]));
}

function tronAddressHex(address) {
  try {
    return Buffer.from(bs58.decode(address)).toString('hex').slice(0, 42).toLowerCase();
  } catch {
    return '';
  }
}

function deriveState() {
  const phrase = getSeedPhrase();
  if (!phrase) {
    return { configured: false, error: null, coins: {}, seed: null, root: null };
  }
  if (!validateMnemonic(phrase, wordlist)) {
    return {
      configured: false,
      error: 'WALLET_SEED_PHRASE is not a valid BIP39 seed phrase (12 or 24 English words).',
      coins: {},
      seed: null,
      root: null,
    };
  }
  try {
    const seed = mnemonicToSeedSync(phrase);
    const root = HDKey.fromMasterSeed(seed);
    const seedHex = Buffer.from(seed).toString('hex');
    const coins = {};

    coins.ethereum = [];
    for (let index = 0; index < COINS.ethereum.addressCount; index += 1) {
      const path = COINS.ethereum.path(index);
      const wallet = ethers.HDNodeWallet.fromPhrase(phrase, undefined, path);
      coins.ethereum.push({ index, path, address: wallet.address, privateKey: wallet.privateKey });
    }

    coins.bitcoin = [];
    for (let index = 0; index < COINS.bitcoin.addressCount; index += 1) {
      const path = COINS.bitcoin.path(index);
      const child = root.derive(path);
      const address = btc.p2wpkh(child.publicKey, btc.NETWORK).address;
      coins.bitcoin.push({ index, path, address });
    }

    coins.solana = [];
    for (let index = 0; index < COINS.solana.addressCount; index += 1) {
      const path = COINS.solana.path(index);
      const derived = derivePath(path, seedHex);
      const keypair = Keypair.fromSeed(derived.key);
      coins.solana.push({
        index,
        path,
        address: keypair.publicKey.toBase58(),
        keypair,
      });
    }

    coins.tron = [];
    for (let index = 0; index < COINS.tron.addressCount; index += 1) {
      const path = COINS.tron.path(index);
      const wallet = ethers.HDNodeWallet.fromPhrase(phrase, undefined, path);
      coins.tron.push({
        index,
        path,
        address: tronAddressFromPublicKey(wallet.signingKey.compressedPublicKey),
        privateKey: wallet.privateKey,
      });
    }

    return { configured: true, error: null, coins, seed, root };
  } catch (error) {
    console.error('[claude-proxy] Could not derive wallet addresses from the seed phrase.', error?.message || error);
    return {
      configured: false,
      error: 'Could not derive wallet addresses from WALLET_SEED_PHRASE. Check that all 12 or 24 words are correct.',
      coins: {},
      seed: null,
      root: null,
    };
  }
}

let cachedState = null;

function getState() {
  if (!cachedState) cachedState = deriveState();
  return cachedState;
}

export function getWalletStatus() {
  const state = getState();
  return {
    configured: state.configured,
    source: state.configured ? 'seed' : 'static',
    error: state.error || null,
    autoSweep: state.configured && process.env.WALLET_AUTO_SWEEP !== 'false',
  };
}

export function getPaymentAddresses(coinId) {
  const state = getState();
  if (state.error) throw new Error(state.error);
  const config = COINS[coinId];
  if (!config) throw new Error('Unknown coin.');
  if (!state.configured) return [...STATIC_ADDRESSES[coinId]];
  return state.coins[coinId].map((entry) => entry.address);
}

export function isValidTreasuryAddress(coinId, address) {
  const value = String(address || '').trim();
  if (!value) return false;
  if (coinId === 'ethereum') return /^0x[0-9a-fA-F]{40}$/.test(value);
  if (coinId === 'bitcoin') return /^(bc1[a-z0-9]{20,71}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/.test(value);
  if (coinId === 'solana') {
    try {
      new PublicKey(value);
      return value.length >= 32 && value.length <= 44;
    } catch {
      return false;
    }
  }
  if (coinId === 'tron') return /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(value);
  return false;
}

export function getTreasuryAddress(coinId) {
  const config = COINS[coinId];
  if (!config) return '';
  const value = String(process.env[config.treasuryEnv] || '').trim();
  if (!value || !isValidTreasuryAddress(coinId, value)) return '';
  return value;
}

export function autoSweepEnabled() {
  return getWalletStatus().autoSweep;
}

async function getBalanceAtomic(coinId, address) {
  if (coinId === 'ethereum') {
    const hex = await rpcCall(ethRpcUrl(), 'eth_getBalance', [address, 'latest']);
    return BigInt(hex || '0x0');
  }
  if (coinId === 'bitcoin') {
    const data = await fetchJson(`${btcApiBase()}/address/${encodeURIComponent(address)}`);
    const stats = data?.chain_stats || {};
    return BigInt(stats.funded_txo_sum || 0) - BigInt(stats.spent_txo_sum || 0);
  }
  if (coinId === 'solana') {
    const result = await rpcCall(solRpcUrl(), 'getBalance', [address]);
    const value = result && typeof result === 'object' ? result.value : result;
    return BigInt(value || 0);
  }
  if (coinId === 'tron') {
    const data = await fetchJson(`${tronApiBase()}/v1/accounts/${encodeURIComponent(address)}`, {
      headers: tronHeaders(),
    });
    const account = Array.isArray(data?.data) ? data.data[0] : null;
    return BigInt(account?.balance || 0);
  }
  throw new Error('Unknown coin.');
}

function getDerivedEntries(coinId) {
  const state = getState();
  if (state.error) throw new Error(state.error);
  if (!state.configured) return null;
  return state.coins[coinId];
}

async function sweepEthereum(entry, treasury) {
  if (entry.address.toLowerCase() === treasury.toLowerCase()) {
    return { skipped: true, reason: 'The sweep address is the same as the receiving address.' };
  }
  const rpc = ethRpcUrl();
  const balance = BigInt(await rpcCall(rpc, 'eth_getBalance', [entry.address, 'latest']));
  const gasPrice = BigInt(await rpcCall(rpc, 'eth_gasPrice'));
  const gasLimit = 21000n;
  const fee = gasPrice * gasLimit;
  if (balance <= fee) return { skipped: true, reason: 'Balance does not cover the network fee.' };
  const value = balance - fee;
  const nonceHex = await rpcCall(rpc, 'eth_getTransactionCount', [entry.address, 'pending']);
  const chainHex = await rpcCall(rpc, 'eth_chainId');
  const wallet = new ethers.Wallet(entry.privateKey);
  const raw = await wallet.signTransaction({
    type: 0,
    to: treasury,
    value,
    gasPrice,
    gasLimit,
    nonce: Number(BigInt(nonceHex || '0x0')),
    chainId: Number(BigInt(chainHex || '0x1')),
  });
  const txHash = await rpcCall(rpc, 'eth_sendRawTransaction', [raw]);
  if (!txHash) throw new Error('The Ethereum RPC did not return a transaction hash.');
  return { txHash: String(txHash) };
}

async function sweepBitcoin(entry, treasury) {
  if (entry.address === treasury) {
    return { skipped: true, reason: 'The sweep address is the same as the receiving address.' };
  }
  const state = getState();
  const base = btcApiBase();
  const utxosRaw = await fetchJson(`${base}/address/${encodeURIComponent(entry.address)}/utxo`);
  const utxos = (Array.isArray(utxosRaw) ? utxosRaw : []).filter(
    (utxo) =>
      utxo?.txid &&
      Number.isFinite(Number(utxo.vout)) &&
      BigInt(utxo.value || 0) > 0n &&
      utxo?.status?.confirmed !== false,
  );
  if (utxos.length === 0) return { skipped: true, reason: 'No confirmed Bitcoin balance is available to sweep.' };

  let rate = 5;
  try {
    const estimates = await fetchJson(`${base}/fee-estimates`);
    const candidate = Number(estimates?.['2'] ?? estimates?.['3'] ?? estimates?.['1']);
    if (Number.isFinite(candidate) && candidate > 0) rate = Math.min(Math.max(candidate, 1), 200);
  } catch {
    /* Use the fallback fee rate. */
  }

  let total = 0n;
  for (const utxo of utxos) total += BigInt(utxo.value);
  const vsize = Math.ceil(10.5 + 68 * utxos.length + 31 + 2);
  const fee = BigInt(Math.ceil(rate * vsize));
  if (total <= fee + 546n) {
    return { skipped: true, reason: 'Balance does not cover the network fee.' };
  }
  const amount = total - fee;

  const child = state.root.derive(entry.path);
  const payment = btc.p2wpkh(child.publicKey, btc.NETWORK);
  const tx = new btc.Transaction();
  for (const utxo of utxos) {
    tx.addInput({
      ...payment,
      txid: utxo.txid,
      index: Number(utxo.vout),
      witnessUtxo: { script: payment.script, amount: BigInt(utxo.value) },
    });
  }
  tx.addOutputAddress(treasury, amount, btc.NETWORK);
  tx.sign(child.privateKey);
  tx.finalize();

  const res = await fetch(`${base}/tx`, {
    method: 'POST',
    headers: { 'content-type': 'text/plain' },
    body: tx.hex,
    signal: AbortSignal.timeout(15000),
  });
  const text = (await res.text()).trim();
  if (!res.ok) throw new Error(`Bitcoin broadcast failed: ${text.slice(0, 160)}`);
  if (!/^[0-9a-fA-F]{64}$/.test(text)) throw new Error('Bitcoin broadcast returned an unexpected response.');
  return { txHash: text.toLowerCase() };
}

async function sweepSolana(entry, treasury) {
  if (entry.address === treasury) {
    return { skipped: true, reason: 'The sweep address is the same as the receiving address.' };
  }
  let destination;
  try {
    destination = new PublicKey(treasury);
  } catch {
    throw new Error('The Solana sweep address is not valid.');
  }
  const connection = new Connection(solRpcUrl(), 'confirmed');
  const balance = await connection.getBalance(entry.keypair.publicKey);
  const fee = 5000;
  if (balance <= fee) return { skipped: true, reason: 'Balance does not cover the network fee.' };
  const latest = await connection.getLatestBlockhash('confirmed');
  const tx = new Transaction({
    feePayer: entry.keypair.publicKey,
    recentBlockhash: latest.blockhash,
  }).add(
    SystemProgram.transfer({
      fromPubkey: entry.keypair.publicKey,
      toPubkey: destination,
      lamports: balance - fee,
    }),
  );
  tx.sign(entry.keypair);
  const signature = await connection.sendRawTransaction(tx.serialize(), {
    skipPreflight: false,
    maxRetries: 2,
  });
  if (!signature) throw new Error('The Solana RPC did not return a transaction signature.');
  return { txHash: signature };
}

async function sweepTron(entry, treasury) {
  if (entry.address === treasury) {
    return { skipped: true, reason: 'The sweep address is the same as the receiving address.' };
  }
  const base = tronApiBase();
  const headers = { 'content-type': 'application/json', ...tronHeaders() };
  const account = await fetchJson(`${base}/v1/accounts/${encodeURIComponent(entry.address)}`, {
    headers: tronHeaders(),
  });
  const balance = BigInt(account?.data?.[0]?.balance || 0);
  const feeReserve = 500_000n; /* ~0.5 TRX for bandwidth burn. */
  if (balance <= feeReserve) return { skipped: true, reason: 'Balance does not cover the network fee.' };
  const amount = balance - feeReserve;
  const ownerHex = tronAddressHex(entry.address);
  const toHex = tronAddressHex(treasury);
  if (!ownerHex || !toHex) throw new Error('The Tron address is not valid.');

  const created = await fetchJson(`${base}/wallet/createtransaction`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      owner_address: ownerHex,
      to_address: toHex,
      amount: Number(amount),
      visible: false,
    }),
  });
  if (!created?.raw_data_hex) throw new Error('TronGrid did not return a transaction.');
  const digest = crypto.createHash('sha256').update(Buffer.from(created.raw_data_hex, 'hex')).digest();
  const signature = new ethers.SigningKey(entry.privateKey).sign(digest);
  const sigHex = `${signature.r.slice(2)}${signature.s.slice(2)}${signature.yParity ? '1c' : '1b'}`;

  const broadcast = await fetchJson(`${base}/wallet/broadcasttransaction`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ ...created, signature: [sigHex] }),
  });
  if (!broadcast?.result) {
    throw new Error(`TronGrid rejected the sweep: ${String(broadcast?.message || broadcast?.code || 'unknown error').slice(0, 160)}`);
  }
  return { txHash: String(broadcast.txid || created.txID) };
}

const sweepLocks = new Set();

export async function sweepAddress(coinId, index, treasuryOverride = '') {
  const config = COINS[coinId];
  if (!config) throw new Error('Unknown coin.');
  const entries = getDerivedEntries(coinId);
  if (!entries) throw new Error('Wallet seed phrase is not configured. Set WALLET_SEED_PHRASE on the server.');
  const entry = entries[index];
  if (!entry) throw new Error('This wallet address is not part of the configured wallet.');
  const treasury = String(treasuryOverride || getTreasuryAddress(coinId) || '').trim();
  if (!treasury) {
    return {
      skipped: true,
      reason: `Set ${config.treasuryEnv} to a valid ${config.name} address to enable sweeps.`,
    };
  }
  if (!isValidTreasuryAddress(coinId, treasury)) {
    return { skipped: true, reason: `${config.treasuryEnv} is not a valid ${config.name} address.` };
  }
  const lockKey = `${coinId}:${entry.address}`;
  if (sweepLocks.has(lockKey)) {
    return { skipped: true, reason: 'A sweep is already running for this address.' };
  }
  sweepLocks.add(lockKey);
  try {
    if (coinId === 'ethereum') return await sweepEthereum(entry, treasury);
    if (coinId === 'bitcoin') return await sweepBitcoin(entry, treasury);
    if (coinId === 'solana') return await sweepSolana(entry, treasury);
    return await sweepTron(entry, treasury);
  } finally {
    sweepLocks.delete(lockKey);
  }
}

export async function getWalletOverview() {
  const state = getState();
  const coins = [];
  for (const coinId of COIN_IDS) {
    const config = COINS[coinId];
    const entries = state.configured
      ? state.coins[coinId]
      : STATIC_ADDRESSES[coinId].map((address, index) => ({ index, address, path: null }));
    const treasury = getTreasuryAddress(coinId);
    const addresses = [];
    for (const entry of entries) {
      let balanceAtomic = null;
      let error = null;
      try {
        balanceAtomic = (await getBalanceAtomic(coinId, entry.address)).toString();
      } catch (err) {
        error = String(err?.message || err).slice(0, 160);
      }
      addresses.push({
        address: entry.address,
        path: entry.path,
        balanceAtomic,
        balanceDisplay:
          balanceAtomic === null ? null : formatAtomic(BigInt(balanceAtomic), config.decimals, config.displayDecimals),
        error,
      });
    }
    coins.push({
      id: coinId,
      name: config.name,
      symbol: config.symbol,
      network: config.network,
      decimals: config.decimals,
      treasury: treasury || null,
      treasuryEnv: config.treasuryEnv,
      addresses,
    });
  }
  return {
    configured: state.configured,
    source: state.configured ? 'seed' : 'static',
    error: state.error || null,
    autoSweep: state.configured && process.env.WALLET_AUTO_SWEEP !== 'false',
    coins,
  };
}
