import type { AdminApiLimit, ApiKey, Project, Tier } from './types';

export const TIER_LABEL: Record<Tier, string> = {
  free: 'Free tier',
  tier1: 'Paid · Tier 1',
  tier2: 'Paid · Tier 2',
};

export const TIER_SHORT: Record<Tier, string> = {
  free: 'Free',
  tier1: 'Tier 1',
  tier2: 'Tier 2',
};

export const initialProjects: Project[] = [
  {
    id: 'proj-starter',
    name: 'Arc Starter',
    description: 'Default project for prototypes and quick tests.',
    tier: 'free',
    created: '2025-08-22',
    imported: true,
    spend: 0,
  },
  {
    id: 'proj-orbit',
    name: 'Orbit Production',
    description: 'Customer-facing chat, search, and summaries.',
    tier: 'tier2',
    created: '2025-09-02',
    imported: true,
    spend: 41.87,
  },
  {
    id: 'proj-staging',
    name: 'Orbit Staging',
    description: 'Pre-release checks and load tests.',
    tier: 'tier1',
    created: '2025-09-28',
    imported: true,
    spend: 6.42,
  },
  {
    id: 'proj-marketing',
    name: 'Marketing Site',
    description: 'Demos, docs assistant, and landing page copy tools.',
    tier: 'free',
    created: '2026-01-12',
    imported: true,
    spend: 0,
  },
  {
    id: 'proj-research',
    name: 'Research Sandbox',
    description: 'Notebooks and model evaluations.',
    tier: 'free',
    created: '2026-02-20',
    imported: true,
    spend: 0,
  },
  {
    id: 'proj-cloud',
    name: 'Cloud Sandbox',
    description: 'Shared workspace for cloud experiments.',
    tier: 'tier1',
    created: '2025-11-04',
    imported: false,
    spend: 0,
  },
  {
    id: 'proj-internal',
    name: 'Internal Tools',
    description: 'Team automations and admin helpers.',
    tier: 'free',
    created: '2026-03-15',
    imported: false,
    spend: 0,
  },
  {
    id: 'proj-lab',
    name: 'Personal Lab',
    description: 'Side projects and learning notebooks.',
    tier: 'free',
    created: '2026-06-01',
    imported: false,
    spend: 0,
  },
];

export const initialKeys: ApiKey[] = [
  {
    id: 'key-1',
    name: 'Gemini API Key',
    secret: 'AIzaSyD9xK2mQ7vL4nR8tW3yB6cF1hJ5pZ0eUa4f7a',
    projectId: 'proj-starter',
    created: '2025-08-22',
    requests30d: 18420,
    spend: 0,
  },
  {
    id: 'key-2',
    name: 'Production backend',
    secret: 'AIzaSyB4mN8qR2sT6vW9xY3zA7cD1eF5gH0jK2pQ9x',
    projectId: 'proj-orbit',
    created: '2025-09-14',
    requests30d: 148260,
    spend: 31.64,
  },
  {
    id: 'key-3',
    name: 'Staging server',
    secret: 'AIzaSyC7vB3nM9kL5pQ2wE8rT4yU6iO1aS0dF7gH3j',
    projectId: 'proj-staging',
    created: '2025-10-02',
    requests30d: 21840,
    spend: 6.42,
  },
  {
    id: 'key-4',
    name: 'Website chat widget',
    secret: 'AIzaSyE2tY6uI8oP4aS0dF3gH7jK1lZ5xC9vB6nM2q',
    projectId: 'proj-orbit',
    created: '2026-01-18',
    requests30d: 64210,
    spend: 10.23,
  },
  {
    id: 'key-5',
    name: 'Content studio',
    secret: 'AIzaSyF5gH9jK3lZ7xC1vB4nM8qW2eR6tY0uI9oP3a',
    projectId: 'proj-marketing',
    created: '2026-02-03',
    requests30d: 9430,
    spend: 0,
  },
  {
    id: 'key-6',
    name: 'Notebook experiments',
    secret: 'AIzaSyG8jK2lZ6xC0vB5nM9qW3eR7tY1uI4oP8aS2d',
    projectId: 'proj-research',
    created: '2026-03-27',
    requests30d: 5120,
    spend: 0,
  },
  {
    id: 'key-7',
    name: 'Mobile app (beta)',
    secret: 'AIzaSyH1lZ5xC9vB3nM7qW2eR6tY0uI4oP8aS2dF6g',
    projectId: 'proj-staging',
    created: '2026-11-11',
    requests30d: 12890,
    spend: 0,
  },
];

export const KEY_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

export const usageModels = [
  { model: 'Gemini 4 Hydrogen', requests: 118420, input: '18.4M', output: '2.1M', cost: '$38.12', share: 42 },
  { model: 'Gemini 3.8 Flash', requests: 96410, input: '12.8M', output: '3.6M', cost: '$14.26', share: 34 },
  { model: 'Gemini 2.5 Pro', requests: 38940, input: '6.2M', output: '0.9M', cost: '$9.84', share: 14 },
  { model: 'Gemini 3.8 Flash Lite', requests: 24180, input: '3.1M', output: '0.8M', cost: '$2.18', share: 8 },
  { model: 'Text Embedding 004', requests: 14230, input: '1.4M', output: '—', cost: '$0.21', share: 2 },
];

export const rateLimits = [
  { model: 'Gemini 4 Hydrogen', rpm: 68, rpmLimit: 100, tpm: 71, rpd: 42, status: 'Healthy' },
  { model: 'Gemini 3.8 Flash', rpm: 54, rpmLimit: 200, tpm: 46, rpd: 31, status: 'Healthy' },
  { model: 'Gemini 2.5 Pro', rpm: 22, rpmLimit: 50, tpm: 38, rpd: 48, status: 'Healthy' },
  { model: 'Gemini 3.8 Flash Lite', rpm: 12, rpmLimit: 300, tpm: 8, rpd: 14, status: 'Healthy' },
  { model: 'Text Embedding 004', rpm: 96, rpmLimit: 100, tpm: 84, rpd: 57, status: 'Near limit' },
];

export const requestLogs = [
  { id: 'req_8f2a91', time: 'Today, 14:32:08', model: 'Gemini 4 Hydrogen', key: 'Production backend', status: 200, latency: 642, tokens: '1,284' },
  { id: 'req_7c1b60', time: 'Today, 14:31:44', model: 'Gemini 3.8 Flash', key: 'Website chat widget', status: 200, latency: 318, tokens: '642' },
  { id: 'req_6a0e52', time: 'Today, 14:30:19', model: 'Gemini 3.8 Flash', key: 'Production backend', status: 429, latency: 41, tokens: '0' },
  { id: 'req_59d417', time: 'Today, 14:29:57', model: 'Gemini 4 Hydrogen', key: 'Production backend', status: 200, latency: 884, tokens: '2,102' },
  { id: 'req_48c306', time: 'Today, 14:28:12', model: 'Gemini 2.5 Pro', key: 'Mobile app (beta)', status: 200, latency: 1024, tokens: '1,730' },
  { id: 'req_37b204', time: 'Today, 14:27:36', model: 'Gemini 3.8 Flash Lite', key: 'Website chat widget', status: 200, latency: 212, tokens: '418' },
  { id: 'req_26a198', time: 'Today, 14:26:05', model: 'Gemini 4 Hydrogen', key: 'Content studio', status: 200, latency: 705, tokens: '986' },
  { id: 'req_159083', time: 'Today, 14:25:41', model: 'Text Embedding 004', key: 'Notebook experiments', status: 200, latency: 96, tokens: '512' },
];

export const SPARK_VALUES = [34, 42, 38, 55, 48, 62, 58, 71, 65, 80, 74, 88, 82, 94];

const OWNERS = {
  priya: { name: 'Priya Nair', email: 'priya.nair@arcstudio.dev' },
  marcus: { name: 'Marcus Chen', email: 'marcus.chen@arcstudio.dev' },
  daniel: { name: 'Daniel Okafor', email: 'daniel.okafor@arcstudio.dev' },
  sofia: { name: 'Sofia Alvarez', email: 'sofia.alvarez@arcstudio.dev' },
};

const PRIYA_APIS = ['Gemini 4 Hydrogen', 'Gemini 2.5 Pro', 'Text Embedding 004'];
const MARCUS_APIS = ['Gemini 3.8 Flash', 'Gemini 3.8 Flash Lite'];
const DANIEL_APIS = ['Vision Preview', 'Audio Preview', 'Live API'];
const SOFIA_APIS = ['Fine-tuning API'];

export const adminApiLimits: AdminApiLimit[] = [
  {
    id: 'lim-1',
    api: 'Gemini 4 Hydrogen',
    usage: 184200,
    limit: 250000,
    owner: OWNERS.priya,
    ownedApis: PRIYA_APIS,
    status: 'SUCCESS',
  },
  {
    id: 'lim-2',
    api: 'Gemini 3.8 Flash',
    usage: 96410,
    limit: 200000,
    owner: OWNERS.marcus,
    ownedApis: MARCUS_APIS,
    status: 'SUCCESS',
  },
  {
    id: 'lim-3',
    api: 'Gemini 2.5 Pro',
    usage: 38940,
    limit: 60000,
    owner: OWNERS.priya,
    ownedApis: PRIYA_APIS,
    status: 'PENDING',
  },
  {
    id: 'lim-4',
    api: 'Gemini 3.8 Flash Lite',
    usage: 24180,
    limit: 300000,
    owner: OWNERS.marcus,
    ownedApis: MARCUS_APIS,
    status: 'SUCCESS',
  },
  {
    id: 'lim-5',
    api: 'Text Embedding 004',
    usage: 9920,
    limit: 10000,
    owner: OWNERS.priya,
    ownedApis: PRIYA_APIS,
    status: 'SUCCESS',
  },
  {
    id: 'lim-6',
    api: 'Vision Preview',
    usage: 1840,
    limit: 50000,
    owner: OWNERS.daniel,
    ownedApis: DANIEL_APIS,
    status: 'PENDING',
  },
  {
    id: 'lim-7',
    api: 'Fine-tuning API',
    usage: 0,
    limit: 2000,
    owner: OWNERS.sofia,
    ownedApis: SOFIA_APIS,
    status: 'PENDING',
  },
];
