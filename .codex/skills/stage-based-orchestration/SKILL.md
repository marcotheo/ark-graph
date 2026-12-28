---
name: stage-based-orchestration
description: Structures KardOps orchestration functions as top-to-bottom sequences of named business stages while preserving transactions, lock order, idempotency, and invariants. Use when creating, reviewing, or refactoring orchestration.ts workflows, especially transactional inventory, accounting, purchasing, sales, or production flows with long bodies, nested callbacks, or logic duplicated across branches.
---

# Stage-based orchestration

An orchestration function states **what happens and in what order**. Stage functions state **how**. A reader should understand the workflow from the orchestration body alone.

Layer placement follows `kardops-backend-service-pattern` (queries, atomic, nucleus, orchestration). This skill covers the shape of the orchestration function itself. When a stage posts stock or money, also use `kardops-domain-modeling` and `kardops-quantity-units`.

## Target shape

```ts
export async function confirmOpeningInventory(context, input) {
  return db.transaction(async (tx) => {
    const locked = await lockOpeningInventory(tx, input);
    const validated = await validateOpeningInventory(tx, locked);
    const received = await receiveOpeningInventory(tx, validated);

    return received;
  });
}
```

- The orchestration holds the transaction, early returns (replays, skips), and branch decisions. Nothing else.
- Each stage has one cohesive business responsibility and a domain name (`lockOpeningInventory`, not `step2` or `processData`).
- Stages are private, module-level functions in the same `orchestration.ts`. They are not nested closures and not exported unless another workflow already needs them.
- Stages take explicit inputs (`tx`, `context`, prior stage output) and return explicit outputs. Do not rely on captured mutable variables or on the reader remembering earlier state.
- Keep the existing transaction wrapper. Posting workflows use `runPostingTransaction` with `read committed`, not a bare `db.transaction`.

## Deriving stages

1. List the business steps the workflow actually performs, in order: replay check, lock, re-read, validate, write, post, result.
2. Mark where the transaction starts, which rows get locked and in what order, and which checks must happen after a lock.
3. Group adjacent steps that share one responsibility into a stage. Derive stages from the real process. Do not force every workflow into lock, validate, write.
4. Find branches that repeat the same steps, then move the shared steps into one stage that both branches call. Keep only the real differences in each branch.
5. Move large inline queries into `queries.ts` or `*.atomic.ts`, or into a named stage, so they don't hide the flow.

## Correctness rules (non-negotiable)

- **Transactions:** keep the same boundaries, savepoints (`tx.transaction`), and isolation level. Pass `tx` to every stage, including reads that must see rows written earlier in the transaction.
- **Lock order:** keep the exact acquisition order (event locks, periods/configuration, organization, source row, inventory pools in `branchId, productId` order). If a cleaner stage split would reorder locks, keep the order and accept a less tidy split.
- **Interleaving is allowed:** when a check must run after a lock and before the next lock, keep them interleaved in one stage (for example, lock each pool and assert it is unused). Do not split them for symmetry.
- **Recheck under lock:** keep pre-lock fast-fail checks *and* their post-lock rechecks. The first is not redundant just because the second exists.
- **Idempotency:** keep replay detection, source event IDs, posting keys, and conflict messages unchanged.
- **Behavior:** do not change error types, messages, return shapes, sort order, or timestamps just to tidy up. If a simplification would change behavior, call it out separately and don't fold it into the refactor.

## Avoid

- Monolithic orchestrations that inline every query, lock, and loop.
- Deeply nested callbacks with hundreds of lines (for example, a whole workflow inside a `postCoordinated` callback). Have the callback call stages.
- The same lock, validate, and write sequence copied into two branches.
- Helpers that wrap a single statement or split one simple operation across several functions.
- Generic pipeline runners, stage registries, base classes, or new architectural layers.

## Example: consolidating duplicated branches

In `accounting/opening-inventory/orchestration.ts`, the zero-value path and the journal-posting path both lock the organization and the draft, re-read the draft, recheck eligibility and rows, lock the pools, and receive each item. Only how the result is recorded differs.

```ts
export async function confirmDraft(context, input) {
  return runPostingTransaction(openTransaction, async (tx) => {
    await lockConfirmationEvents(tx, context, input);

    const replay = await findConfirmedOpening(tx, context, input);
    if (replay) return replay;

    const draft = await loadReviewedDraft(tx, context, input);
    if (!draft.items.length) return { outcome: "skipped" as const, draftId: input.draftId };

    return hasCarryingValue(draft)
      ? postOpeningJournal(tx, context, input, draft)
      : receiveZeroValueOpening(tx, context, input, draft);
  });
}

// Shared by both branches. Keeps lock order: organization, draft, pools.
async function lockAndReceiveOpening(tx, context, input, costingMethod) {
  const locked = await lockOpeningDraft(tx, context, input);
  await assertOpeningEligible(tx, context, locked, costingMethod);
  await lockUnusedPools(tx, context, locked.items);
  return receiveOpeningItems(tx, context, input, locked, costingMethod);
}
```

`postOpeningJournal` calls `lockAndReceiveOpening` inside the `postCoordinated` callback and maps the results to journal lines. `receiveZeroValueOpening` locks periods, calls the same stage, and returns the valuation IDs.

## Review checklist

- [ ] The orchestration body reads as a business workflow, with no inline query builders or long loops.
- [ ] Each stage has one responsibility, a domain name, and explicit inputs and outputs.
- [ ] Logic duplicated across branches lives in one stage.
- [ ] Transaction boundaries, isolation level, and savepoints are unchanged.
- [ ] Lock acquisition order is unchanged, and post-lock rechecks still run after their locks.
- [ ] Idempotency keys, replay paths, errors, and return shapes are unchanged.
- [ ] No new generic abstraction or layer was introduced, and no stage is a one-line wrapper.
- [ ] Existing tests for the workflow still pass. Run integration tests for locking and posting changes.
