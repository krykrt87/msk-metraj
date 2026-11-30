import { Fragment, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { can } from '@shared/access';
import { formatTr } from '@shared/number';
import { CURRENCIES, type Item, type UserProfile } from '@shared/types';
import { api } from '../data/api';
import { useDiscipline, useItems, useRooms } from '../data/hooks';
import { itemRooms } from '../mahal/roomItems';
import { filterItems, isUnmeasurable } from '../metraj/filter';
import { Specs } from '../metraj/Specs';
import { StatusIcon } from '../metraj/StatusIcon';
import { PriceForm } from './PriceForm';

type Show = 'hepsi' | 'eksik' | 'tam' | 'kesin_degil';
type Sort = 'desc' | 'asc' | null;
const NEXT_SORT: Record<string, Sort> = { null: 'desc', desc: 'asc', asc: null };

/** Malzeme = özellik listesi tanımlı metraj kalemi (alan/uzunluk gibi yardımcı ölçüler hariç). */
export const isMaterial = (i: Item) => !i.cancelled && (i.specs?.length ?? 0) > 0;
// shortcut: teras kalemleri poz ile seçilir (B.3 teras çatı ve dizilim katmanları, B.8 teras parapetleri, B.11 çatı süzgeçleri); yeni teras kalemi gelirse buraya eklenmeli
const TERRACE = /^B\.(3|8|11)(\.|$)/;
/** Malzeme adı; teras kalemlerinde adında "teras" geçmiyorsa sonuna "(Teras)" eklenir. */
export const materialName = (i: Pick<Item, 'poz' | 'name'>) => (TERRACE.test(i.poz) && !/teras/i.test(i.name) ? `${i.name} (Teras)` : i.name);
/** Tutar = miktar × birim fiyat; fiyat ya da miktar yoksa null. */
export const totalOf = (i: Item) => (i.price && i.value !== null ? i.price.amount * i.value : null);
const missingOf = (i: Item) => (i.specs ?? []).filter((s) => !s.value).length;

export function MalzemePage({ profile }: { profile: UserProfile }) {
  const items = useItems();
  const disc = useDiscipline();
  const rooms = useRooms();
  const [text, setText] = useState('');
  const [group, setGroup] = useState('');
  const [show, setShow] = useState<Show>('hepsi');
  const [open, setOpen] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>(null);
  const [busy, setBusy] = useState(false);
  const [xlsError, setXlsError] = useState<string | null>(null);

  const materials = useMemo(() => items.data.filter(isMaterial), [items.data]);
  const roomsOf = useMemo(() => itemRooms(materials, rooms.data), [materials, rooms.data]);
  const shown = useMemo(() => {
    // arama ekranda görünen adda yapılır ("(Teras)" eki dahil)
    const hits = new Set(filterItems(materials.map((i) => ({ ...i, name: materialName(i) })), { text, group: group || undefined }).map((i) => i.id));
    const list = materials.filter((i) => hits.has(i.id)).filter((i) =>
      show === 'eksik' ? missingOf(i) > 0 : show === 'tam' ? missingOf(i) === 0 : show === 'kesin_degil' ? i.status !== 'kesinlesti' : true,
    );
    if (!sort) return list;
    const dir = sort === 'desc' ? -1 : 1;
    // miktarı olmayanlar (ölçülemedi) yönden bağımsız hep sonda
    return [...list].sort((a, b) => (a.value === null ? 1 : b.value === null ? -1 : dir * (a.value - b.value)));
  }, [materials, text, group, show, sort]);
  const finalized = materials.filter((i) => i.status === 'kesinlesti').length;
  const complete = materials.filter((i) => missingOf(i) === 0).length;
  const missingTotal = materials.reduce((n, i) => n + missingOf(i), 0);
  const priced = materials.filter((i) => i.price).length;
  const sums = CURRENCIES.map((c) => ({ c, v: shown.reduce((s, i) => s + (i.price?.currency === c ? (totalOf(i) ?? 0) : 0), 0) })).filter((x) => x.v > 0);
  const groups = (disc.data?.groups ?? []).filter((g) => materials.some((i) => i.group === g.key));

  // Ekranda görünen liste (süzgeç + sıralama) indirilir; workbook dinamik: exceljs ve döngüsel içe aktarma ilk tıklamaya kalır
  const download = async () => {
    setBusy(true);
    setXlsError(null);
    try {
      const { buildWorkbook, downloadWorkbook, stamp } = await import('../excel/workbook');
      const wb = await buildWorkbook({ items: shown, rooms: rooms.data, findings: [] }, ['malzeme']);
      await downloadWorkbook(wb, `MSK_Malzeme_${stamp()}.xlsx`);
    } catch (e) {
      setXlsError((e as Error).message || 'Excel üretilemedi.');
    } finally {
      setBusy(false);
    }
  };

  if (items.error) return <p className="center-note">Veri okunamadı: {items.error.message}</p>;
  if (items.loading) return <p className="center-note">Yükleniyor…</p>;
  return (
    <section className="malzeme">
      <header className="malzeme-head">
        <h1>Malzeme Listesi</h1>
        <dl className="malzeme-stats">
          <div>
            <dt>Malzeme</dt>
            <dd>{materials.length}</dd>
          </div>
          <div>
            <dt>Metrajı kesin</dt>
            <dd>
              {finalized} / {materials.length}
            </dd>
          </div>
          <div>
            <dt>Özellikleri tam</dt>
            <dd>
              {complete} / {materials.length}
            </dd>
          </div>
          <div className={missingTotal ? 'warn' : undefined}>
            <dt>Tanımlanacak özellik</dt>
            <dd>{missingTotal}</dd>
          </div>
          <div>
            <dt>Fiyatı girilen</dt>
            <dd>
              {priced} / {materials.length}
            </dd>
          </div>
          <div>
            <dt>Toplam tutar (görünen)</dt>
            <dd>{sums.length ? sums.map((x) => `${formatTr(x.v)} ${x.c}`).join(' + ') : '—'}</dd>
          </div>
        </dl>
      </header>
      <div className="malzeme-filters">
        <input type="search" placeholder="Poz, malzeme veya kod ara" aria-label="Ara" value={text} onChange={(e) => setText(e.target.value)} />
        <select aria-label="Grup" value={group} onChange={(e) => setGroup(e.target.value)}>
          <option value="">Tüm gruplar</option>
          {groups.map((g) => (
            <option key={g.key} value={g.key}>
              {g.key}. {g.title}
            </option>
          ))}
        </select>
        <select aria-label="Göster" value={show} onChange={(e) => setShow(e.target.value as Show)}>
          <option value="hepsi">Tüm malzemeler</option>
          <option value="eksik">Özelliği eksik olanlar</option>
          <option value="tam">Özellikleri tam olanlar</option>
          <option value="kesin_degil">Metrajı kesinleşmemiş</option>
        </select>
        <span className="count">
          {shown.length} / {materials.length}
        </span>
        <button type="button" className="btn" disabled={busy || shown.length === 0} onClick={download} title="Görünen listeyi (süzgeç ve sıralamayla) Excel olarak indirir">
          {busy ? 'Hazırlanıyor…' : 'Excel indir'}
        </button>
      </div>
      {xlsError && (
        <p className="form-error" role="alert">
          {xlsError}
        </p>
      )}
      <table className="data malzeme-table">
        <thead>
          <tr>
            <th>Poz</th>
            <th>Malzeme</th>
            <th className="col-code">Proje kodu</th>
            <th className="num" aria-sort={sort === 'desc' ? 'descending' : sort === 'asc' ? 'ascending' : undefined}>
              <button type="button" className="th-sort" onClick={() => setSort(NEXT_SORT[String(sort)])} title="Miktara göre sırala (büyükten küçüğe / küçükten büyüğe / kapalı)">
                Miktar {sort === 'desc' ? '▼' : sort === 'asc' ? '▲' : '↕'}
              </button>
            </th>
            <th className="num">Birim fiyat</th>
            <th className="num">Tutar</th>
            <th>Mahal</th>
            <th>Metraj</th>
            <th>Özellikler</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((i) => {
            const missing = missingOf(i);
            const total = i.specs?.length ?? 0;
            const isOpen = open === i.id;
            const where = roomsOf.get(i.id) ?? [];
            return (
              <Fragment key={i.id}>
                <tr className={`mrow${isOpen ? ' open' : ''}`} onClick={() => setOpen(isOpen ? null : i.id)}>
                  <td className="mono">{i.poz}</td>
                  <td>
                    {/* tıklama satıra kabarır; düğme klavye ve ekran okuyucu için */}
                    <button type="button" className="mrow-btn" aria-expanded={isOpen}>
                      <span className="caret" aria-hidden="true">
                        {isOpen ? '▾' : '▸'}
                      </span>
                      {materialName(i)}
                    </button>
                  </td>
                  <td className="col-code">{i.code ?? '—'}</td>
                  <td className="num">{isUnmeasurable(i) ? <span className="qty-none-sm">ölçülemedi</span> : `${formatTr(i.value, i.unit)} ${i.unit}`}</td>
                  <td className="num">{i.price ? `${formatTr(i.price.amount)} ${i.price.currency}` : '—'}</td>
                  <td className="num">{totalOf(i) === null ? '—' : `${formatTr(totalOf(i))} ${i.price!.currency}`}</td>
                  <td className="col-rooms" title={where.join(', ')}>
                    {where.length > 4 ? `${where.slice(0, 4).join(', ')} +${where.length - 4}` : where.join(', ') || '—'}
                  </td>
                  <td>
                    <StatusIcon item={i} />
                  </td>
                  <td>
                    {missing ? (
                      <span className="spec-badge warn" title={`${total} özellikten ${missing} tanesi tanımlanmalı`}>
                        {missing} eksik / {total}
                      </span>
                    ) : (
                      <span className="spec-badge ok" title="Tüm özellikler tanımlı">
                        Tam ({total})
                      </span>
                    )}
                  </td>
                </tr>
                {isOpen && (
                  <tr className="mrow-detail">
                    <td colSpan={9}>
                      <PriceForm key={`fiyat-${i.id}`} item={i} submit={api.setItemPrice} />
                      <Specs key={i.id} item={i} editable={can(profile, 'edit') && i.status !== 'kesinlesti'} submit={api.updateItemInfo} />
                      <Link className="mrow-link" to={`/?kalem=${encodeURIComponent(i.id)}`}>
                        Metrajda aç →
                      </Link>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      {shown.length === 0 && <p className="hint pad">Süzgece uyan malzeme yok.</p>}
    </section>
  );
}
