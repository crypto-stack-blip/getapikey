import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, Loader2, Plus, Search } from 'lucide-react';
import {
  detectProvider,
  KeyCheckError,
  SUPPORTED_TYPES,
  verifyApiKey,
  type KeyCheckResult,
  type ProviderInfo,
} from '../lib/keyVerifier';
import type { AdminKeyRecord } from '../types';
import { claudeModelLabel } from '../utils';
import { Modal } from './Modals';

export function AdminAddKeyModal({
  existingSecrets,
  onClose,
  onAdd,
}: {
  existingSecrets: string[];
  onClose: () => void;
  onAdd: (record: AdminKeyRecord) => Promise<void> | void;
}) {
  const [value, setValue] = useState('');
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<KeyCheckResult | null>(null);
  const [error, setError] = useState('');

  const key = value.trim();
  const detected = useMemo<ProviderInfo | null>(() => (key ? detectProvider(key) : null), [key]);
  const duplicate = key.length > 0 && existingSecrets.includes(key);
  const canCheck = key.length > 0 && !checking && !saving;
  const canAdd = !!result && !checking && !duplicate && !saving;

  const runCheck = async () => {
    if (!key || checking) return;
    setError('');
    setResult(null);
    if (duplicate) {
      setError('This key is already in the list.');
      return;
    }
    setChecking(true);
    try {
      const outcome = await verifyApiKey(key);
      setResult(outcome);
    } catch (err) {
      setError(err instanceof KeyCheckError ? err.message : 'The key check failed. Try again.');
    } finally {
      setChecking(false);
    }
  };

  const add = async () => {
    if (!result || duplicate || saving) return;
    setSaving(true);
    setError('');
    try {
      await onAdd({
        id: `adm-${Date.now().toString(36)}`,
        provider: result.provider.id,
        providerName: result.provider.name,
        secret: key,
        keyMask: result.keyMask,
        accountLabel: result.accountLabel,
        modelCount: result.modelCount,
        models: result.models,
        limits: result.limits,
        checkedAt: result.checkedAt,
        status: 'SUCCESS',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The key could not be saved. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Add API key"
      subtitle="The system finds the key type, checks that the key works, and reads its usage limits."
      onClose={onClose}
      size="md"
      className="add-key-modal"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => void runCheck()} disabled={!canCheck}>
            {checking ? <Loader2 size={16} className="spin" /> : <Search size={16} />}
            {checking ? 'Checking…' : 'Check key'}
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void add()} disabled={!canAdd}>
            {saving ? <Loader2 size={16} className="spin" /> : <Plus size={16} />}
            {saving ? 'Saving…' : 'Add key'}
          </button>
        </>
      }
    >
      <div className="form">
        <div className="field">
          <label htmlFor="admin-api-key">API key</label>
          <input
            id="admin-api-key"
            className={`text-input admin-key-input${error ? ' has-error' : ''}`}
            type="text"
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              setResult(null);
              setError('');
            }}
            placeholder="Paste the real API key"
            autoComplete="off"
            spellCheck={false}
            autoFocus
          />
          {key ? (
            <span className="field-hint">
              {detected ? (
                <>
                  Detected type: <strong>{detected.name}</strong>
                </>
              ) : (
                `Type not recognized. Supported keys: ${SUPPORTED_TYPES}`
              )}
            </span>
          ) : (
            <span className="field-hint">
              Supported: Claude, OpenAI, Anthropic, OpenRouter, Groq, and xAI keys.
            </span>
          )}
        </div>

        {checking && (
          <div className="key-check-progress" role="status">
            <Loader2 size={16} className="spin" />
            <span>Contacting {detected?.name ?? 'the provider'}…</span>
          </div>
        )}

        {error && (
          <p className="form-error" role="alert">
            <AlertTriangle size={14} />
            {error}
          </p>
        )}

        {duplicate && !error && (
          <p className="form-error" role="alert">
            <AlertTriangle size={14} />
            This key is already in the list.
          </p>
        )}

        {result && (
          <div className="key-check-result" aria-live="polite">
            <div className="key-check-row is-ok">
              <span className="key-check-icon">
                <CheckCircle2 size={16} />
              </span>
              <div>
                <strong>Type: {result.provider.name}</strong>
                <span>Identified from the key format ({result.keyMask}).</span>
              </div>
            </div>

            <div className="key-check-row is-ok">
              <span className="key-check-icon">
                <CheckCircle2 size={16} />
              </span>
              <div>
                <strong>Valid for use</strong>
                <span>
                  {result.modelCount > 0
                    ? `The provider accepted the key. ${result.modelCount} models are available.`
                    : 'The provider accepted the key.'}
                </span>
                {result.models.length > 0 && (
                  <ul className="api-chip-list key-check-models">
                    {result.models.slice(0, 8).map((model) => (
                      <li className="api-chip" key={model}>
                        {claudeModelLabel(model)}
                      </li>
                    ))}
                    {result.modelCount > 8 && <li className="api-chip">+{result.modelCount - 8} more</li>}
                  </ul>
                )}
              </div>
            </div>

            <div className={`key-check-row ${result.limits.reported ? 'is-ok' : 'is-warn'}`}>
              <span className="key-check-icon">
                {result.limits.reported ? <CheckCircle2 size={16} /> : <Info size={16} />}
              </span>
              <div>
                <strong>Usage limits: {result.limits.summary}</strong>
                <dl className="key-check-limits">
                  {result.limits.details.map((detail) => (
                    <div key={detail.label}>
                      <dt>{detail.label}</dt>
                      <dd>{detail.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </div>
        )}

        <p className="modal-note">
          The key goes only to its own provider for the check. It is kept in this browser so the admin
          page can use it again later.
        </p>
      </div>
    </Modal>
  );
}
