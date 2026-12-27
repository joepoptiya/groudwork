# Work tracking: notes to come back to

Status: under discussion, on hold. Nothing here is approved or built.
The approved project statuses and contractor access are in `statuses-and-access.md`.

## The idea

Based on a data center operations system: a problem creates a ticket with a fault code, the fault code points to a runbook, and every step records when it started and finished. That data showed where the time went and helped predict future work.

For Groundwork, that suggested two tracking systems:

1. A project runbook, used by the investor or project manager.
2. A task list, where the contractor or general contractor reports progress.

## Weaknesses found in review

### 1. Two separate systems leave a gap

- The contractor can report work done while the runbook says something else.
- Nothing says who checks the work, or what lets the next step start.
- "Done" often means "pay me", so contractors should not approve their own work.

**Proposed:** one system with two views: project status, then runbook steps, then contractor tasks. The contractor marks a task ready for review, and someone else accepts it. Only accepted work moves the runbook forward.

### 2. Start and finish times do not show where the time went

- Much of the lost time falls between tasks: permits, materials, inspections, the next trade, decisions and payments.
- Contractors tend to update several tasks at once, so the times will be rough.

**Proposed:** record planned and actual dates. Add a Blocked state with a reason and who has to clear it, including the investor.

### 3. Nothing plays the part of the fault code

- Every house is different, scope grows once work starts, and trades overlap.
- There are too few houses for whole-house averages to predict much.

**Proposed:** use the work item as the fault code, such as "kitchen, full replacement", with its size and starting condition. Compare work items across houses. Record what must finish first, and log added scope as a change order.

## What this would change

- The approved project statuses stay as the top level.
- Contractor updates would change from "done or reopen" to In progress, Blocked and Ready for review.
- Automatic tasks are the runbook, so design them together with contractor tasks.

## Questions to answer first

1. Who accepts a contractor's finished work: the investor, a project manager, or the general contractor for their subcontractors?
2. Does the general contractor need their own role, and a way to manage subcontractors' tasks?
3. Who does each task belong to: a person or a company?
4. Can someone set the real date of a status change when they enter it late? Suggested: yes, and also record when it was entered and by whom.
5. Does the Deal pipeline show one phase at a time, with a Buy, Rehab, Sell and Ended switch? Suggested: yes, showing the project's own status.