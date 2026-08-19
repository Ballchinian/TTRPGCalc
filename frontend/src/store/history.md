# Stores: approaches tried and dropped

## Persisting the rewind stack

The obvious shape for `rewindStore` was `persist`, like `battleData_v2` and `battleRecap_v2` beside
it, so a step back survived a refresh the way everything else in the app does.

Dropped on size. A step holds the parties and the whole recap history, and the recap is already the
largest thing this app writes to localStorage. Twenty five steps would therefore multiply the biggest
storage cost in the app by twenty five, and it grows with the fight, so the fights most worth undoing
are exactly the ones that would blow the quota. Storing deltas instead was considered and dropped
too: a delta has to be reapplied in order, which means the restore path stops being one `setState`
and starts being a second copy of every mutation in the app.

The stack is therefore in memory, and the panel says so. Undo is for repairing a misclick a moment
after it, which does not need to outlive the tab; branching a fight for a real comparison is done by
rewinding and then saving into a slot, which is persisted.
