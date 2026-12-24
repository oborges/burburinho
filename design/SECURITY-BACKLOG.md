# Security and operations backlog

For a dedicated hardening phase before any public release. Recorded 2026-12-19 after the step 2b review. Not built, unless the table says so.

| Item | Today |
|---|---|
| Individually revocable projector links | A link is a signed token and the server keeps no list. Only deleting the presentation or changing the signing secret ends it early |
| Configurable projector link expiration | Fixed at 24 hours (`PROJECTOR_TTL_MS` in `src/server/auth.ts`) |
| Authentication rate limiting | **Built for version 1.0** (`src/server/login-limit.ts`): 10 wrong passwords from an address, then one every 30 seconds, and an own allowance for a browser that logged in before. Not covered: guesses from many addresses, and a counter that survives a restart |
| Signing secret derived from the password | Only when `BURBURINHO_SECRET` is not set. Somebody with a projector link could then test guesses on their own computer, without the limit. INSTALL.md asks to set it |
| Participation rate limiting | 30 messages per second per socket. No limit on sockets, on join-code lookups or on participants per address |
| Uploaded image access policy | Anyone with an image's address can load it. Names are random |
| Persistent production storage | **Solved for version 1.0**: a volume, and no start without the chosen path (INSTALL.md) |
| WebSocket load testing | None. The 5,000-person stage is a rendering test, not a capacity claim |
