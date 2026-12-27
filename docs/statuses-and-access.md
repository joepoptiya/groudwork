# Project statuses and access

Approved design. Update this file when a decision changes.

## Project statuses

| Phase | Status | Meaning |
|---|---|---|
| Buy | New lead | A property to look at |
| Buy | Analyzing | Running the numbers |
| Buy | Offer made | Waiting for the seller's answer |
| Buy | Under contract | Agreed with the seller, not bought yet |
| Rehab | Purchased | We own it |
| Rehab | Pre-rehab | Permits, bids and scope before work starts |
| Rehab | In rehab | Work is under way |
| Sell | Preparing to list | Rehab is done, getting ready for the market |
| Sell | Listed | On the market |
| Sell | Sale pending | Under contract with a buyer |
| Sell | Sold | The sale went through, and we are settling up (post-sale) |
| Ending | Closed | Loans, final bills and distributions are all paid |
| Ending | Lost | The deal ended before we bought it |
| Ending | Moved to rental | We could not sell it, so it goes to the rental company |

### Usual moves

- Forward, in the order above, from New lead to Closed.
- Any Buy status can end as Lost.
- Preparing to list, Listed or Sale pending can end as Moved to rental.
- Offer made or Under contract can go back to Analyzing.
- Sale pending can go back to Listed when a buyer backs out.
- Listed or Sale pending can go back to In rehab for repairs.
- Lost can go back to Analyzing when a deal returns.

Workspace owners and admins can move a project to any status. An unusual move shows a warning first.

### Rules

- "Contacted" is removed. Projects with that status become New lead.
- Projects that are Closed today stay Closed.
- Every status change records the old status, the new status, who changed it and when.
- The list of statuses is kept in one place in the code, and the database checks it.

## Access

- Access is set for each project separately.
- Each section of a page has two settings: who can see it, and who can update it.
- A page or tab is shown only when the person can see something on it.
- The server never sends data that the person cannot see. Hiding it on screen is not enough.
- Code checks permissions, not role names. Roles are stored as data.

### Contractor

| Page | See | Update |
|---|---|---|
| Projects | Only their assigned projects: address and city, no status | Nothing |
| Project, Tasks tab | All tasks on that project | Mark a task done or reopen it |
| Project, other tabs | Nothing | Nothing |
| All other pages | Nothing | Nothing |

- A contractor can be assigned to several projects.
- A contractor starts on the Projects page, chooses a project, and lands on its Tasks tab.
- A contractor cannot change a task's title or description, or add or delete tasks.
- A contractor never receives the asking price, private notes, costing, analysis, contacts or team list.

## Decide later

- **Task design:** more task fields that a contractor can update, and who each task belongs to. Until then, contractors on the same project can see each other's tasks. Decide this before inviting real contractors.
- **Automatic tasks:** tasks created when a project moves to a status.
- **Post-sale checklist:** loans paid off, final bills and distributions.
- **Rental features:** what happens after Moved to rental, including moving a property to another workspace.
- **Other roles:** agent, lender and partner.