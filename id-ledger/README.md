# Content id ledger

Stored progress refers to content by id. This ledger records what every such id stands for, so an id is never reused or silently dropped.
One file per kind of content, one line per id, new lines at the end:

    {"id":"a1-re-1-01","meaning":["1|Hallo & Ich"]}
    {"id":"re11","meaning":["111|In meinem Zimmer"],"retired":"renamed to a1-re-111-01"}

`meaning` is a history; its last entry describes the content that carries the id now.

| You did | Run |
|---|---|
| added content (including a new level) | `npm run ids:record` |
| renamed or corrected the SAME item (the id stays) | `npm run ids:amend <kind> <id>` |
| removed an item | `npm run ids:retire <kind> <id> "<reason>"` |
| replaced it with a different item | give the new item a new id, retire the old one |

Never edit or delete existing lines. CI checks the ledger against the content (`tests/identity/ledger.test.ts`) and against the previous
commit (`npm run ids:append-only`). Review every `amend` in the diff: it is the one step that accepts a changed meaning.

A new lazy level is registered in `scripts/identity/collect.ts`; a new kind of content with progress gets a line there too.
