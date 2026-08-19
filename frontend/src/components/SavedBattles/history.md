# SavedBattles: approaches tried and dropped

## Storing a preview alongside each saved battle

The list endpoint deliberately never loads `data`, so the obvious way to show rounds, damage and the
top condition in the list was to compute a small preview at save time and store it on the record next
to `name` and `tags`. Dropped for two reasons:

- It is a second copy of figures that `summarizeRecap` already derives, and it goes stale the moment
  the recap shape changes. The migration can bring a snapshot forward; it cannot bring a stored
  summary forward, so a battle would list one set of numbers and compare as another.
- Every battle saved before the field existed would have no preview, which needs the on-demand path
  building anyway.

The preview is therefore computed from the stored snapshot when a row is expanded (`previewBattle`).
That costs one fetch per battle inspected, which is what looking at one battle you are unsure about
is worth, and it can never disagree with the compare table because it runs the same code.
