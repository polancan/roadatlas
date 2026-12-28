# RoadAtlas Local (V21)

V21: [smart planning, weather and AI exchange/API](../docs/advisor.md).

V20 gallery: [photo batch, grouping, GPS and reservation OCR](../docs/photos.md).

From the repository root, install project dependencies and run `npm run build`.
Then run `node scripts/package-local.mjs ../RoadAtlas_Local` to prepare a new
runtime directory. Run START_RoadAtlas.cmd on Windows or start.sh on Linux.
Requires Node.js 22.13+ (24 LTS recommended) and npm; first launch installs
the locked runtime dependencies. The runner creates/migrates SQLite and a
local binary store. Do not copy a running database; stop the old server and
copy its entire data directory. Never expose the local runner to the Internet. V19 optional private LAN access (V19.1 fixes the OSM map Referrer-Policy): [instructions, firewall, HTTPS and test](../docs/lan.md).

No default credentials. On the first V16 launch, set the administrator
password at /local-account. The reserved login is spravce; it retains the
previous local owner ID and private scope. The Local account management UI
creates invitations; the hosted Site still uses its own authenticated identity.
`node verify-local.mjs` tests in a disposable temporary data directory.
`--verify-seed` additionally tests a copy of the bundled empty/migrated database.


V18 settlement: [cost categories, linked accommodation and exports](../docs/settlement.md).

V17 local SMTP: [configuration, notifications, security and tests](../docs/smtp.md).
In an existing local installation, stop the server, back up the entire data
directory, unpack into a fresh directory, copy the stopped V16 data directory
and launch. The runner applies the additive local SMTP migration and creates
a private mail key. SMTP stays disabled until set up in the account screen.
Do not publish data, backups, SMTP credentials or the encryption key.
