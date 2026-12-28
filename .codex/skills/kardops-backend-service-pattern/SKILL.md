---
name: kardops-backend-service-pattern
description: Use when placing, refactoring, or auditing KardOps API service logic, choosing a route entry point, or deciding which domain owns a workflow.
---

# KardOps backend service pattern

Start with the outcome the caller requests. Choose the domain that owns that outcome, then trace the reads, writes, and business rules needed to deliver it. Use the [backend pattern diagram](../../../docs/conceptual-models/backend-api-service-pattern.md) for the call hierarchy.

| Responsibility | Where it belongs | Call pattern |
|---|---|---|
| Read stored data | queries | Routes can call queries directly. Queries can use nucleus to calculate a projection. |
| Perform a focused write and enforce its rules | atomic | Routes can call atomic directly. Atomic can use queries and nucleus. |
| Calculate or validate from supplied values | nucleus | Keep database access out of the calculation. Have the caller supply factors, dates, or other inputs. |
| Coordinate a workflow across operations or domains | orchestration | Routes call orchestration, which calls the owning domains’ writes, queries, and rules. |

Keep the transaction with the workflow that must succeed or roll back together. Pass its transaction to each participating operation, including reads that must see new rows. When moving existing logic, preserve lock order, retry behavior, and return values.

## Choose the workflow owner

Organization onboarding both provisions the chart of accounts and saves the organization’s business mode. Keep the setup entry point in organization settings. Let accounting own provisioning, and let onboarding pass its transaction to provisioning and the settings write. [Organization setup](../../../apps/api/src/services/organization-settings/orchestration.ts) · [Accounting provisioning](../../../apps/api/src/services/accounting/accounts/provisioning.orchestration.ts)

## Organize a growing domain

Group files by responsibility inside the domain when several distinct workflows accumulate. In accounting, use `accounts/` for chart setup and purpose mappings, `periods/` for calendar rules and period locks, and `posting/` for journals, reversals, corrections, and valuation reconciliation. Within each folder, use the layers its operations need. Use descriptive filenames such as `journal.queries.ts` when several subjects share a folder, and keep tests beside their subject.
