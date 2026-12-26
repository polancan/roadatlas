# RoadAtlas Local (V16)

From the repository root, install project dependencies and run `npm run build`.
Then run `node scripts/package-local.mjs ../RoadAtlas_Local` to prepare a new
runtime directory. Run START_RoadAtlas.cmd on Windows or start.sh on Linux.
Requires Node.js 22.13+ (24 LTS recommended) and npm; first launch installs
the locked runtime dependencies. The runner creates/migrates SQLite and a
local binary store. Do not copy a running database; stop the old server and
copy its entire data directory. Never expose the loopback runner to the Internet.

No default credentials. On the first V16 launch, set the administrator
password at /local-account. The reserved login is spravce; it retains the
previous local owner ID and private scope. The Local account management UI
creates invitations; the hosted Site still uses its own authenticated identity.
`node verify-local.mjs` tests in a disposable temporary data directory.
`--verify-seed` additionally tests a copy of the bundled empty/migrated database.
