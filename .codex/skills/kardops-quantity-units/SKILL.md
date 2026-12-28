---
name: kardops-quantity-units
description: Mandatory KardOps quantity and unit-of-measure guardrails. Use whenever code reads, writes, converts, compares, copies, displays, migrates, or posts product quantities, including document items, preferred display units, inventory movements, and inventory balances.
---

# KardOps quantity and unit rules

Before changing quantity or unit-of-measure behavior, read [the implementation rules](../../../docs/implementation-rules.md) in full. Its canonical quantity rule is the source of truth; do not duplicate or weaken it in this skill.

Apply the rule across the complete flow, including contracts, forms, API inputs, persistence, downstream documents, inventory movements, response mapping, repair scripts, migrations, and tests.

Trace each affected quantity through these boundaries:

1. Identify the unit represented by user or integration input.
2. Convert the input to the product base unit before persistence and internal business logic.
3. Keep copied document quantities, inventory movements, and inventory balances in the base unit.
4. Convert from base to the preferred display unit only in user-facing results.
5. Convert a displayed quantity back to base when it is submitted again.
6. Verify that quantity and unit price use the same unit for monetary calculations.

Reject missing or invalid required conversions. Use decimal-safe arithmetic. Do not update inventory balances outside the inventory movement and balance services.

Before finishing, verify both a base-only product and a product with a preferred display unit, including outbound inventory and its inbound reversal when the flow affects stock.
