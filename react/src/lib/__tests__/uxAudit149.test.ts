// v10.149.0 — the 10 Dec 2026 interaction-design audit (vyact-plan-and-interaction-audit-2026-12-10.md, Part 2).
// Each block names the finding it pins.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UNDO_MS, deferCommit, deferredCount, flushDeferred } from '../undoable';

const src = (p: string) => readFileSync(resolve(__dirname, '..', '..', p), 'utf8');

describe('Finding 1 · Undo instead of asking, for list deletes', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('UXA149-UNDO-001 · a held delete writes nothing until Undo\'s time is up, and Undo cancels it', async () => {
    vi.useFakeTimers();
    const commit = vi.fn();
    const undone = vi.fn();
    let undo: (() => void) | undefined;
    const toast = (_t: string, _k?: string, action?: { label: string; run: () => void }) => { undo = action?.run; };
    deferCommit(toast, 'Rent schedule deleted', commit, undone);
    expect(commit).not.toHaveBeenCalled();
    undo!();
    await vi.advanceTimersByTimeAsync(UNDO_MS + 10);
    expect(commit).not.toHaveBeenCalled();
    expect(undone).toHaveBeenCalledTimes(1);
    expect(deferredCount()).toBe(0);

    deferCommit(toast, 'Groceries budget deleted', commit);
    await vi.advanceTimersByTimeAsync(UNDO_MS + 10);
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it('UXA149-UNDO-002 · leaving the page commits a held delete at once', async () => {
    const commit = vi.fn();
    deferCommit(() => {}, 'View deleted', commit);
    await flushDeferred();
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it('UXA149-UNDO-003 · Budgets, Recurring and saved views hold the delete; forms and households still ask', () => {
    const hook = src('lib/useHeldRemovals.ts');
    expect(hook).toMatch(/deferCommit\(toast, text, async \(\) => \{/);
    expect(hook).toMatch(/show\(id\);\s*toast\(`Could not delete: /);   // a failed commit brings the item back
    expect(src('pages/Budgets.tsx')).toMatch(/hold\(id, `\$\{budgetTitle\(row\.b\)\} budget deleted · its spending stays`, \(\) => removeBudget\(id\)\)/);
    expect(src('pages/Budgets.tsx')).toMatch(/rows\.filter\(r => !hidden\.has\(r\.b\.id\)\)\.map/);
    expect(src('pages/Recurring.tsx')).toMatch(/hold\(s\.id, `\$\{name\} schedule deleted · past entries stay`, \(\) => remove\(s\.id\)\)/);
    expect(src('components/savedViews/SavedViewsBar.tsx')).toMatch(/hold\(v\.id, `View “\$\{v\.name\}” deleted`, \(\) => removeView\(v\.id\)\)/);
    for (const page of ['pages/Budgets.tsx', 'pages/Recurring.tsx', 'components/savedViews/SavedViewsBar.tsx']) {
      expect(src(page), page).not.toMatch(/confirmSheet\(/);
    }
    // Not undoable, or a form that closes by navigating: still asks.
    expect(src('components/budgets/BudgetFormModal.tsx')).toMatch(/confirmSheet\(deleteBudgetRequest\(/);
    expect(src('pages/Households.tsx')).toMatch(/confirmSheet\(deleteHouseholdRequest\(/);
    expect(src('pages/NetWorth.tsx')).toMatch(/confirmSheet\(deleteAssetRequest\(/);
  });
});
