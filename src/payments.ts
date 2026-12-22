export interface PayPlan {
  id: string;
  name: string;
  price: number;
  blurb: string;
  features: string[];
}

export interface CryptoMethod {
  id: 'ethereum' | 'bitcoin' | 'solana' | 'tron';
  name: string;
  symbol: string;
  network: string;
  addresses: string[];
}

export const PAY_PLANS: PayPlan[] = [
  {
    id: 'starter',
    name: 'Starter',
    price: 15.99,
    blurb: 'For small projects and first tests.',
    features: ['All Claude 5.6 models', 'Standard rate limits', 'Email support'],
  },
  {
    id: 'pro',
    name: 'Pro',
    price: 31.99,
    blurb: 'For growing apps and daily use.',
    features: ['All Claude 5.6 models', 'Higher rate limits', 'Priority support'],
  },
  {
    id: 'max',
    name: 'Max',
    price: 99.99,
    blurb: 'For teams with heavy traffic.',
    features: ['All Claude 5.6 models', 'High rate limits', 'Priority support'],
  },
  {
    id: 'ultra',
    name: 'ULTRA',
    price: 199.99,
    blurb: 'The top tier for large workloads.',
    features: ['All Claude 5.6 models', 'Maximum rate limits', 'Dedicated support'],
  },
];

export const CRYPTO_METHODS: CryptoMethod[] = [
  {
    id: 'ethereum',
    name: 'Ethereum',
    symbol: 'ETH',
    network: 'Ethereum',
    addresses: [
      '0x02394268670a64Bae101c13967Ee433ECbAD2F29',
      '0xc27a3b7b282a438096b4307fdb1543ca6c6a6281',
    ],
  },
  {
    id: 'bitcoin',
    name: 'Bitcoin',
    symbol: 'BTC',
    network: 'Bitcoin',
    addresses: [
      'bc1qp8h9r0ttauemx67ww9nt880t67yn95c4h85ezc',
      'bc1qdkwcl562vq3y47633d9qadhq5tmz20fa9x7xe9',
    ],
  },
  {
    id: 'solana',
    name: 'Solana',
    symbol: 'SOL',
    network: 'Solana',
    addresses: [
      'oU4Jb4UXn3xPYyjFmrnPNhMFFyWL3b3rnwR2K95ekpR',
      'E1zRKEzxub6UsCotEiUsKyNwxaBpNHA3aSAMaTjxuS7J',
    ],
  },
  {
    id: 'tron',
    name: 'Tron',
    symbol: 'TRX',
    network: 'Tron',
    addresses: ['TCX16mP671fvdEszbZ1zdMr9tSzx4rFQz1'],
  },
];

const ADDRESS_TURN_PREFIX = 'claude.pay.address.';

/**
 * Pick the address for the next display. Each method alternates between its
 * addresses: the first display picks one at random, then every later display
 * shows the other one.
 */
export function nextAddressIndex(coin: string, count: number): number {
  if (count <= 1) return 0;
  const key = `${ADDRESS_TURN_PREFIX}${coin}`;
  try {
    const stored = window.localStorage.getItem(key);
    let index: number;
    if (stored === null) {
      const random = new Uint32Array(1);
      window.crypto.getRandomValues(random);
      index = random[0] % count;
    } else {
      const previous = Number(stored);
      index = (Number.isFinite(previous) ? previous + 1 : 0) % count;
    }
    window.localStorage.setItem(key, String(index));
    return index;
  } catch {
    const random = new Uint32Array(1);
    window.crypto.getRandomValues(random);
    return random[0] % count;
  }
}
