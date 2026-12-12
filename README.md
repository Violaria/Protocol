# Armillary Protocol

Independent wire contracts for Armillarium and Armillary CLI/web, at Protocol 2.0. This repository
contains no runtime implementation. `schema/protocol.json` is the language-neutral source of every
message; `http/routes.json` lists every HTTP operation; `registries/` holds the tables every
consumer shares. Rust and TypeScript bindings are generated together from all three.

| Registry | Content |
| --- | --- |
| `protocol.json` | Version, version header and path prefix |
| `configurationKinds.json` | Configuration kinds and the type that validates each |
| `features.json` | Feature identifiers a Host announces, and when |
| `limits.json` | Limits a Host announces and enforces |
| `scopes.json` | Operation scopes a key may hold; each route in `http/routes.json` names its scope |
| `gatewayConfigurationKinds.json` | Gateway configuration kinds and the type that validates each |
| `headers.json` | Request header names |
| `faults.json` | Fault classes, their HTTP status, and the class of each code |

Names on the wire are camelCase: properties, enum values, error code segments, path segments and
parameters. Versioned identifiers are a camelCase name, `@` and an integer. A request for another
protocol version is answered with `Protocol.UnsupportedVersion`. Every fault carries its class; a
consumer chooses status and presentation from the class.

Model result contracts distinguish single messages,
candidate selection and remote operations. Their presence does not advertise an
implemented execution profile or a live selection endpoint.

Client API contracts address Routes as models, carry
Recipe-declared controls, and define durable calls and Recipe runs.

Attention contracts list what needs the person and what
finished across Sessions, keep a seen cursor per principal and Session, give each
Session its activity, and state the notification rule whose cases are in
`fixtures/attentionNotifications.json`.

Model Gateway Core contracts distinguish versioned routes,
same-provider instances and durable inference attempts. Contracts alone do not
advertise a live gateway endpoint.

The additive source memory contracts define original
evidence, authority-qualified scopes and rebuildable indexing metadata. Collection
and API availability are explicitly separate from these wire definitions.

Agent hooks define the programs a Host runs before and after
tool calls and when an Agent stops, and what they may decide.

Permission rules define what a Host approves without asking.

Device connection proofs define the signed record and independent test vector.

Use Rust 1.99.1, Python 3 and Node 22.18 or newer:

```sh
python3 tools/generate.py --check
cargo fmt --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
npm ci
npm test
```

Generation uses the pinned toolchain's rustfmt. Run `python3 tools/generate.py` and
`python3 tools/openapi.py` after editing the schema, the routes or a registry. Shared fixtures test both languages. Release artifacts contain
the same schema digest and immutable Git revision; consumers vendor those artifacts
inside their own repository so they can build without sibling source checkouts.

Research configuration uses immutable `researchScopes`, `searchInstances` and
`searchRecipes`. Optional `AgentRecipe.Research` resolves into
`SessionSnapshot.Research`; absent bindings stay absent on historical Sessions.
`GET /Api/V3/Research/Capabilities` reports registered provider schemas and explicit
egress reference names without private proxy, resolver or credential settings.
`SessionToolsAvailable` distinguishes a provider catalog from enabled Agent tools.
