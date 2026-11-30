import { useState, type FormEvent } from 'react';
import { formatTr, parseTrNumber } from '@shared/number';
import { CURRENCIES, type Currency, type Item, type Price } from '@shared/types';

type Submit = (input: { itemId: string; price: Price | null }) => Promise<unknown>;

/** Birim fiyat girişi: projeyi gören her rol girer; metraj miktarını etkilemez. */
export function PriceForm({ item, submit }: { item: Item; submit: Submit }) {
  const [amount, setAmount] = useState(item.price ? formatTr(item.price.amount) : '');
  const [currency, setCurrency] = useState<Currency>(item.price?.currency ?? 'TL');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(price: Price | null) {
    setBusy(true);
    setError(null);
    try {
      await submit({ itemId: item.id, price });
      if (!price) setAmount('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function onSubmit(e: FormEvent) {
    e.preventDefault();
    let value: number;
    try {
      value = parseTrNumber(amount);
    } catch (err) {
      return setError((err as Error).message);
    }
    if (value < 0) return setError('Fiyat negatif olamaz.');
    void save({ amount: value, currency });
  }

  return (
    <form className="price-form" onSubmit={onSubmit}>
      <label>
        Birim fiyat (1 {item.unit})
        <input inputMode="decimal" value={amount} placeholder="Ör. 1.250,00" onChange={(e) => setAmount(e.target.value)} />
      </label>
      <select aria-label="Para birimi" value={currency} onChange={(e) => setCurrency(e.target.value as Currency)}>
        {CURRENCIES.map((c) => (
          <option key={c}>{c}</option>
        ))}
      </select>
      <button type="submit" className="btn primary" disabled={busy || !amount.trim()}>
        {busy ? 'Kaydediliyor…' : 'Fiyatı kaydet'}
      </button>
      {item.price && (
        <button type="button" className="btn ghost" disabled={busy} onClick={() => void save(null)}>
          Fiyatı sil
        </button>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
