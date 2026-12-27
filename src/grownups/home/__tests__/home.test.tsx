import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { HOUSEHOLD_ID } from '../../../data/DataStore';
import { createSyncStore } from '../../../data/sync/adapter';
import type { SyncDataStore } from '../../../data/sync/types';
import { DueStamp } from '../../../library/DueStamp';
import { sortActiveLoans } from '../../helpers';
import { LoanSlip } from '../../loans/LoanSlip';
import { dayPart, loadHome } from '../homeData';

const A = '9780000000002';
const B = '9780000000019';
const DB = 'home-test';
let store: SyncDataStore | null = null;
afterEach(async () => {
  await store?.close();
  indexedDB.deleteDatabase(DB);
});

async function household() {
  store = await createSyncStore(DB);
  await store.getCurrentHousehold();
  const child = await store.createReader({ household_id: HOUSEHOLD_ID, display_name: 'Pip', avatar: '🦊' });
  const mum = await store.createReader({ household_id: HOUSEHOLD_ID, display_name: 'Mum', avatar: '🦉', kind: 'grown_up' });
  for (const [isbn, title] of [[A, 'Moth Post'], [B, 'Small Engines']]) {
    await store.putBook({ isbn, title, authors: [], cover_url: null, source: 'manual' });
    await store.addHomeItem(HOUSEHOLD_ID, isbn);
  }
  await store.markRead(child.id, A, undefined, { status: 'pending' });
  await store.markRead(mum.id, B);
  const late = await store.createLoan({ household_id: HOUSEHOLD_ID, reader_id: child.id, isbn: B, due_date: '2026-12-01' });
  const later = await store.createLoan({ household_id: HOUSEHOLD_ID, reader_id: mum.id, isbn: A, due_date: '2027-01-20' });
  const back = await store.createLoan({ household_id: HOUSEHOLD_ID, reader_id: mum.id, isbn: B, due_date: '2026-11-01' });
  await store.returnLoan(back.id);
  return { store, child, mum, late, later };
}

describe('the grown-ups’ Home', () => {
  it('gathers everyone’s loans still out, the reads to check and the newest books', async () => {
    const { store: s, late, later } = await household();
    const home = await loadHome(s, HOUSEHOLD_ID);
    expect(sortActiveLoans(home.loans.active, '2026-12-27').map((l) => l.id)).toEqual([late.id, later.id]);
    expect(home.toCheck).toMatchObject({ count: 1, perReader: [{ name: 'Pip', count: 1 }] });
    expect(home.toCheck.books.map((b) => b.title)).toEqual(['Moth Post']);
    expect(home.homeCount).toBe(2);
    expect(home.newest).toHaveLength(2);
    expect(home.readers.find((r) => r.reader.kind === 'grown_up')?.booksRead).toBe(1);
  });

  it('greets by the hour', () => {
    expect([3, 4, 11, 12, 16, 17, 23].map(dayPart)).toEqual(['evening', 'morning', 'morning', 'afternoon', 'afternoon', 'evening', 'evening']);
  });
});

describe('the date slip', () => {
  it('shows Renewed and Returned on an overdue line of any reader, and on a tap for the rest; always in Loans', async () => {
    const { store: s, late, later } = await household();
    const { loans: data } = await loadHome(s, HOUSEHOLD_ID);
    const nothing = () => undefined;
    const slip = (alwaysOpen: boolean) =>
      renderToStaticMarkup(<LoanSlip data={data} loans={[late, later]} today="2026-12-27" busy={new Set()} onRenew={nothing} onReturn={nothing} alwaysOpen={alwaysOpen} />);
    expect(slip(false).match(/aria-label="Returned /g)).toHaveLength(1);
    expect(slip(false)).toContain('aria-label="Returned Small Engines"');
    expect(slip(false)).toContain('aria-expanded="false"');
    expect(slip(true).match(/aria-label="Renewed /g)).toHaveLength(2);
  });

  it('says overdue in words, not only in red', () => {
    expect(renderToStaticMarkup(<DueStamp due="2026-12-01" today="2026-12-27" />)).toMatch(/due-stamp--overdue.*visually-hidden.*Overdue/);
  });
});
