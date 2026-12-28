# Decisions

Why the project is built this way, and what else was considered.

| Choice | Alternative | Why |
|---|---|---|
| Plain JavaScript for the library, builder and lesson | React everywhere | The app shows DOM, event and state handling directly. The student page also stays small. |
| React for the confusion map | Plain JavaScript | That page has several views that change together when a block or version is selected. |
| One block on each student screen | A long scrolling page | Time spent and visits can be tied to one block without guessing what was visible. |
| Lesson blocks stored as JSONB | A table for each block type | Blocks are always loaded and saved together. Separate tables would add joins without helping any query. |
| Student events stored in their own table | A total saved on each attempt | Events can arrive late, repeated or out of order. The score can also be changed later and recalculated. |
| A fixed copy for each published version | Students read the draft | Editing cannot change a lesson while someone is taking it, and versions can be compared. |
| PGlite when `DATABASE_URL` is empty | Everyone installs PostgreSQL | It runs PostgreSQL inside Node, so the SQL is the same and setup is shorter. Only one process can use its folder. |
| Undo keeps previous lesson objects | Storing a reverse action for each command | Unchanged blocks are shared between copies, so memory use stays low and there is less code to get wrong. |
| Revision number for saves | Last save wins | Two tabs could otherwise erase each other's work without warning. |
| Event ids made in the browser | Ids made by the server | The browser can send the same event again after a lost reply, and the database stores it once. |
| Hand-written drag, queue and ruler | Libraries | They are small and worth understanding. A library would be a good choice for a larger product. |
| Up and down buttons for ordering questions | Dragging | They work the same with touch, mouse, keyboard and a screen reader. |
| No Zod in the browser | Share all validation | The browser uses the small rules in `shared/blocks.js`. The server always validates with Zod, and leaving it out keeps the pages smaller. |
| GitHub Pages demo runs in the browser | A hosted server | It is free and always on. It reuses the server's scoring code, but results cannot be shared between devices. |
| Uploaded images stored in PostgreSQL | A folder on the server | Free hosts wipe their disk on restart. Images are small and limited to 50 for each teacher. File storage would suit a larger product better. |
| Scripts call Node files directly | Short command names | npm's Windows shortcuts fail when a folder name contains `&`. |

## Confusion score

The weights are wrong answer 0.40, slow 0.25, came back 0.20 and stopped 0.15. They are a starting guess and have not been tested in a study. They live in `server/src/services/confusion.js`.

## Later

- Let teachers mark a confusing block as fixed and leave a note
- Invite a second teacher to a lesson
- Delete uploaded images that no lesson uses
- Replace the starting weights with ones based on real classes
- Export results as CSV
