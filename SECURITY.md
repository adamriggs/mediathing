# MediaThing Security Notes

## Secrets

Never commit:

- Plex tokens;
- `.env.local`;
- Google TV pairing certificates;
- Wi-Fi credentials;
- cookies/auth-state files;
- private keys or client certificates.

Google TV pairing material is stored outside the repository under:

```text
~/.mediathing/google-tv/
```

Run before every commit:

```bash
npm run repo:safety
```

## Current transitive npm advisory

As of Sprint 0.2.3, `@kud/androidtv-remote@0.1.2` pins
`protobufjs@7.6.4`.

npm reports the moderate advisory:

```text
GHSA-j3f2-48v5-ccww
protobufjs denial of service via malformed .proto option parsing
```

MediaThing does not load user-supplied or network-supplied `.proto` schemas;
the dependency is used to encode/decode the fixed Android TV Remote v2
protocol schema bundled by the library. That substantially limits exposure to
this specific issue.

The warning is therefore accepted temporarily while the upstream dependency
pin is unresolved.

Do not use `npm audit fix --force`: npm currently proposes downgrading
`@kud/androidtv-remote` to 0.1.0, which would be a breaking dependency change
and could regress the real-device discovery/pairing path.

Revisit this advisory when:

- `@kud/androidtv-remote` updates its `protobufjs` pin;
- MediaThing forks/vendors the adapter;
- a clean lockfile-level remediation is available.
