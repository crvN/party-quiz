# Party quiz

Real-time web quiz for a group of friends, with three screens: TV, host phone, player phones. The idea and the open questions are in `README.md`.

The project starts from zero. The stack is not chosen: do not scaffold an app or add dependencies until the user has approved a decision on it.

## Tests

- Test behaviour, not implementation. Delete a test that cannot fail for a real reason.
- Write the test first and see it fail before writing the code.
- Every test passes on its own, with fresh state.
- Time only through fake timers; never wait for real time.
- Query the UI by role, then label, then text; test ids come last.
- Do not hide an incomplete mock behind a type cast.

## Conventions

- Conversation in Ukrainian; code, identifiers and commit messages in English.
- Keep tasks to 30 minutes or less.
- Push, create a GitHub repository or open a pull request only when asked. Use the `crvN` account.
- Never commit personal data or secrets: this repository may become public.
