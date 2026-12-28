---
name: kardops-domain-modeling
description: Verified KardOps ownership, lifecycles, and inventory/finance side effects. Consult when a change posts stock, allocates payments, derives invoice/expense totals, or transitions order/work-order status — or when business rules are unclear. Not the primary skill for ordinary CRUD or UI wiring (use kardops-feature).
---

# KardOps domain modeling

Prevents implementations that typecheck but break stock or money.

**Source of truth (in order):** `apps/api/src/db/schema.ts` → `apps/api/src/db/types.ts` → the domain's `orchestration.ts` / `atomic.ts` / `nucleus.ts`. If a rule is not there, write "inspect X" — do not invent it.

Feature wiring: `kardops-feature`. Schema/migration mechanics: `kardops-database`.

Any change that reads, writes, converts, compares, copies, displays, migrates, or posts product quantities must also use `kardops-quantity-units` and read `docs/implementation-rules.md` before editing.

Tenant scope: `context.service.organizationId`. Enums are text constants in `db/types.ts`; keep `apps/web/src/features/*/types.ts` in sync.

## Cross-cutting

### Document numbers

`apps/api/src/utils/document-number.ts`: `{PREFIX}-{branchCode}-{YYYYMMDD}-{seq}` (5-digit seq). Prefixes: `WO`, `SO`, `INV`, `PAY`, `STO`.

`dailySequence` + `referenceDate` are **per organization per calendar day**. Branch code is display-only.

| Domain         | Writer                       | Stored override                |
| -------------- | ---------------------------- | ------------------------------ |
| Work order     | `work-order/atomic.ts`       | `work_order.code`              |
| Sales order    | `sales-order/atomic.ts`      | `sales_order.salesOrderNumber` |
| Invoice        | `invoice/atomic.ts`          | `invoice.invoiceNumber`        |
| Payment        | `payments/nucleus.ts`        | `payment.paymentNumber`        |
| Stock out      | `stock-out/orchestration.ts` | generated only                 |
| Purchase order | client-supplied              | `purchase_order.orderNumber`   |

### Inventory hub

All qty changes go through `services/inventory/movement.atomic.ts` → `balance.atomic.applyDelta` (transaction + row lock; outbound cannot go negative). Do not write `inventory_balance` qty yourself.

Verified writers:

| Trigger                   | Type                         | Reference          |
| ------------------------- | ---------------------------- | ------------------ |
| Goods receipt create      | IN                           | `GOODS_RECEIPT`    |
| PO cancel                 | OUT (reverses receipts)      | `GOODS_RECEIPT`    |
| Stock out create          | OUT                          | `STOCK_OUT`        |
| Delivery receipt confirm  | OUT                          | `DELIVERY_RECEIPT` |
| Delivery receipt cancel   | IN (reversal)                | `DELIVERY_RECEIPT` |
| Direct sales order create | OUT                          | `SALES_ORDER`      |
| Direct sales order cancel | IN (reversal)                | `SALES_ORDER`      |
| Work order complete       | OUT (INPUT), IN (OUTPUT)     | `WORK_ORDER`       |
| Quick sale                | OUT via its delivery receipt | `DELIVERY_RECEIPT` |

`InventoryMovementReferenceTypeEnum` also lists `PURCHASE_ORDER`, `SALES_ORDER`, `INVENTORY_TRANSFER`, `ADJUSTMENT`. Inspect services before assuming those are written.

Balance uniqueness: `(organizationId, branchId, productId)`.

## Domains

### Products, categories, UoM

- Product owns optional `unit_conversion` rows. `unitOfMeasureId` is the **base** unit (treat as immutable after create unless you inspect update code).
- `ProductTypeEnum`: `INGREDIENT`, `FINISHED_GOOD`. Create validates FINISHED_GOOD has a non-zero price.
- Product create (tx): conversions + **zero qty balances for every org branch**.
- Category is optional (`categoryId` `onDelete: set null`); self-parent via `parentId`.
- UoM: `COUNT` / `WEIGHT` / `VOLUME` in `types.ts`. Schema comment says `MASS` — inspect DB values, do not "fix" to MASS.
- Global UoM: `organizationId` null. Product create can add tenant-specific units.

### Branches

- `BranchTypeEnum`: `PRODUCING`, `NON_PRODUCING`, `DISTRIBUTION_HUB`, `OTHER`
- Create (tx): branch + **zero qty balances for every org product** (`branch/orchestration.ts`)
- Soft-delete: `isDeleted`. Create-balance queries do **not** filter `isDeleted` on the other side — inspect before adding that filter.

### Customers and suppliers

- Customer create inserts a default `customer_branch` (`isDefault: true`).
- `customer_products` holds per-branch price; SO uses it when `customerBranchId` is set, else `product.defaultPrice`. Soft-delete + version on price change.
- Supplier is a lookup; PO / expense FKs are optional (`onDelete: set null`). No inventory side effects.

### Purchase orders and goods receipts

- PO status: `PENDING`, `APPROVED`, `ORDERED`, `PARTIALLY_RECEIVED`, `RECEIVED`, `CANCELLED`
- Header `totalAmount` is server-derived (qty × price after UoM conversion to base).
- **No inventory on PO create.** Receipt create (tx): receipt + items + PO status recompute + **IN movements**.
- PO cancel posts **OUT** movements for receipt quantities; receipts are kept. Inspect `purchase-order/orchestration.ts` before changing cancel.

### Work orders

- Status: `PLANNED` → `IN_PROGRESS` → `COMPLETED`. Cancel only from `IN_PROGRESS`.
- Items: `INPUT` / `OUTPUT`. Complete requires ≥1 OUTPUT.
- Complete uses **`plannedQuantity`**, not `actualQuantity`, then posts movements (`work-order/orchestration.ts`).
- Templates have no inventory effect; `isDeleted` on the template.
- Schema allows `stock_out.sourceType` / `sourceId` pointing at a work order; **work-order services do not create stock-outs**.

### Sales orders and invoices

- SO status: `DRAFT`, `CONFIRMED`, `CANCELLED`, `COMPLETED`
- Fulfillment: `NOT_FULFILLED` / `PARTIALLY_FULFILLED` / `FULFILLED` from confirmed delivery receipt quantities vs SO lines (`delivery-receipt/atomic.ts` `calculateFulfillmentStatus`)
- Confirm: inventory **check only**; standard SO confirmation does not post movements.
- Invoice create/add items: persists invoice records and updates invoice totals; it does not post inventory movements. Invoice **requires** `salesOrderId`.
- Standard sales inventory is posted when a delivery receipt is confirmed and reversed when it is cancelled.
- Complete SO: must be `FULFILLED` **and** all invoices paid
- Cancel SO blocked if partially/fully fulfilled
- Quick sale (`sales-order/orchestration.ts`): SO + delivery receipt + invoice + payment in **one transaction**; the delivery receipt confirmation posts the single OUT movement.
- Invoice amounts: `grossAmount` (items), `netAmount` (after deductions), `paidAmount` (allocations)
- Payment status: `getPaymentStatus(netAmount, paidAmount)` in `invoice/nucleus.ts` → `PENDING` / `PARTIALLY_PAID` / `PAID`. `CANCELLED` exists on the enum but is **not** returned by derivation.

### Payments

- Owns `payment`, `payment_allocation`, `deduction`, `allocation_deduction`
- Math lives in `payments/nucleus.ts` (inspect before changing): invoice deductions → net; payment deductions distributed proportionally (last allocation gets remainder); multi-invoice `payment.amount` must match sum of net allocations (±0.01)
- `allocatedAmount` stores **net** after deductions
- Create updates invoice `paidAmount` / `netAmount`; delete subtracts allocations from `paidAmount`

### Expenses and bills

- `expense_parent` (bills UI) owns child `expense` rows. Parent `totalAmount` is **derived** from children (`computeTotalAmount`); do not persist a client total.
- Update-with-new-`expenses`: soft-delete old children (`deletedAt`), insert replacements, recompute total
- Parent `softDelete`: soft-delete children, **hard-delete** parent (FK `onDelete: set null`)
- Standalone expenses remain valid (`expenseParentId` nullable)
- No inventory or payment integration verified — inspect before adding one
- Status / methods: `ExpenseStatusEnum`, `ExpensePaymentMethodEnum` in `db/types.ts`

### Stock out

- Header + items. Items must reference an `inventory_balance` on the **same branch**.
- Create: OUT movements per line. Reason must be `isActive`. Reasons are **global** (no org column).
- `sourceType` / `sourceId` are free text in schema (examples mention `WORK_ORDER`, `ADJUSTMENT`) — **no enum in types.ts**

## Do not invent

- Recipe domain: `RecipeStatusEnum` only — no tables
- Inventory transfers / adjustments as first-class flows
- Automatic stock-out from work orders
- Invoice `CANCELLED` payment status
- Filtering deleted products/branches when creating balances (current code does not)

When unsure, open the service file in the table above and match it.
