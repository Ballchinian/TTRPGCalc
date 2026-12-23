# Stores: approaches tried and dropped

## Persisting the rewind stack

The obvious shape for `rewindStore` was `persist`, like `battleData_v2`
beside it, so a step back survived a refresh the way everything else in the app does.

Dropped on size. A step holds both parties, which are the largest thing this app writes to localStorage.
Twenty five steps would therefore multiply the biggest storage cost in the app by twenty five, and the
biggest fights are the ones that would blow the quota. Storing deltas instead was considered and dropped
too: a delta has to be reapplied in order, which means the restore path stops being one `setState`
and starts being a second copy of every mutation in the app.

The stack is therefore in memory, and the panel says so. Undo is for repairing a misclick a moment
after it, which does not need to outlive the tab.
