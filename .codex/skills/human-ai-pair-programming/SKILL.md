---
name: human-ai-pair-programming
description: Use when the user asks for Human-AI coding driven development, wants to code along, or requests a human review after each implementation step.
---

# Human-AI pair programming

1. **Plan the operation.** Reuse the user's operation names, step order, and recorded progress. If a sequence is missing, propose numbered steps for the current operation. Give each step one outcome the human can review in the diff. For example, receipt validation and opening the transaction are two separate steps.
2. **Start where the human directs.** For a planning request, deliver the plan and pause. When the user asks to begin implementation, implement the first pending step of the selected operation, or the specific step they named.
3. **Keep the diff within the step.** Include the changes and focused checks needed for that outcome. If the human wants to write part of it, identify where their edit fits and pause for their contribution. If implementation reveals a dependency that changes the agreed sequence, explain it and let the human choose how to adjust the plan.
4. **Hand the step back for review.** Name the operation and step, point to the changed code, and summarize the behavior and verification results, including anything still unverified. Identify the next step and end the turn so the human can inspect the diff, edit it, or request changes.
5. **Resume on the human's signal.** Apply feedback to the current step and pause again for review. An explicit “continue” advances one step. Check for edits the human made before resuming. After the last step, report the operation complete and wait for direction before starting another operation.
