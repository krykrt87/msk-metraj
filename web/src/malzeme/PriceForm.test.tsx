// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Item } from '@shared/types';
import { PriceForm } from './PriceForm';

const item = (v: Partial<Item> = {}) => ({ id: 'D.1', unit: 'm²', price: null, ...v }) as Item;

describe('PriceForm', () => {
  it('Türkçe sayıyı ve para birimini gönderir', async () => {
    const submit = vi.fn().mockResolvedValue(undefined);
    render(<PriceForm item={item()} submit={submit} />);
    fireEvent.change(screen.getByLabelText(/Birim fiyat/), { target: { value: '1.250,50' } });
    fireEvent.change(screen.getByLabelText('Para birimi'), { target: { value: 'USD' } });
    fireEvent.click(screen.getByRole('button', { name: 'Fiyatı kaydet' }));
    await waitFor(() => expect(submit).toHaveBeenCalledWith({ itemId: 'D.1', price: { amount: 1250.5, currency: 'USD' } }));
  });

  it('geçersiz sayıda göndermez, var olan fiyat silinebilir', async () => {
    const submit = vi.fn().mockResolvedValue(undefined);
    render(<PriceForm item={item({ price: { amount: 10, currency: 'TL' } })} submit={submit} />);
    fireEvent.change(screen.getByLabelText(/Birim fiyat/), { target: { value: '12.5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Fiyatı kaydet' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('virgül');
    fireEvent.click(screen.getByRole('button', { name: 'Fiyatı sil' }));
    await waitFor(() => expect(submit).toHaveBeenCalledWith({ itemId: 'D.1', price: null }));
    expect(submit).toHaveBeenCalledTimes(1);
  });
});
