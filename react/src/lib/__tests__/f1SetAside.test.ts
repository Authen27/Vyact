import { describe, it, expect } from 'vitest';
import { mapCloudRow, accountToRow, assetToRow } from '../supabaseAdapter';
import type { Account, Asset } from '../../types';

// F1 (v10.155.0) — "money set aside". set_aside is nullable: true = set aside, false = everyday, null = never asked.
// The mapper omits the key when the database row lacks the column (Lane B lags prod: PGRST204).

const accountRow = (extra: Record<string, unknown> = {}) => ({
  id: 'a1', household_id: 'h1', asset_id: null, kind: 'bank', name: 'Rainy day', currency: 'GBP',
  is_default: false, is_archived: false, opening_balance: 100, ...extra,
});
const assetRow = (extra: Record<string, unknown> = {}) => ({
  id: 's1', household_id: 'h1', type: 'cash', name: 'Emergency fund', value: 500, currency: 'GBP',
  liquidity: 'liquid', note: null, last_updated: null, updated_at: '2026-12-21T00:00:00Z', deleted_at: null, ...extra,
});

describe('F1 set_aside mappers', () => {
  it('F1-MAP-001: account row set_aside maps true / false / null', () => {
    expect((mapCloudRow('accounts', accountRow({ set_aside: true })) as Account).setAside).toBe(true);
    expect((mapCloudRow('accounts', accountRow({ set_aside: false })) as Account).setAside).toBe(false);
    expect((mapCloudRow('accounts', accountRow({ set_aside: null })) as Account).setAside).toBeNull();
  });

  it('F1-MAP-002: an account row without the column has no setAside property', () => {
    const acc = mapCloudRow('accounts', accountRow()) as Account;
    expect('setAside' in acc).toBe(false);
  });

  it('F1-MAP-003: account toRow writes set_aside only when mentioned', () => {
    const base: Partial<Account> = { id: 'a1', kind: 'bank', name: 'Rainy day', currency: 'GBP' };
    expect(accountToRow({ ...base, setAside: true }, 'h1').set_aside).toBe(true);
    expect(accountToRow({ ...base, setAside: false }, 'h1').set_aside).toBe(false);
    expect(accountToRow({ ...base, setAside: null }, 'h1').set_aside).toBeNull();
    expect('set_aside' in accountToRow(base, 'h1')).toBe(false);
  });

  it('F1-MAP-004: the same three cases for assets', () => {
    expect((mapCloudRow('assets', assetRow({ set_aside: true })) as Asset).setAside).toBe(true);
    expect((mapCloudRow('assets', assetRow({ set_aside: false })) as Asset).setAside).toBe(false);
    expect((mapCloudRow('assets', assetRow({ set_aside: null })) as Asset).setAside).toBeNull();
    expect('setAside' in (mapCloudRow('assets', assetRow()) as Asset)).toBe(false);

    const base: Partial<Asset> = { id: 's1', type: 'cash', name: 'Emergency fund', value: 500, currency: 'GBP', liquidity: 'liquid' };
    expect(assetToRow({ ...base, setAside: true }, 'h1').set_aside).toBe(true);
    expect(assetToRow({ ...base, setAside: null }, 'h1').set_aside).toBeNull();
    expect('set_aside' in assetToRow(base, 'h1')).toBe(false);
  });
});
