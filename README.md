# Playwright E2E Framework

Playwright and TypeScript framework for [Automation Exercise](https://automationexercise.com).
The login smoke scenario demonstrates API setup, UI authentication, and API cleanup:

1. Generate a unique account for the test.
2. Create it through `POST /api/createAccount`.
3. Sign in through the browser UI.
4. Verify `Logged in as [name]` and the logout control.
5. Delete the account through `DELETE /api/deleteAccount` during fixture teardown.

Cleanup runs after successful setup and ambiguous setup failures. It is skipped
after a definitive account-creation failure to avoid noisy deletion requests.
Cleanup failures are attached and logged; they fail an otherwise successful
test without replacing an original test failure.

The accessibility suite runs `@axe-core/playwright` against the login/signup
and products pages with WCAG 2.0 and 2.1 A/AA tags. It attaches all detected
violations to the report, fails on serious or critical findings, and keeps
lower-impact findings visible for investigation.

## What's in it

| Area              | How it's done                                                                                                                              |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Fixtures          | Modular API, page, and auth fixture modules composed with `mergeTests`; test-scoped accounts and worker-scoped authenticated storage state |
| API client        | Shared retrying `BaseApiClient` with response validation, plus the typed account client                                                    |
| Page objects      | Login, product details, cart, and checkout objects using stable locators and web-first assertions                                          |
| Test data         | UUID-based account factory and centralized catalog data                                                                                    |
| Cross-browser     | Critical `@cross-browser` smoke flows run in Chromium, Firefox, and WebKit; deeper UI regression runs in Chromium                          |
| Accessibility     | axe-core scans the login/signup and products pages for WCAG 2.0/2.1 A/AA rules                                                             |
| Visual regression | Chromium compares focused login/signup and first-product-card screenshots                                                                  |
| Reporting         | Trace on first failure, screenshots and video on failure, JUnit/HTML/blob reporters                                                        |
| Docker            | The same Playwright image is used locally and in CI                                                                                        |

The API suite creates a unique synthetic account per test, validates account
creation, lookup, authentication, duplicate-account rejection, and deletion
responses, and removes created accounts during fixture teardown. Negative
authentication cases change only one input at a time. Passwords are not
included in logs or report attachments.

The SHOP-001 UI/API integration test uses worker-scoped authenticated state,
verifies an empty cart, adds Blue Top (4) and Men Tshirt (2), and compares
row-level prices, quantities, line totals, checkout totals, and delivery
address fields without placing an order.

### Authenticated test isolation

`authenticatedTest` shares one account and its server-side session across tests
in a worker. Use it only for tests that preserve the account and session. A test
that logs out, deletes or edits the account, or otherwise invalidates the shared
session must use `test` from `src/fixtures` and its per-test `accountState`
fixture. Do not put such cases in a file that imports `authenticatedTest`.
The `authenticatedPage` and `cleanCart` fixtures are opt-in. Tests that need
their login assertion or cart cleanup must request them explicitly; ordinary
authenticated tests can use the worker `storageState` and navigate directly to
the page under test.

SHOP-001 intentionally adds products through the UI because exercising product
selection and add-to-cart is its purpose. For checkout, payment, and order
history scenarios that do not test product selection, use `seedCart(context,
productId, quantity)` from `src/utils/cart.ts`. It seeds the cart through the
browser context's cookie-sharing request API. The cart failure spec covers the
UI's 500 behavior and verifies that seeded items appear in the same browser
session. The account API fixture remains responsible for account state only.

CART-ISO-001 creates two synthetic users, captures a separate in-memory
`storageState` for each, and compares their carts with a fresh guest context.
It seeds one catalog product into each user session and verifies that neither
user nor the guest sees another session's items. Both accounts are deleted
during teardown.

## Run it

Use Node.js 20.12.0 or newer. The CI workflows use Node.js 22.

```bash
npm ci
npx playwright install --with-deps

npm test                  # all configured projects
npm run test:api          # account API tests
npm run test:ui           # all three browsers
npm run test:integrated   # integrated UI flows across configured browsers
npm run test:smoke        # tagged smoke checks
npm run test:regression   # API and Chromium regression checks
npm run test:cross-browser # critical cross-browser flows
npm run test:a11y         # accessibility scans
npm run test:visual       # visual comparisons
npm run test:visual:update # explicitly regenerate visual baselines
npm run typecheck
npm run lint
npm run format:check
npm run report            # open the last HTML report
```

Set `UI_BASE_URL` and `API_BASE_URL` in the shell or in a local `.env` file to
target another compatible environment. `.env` is loaded automatically when
present and is ignored by Git. Defaults are `https://automationexercise.com`
and `https://automationexercise.com/api/`. Account passwords and generated
authentication state are never written to the repository.

## Docker

```bash
docker compose run --rm tests
docker compose run --rm visual
docker compose run --rm visual-update
```

Visual baselines must be generated and reviewed explicitly with
`docker compose run --rm visual-update`, using the pinned Playwright image
from [`Dockerfile`](./Dockerfile). See the [visual testing guide](./docs/visual-testing.md)
for baseline review, environment matching, masking, and stability details.

## Visual regression

Visual tests compare focused login/signup and first-product-card regions in Chromium.
Baselines are generated and reviewed explicitly in the pinned Docker environment; CI never updates them.
See [docs/visual-testing.md](./docs/visual-testing.md) for commands, masks, and failure artifacts.

Accessibility scans attach every axe violation, including rule ID, impact,
description, affected elements, and help URL. Serious and critical findings
fail the tests; lower-impact findings remain visible in the report. The scan
scope is the rendered login/signup page and products page. Third-party
advertising and external resources are not treated as application coverage.
Automated axe scans do not establish full WCAG compliance; manual and
assistive-technology testing are still required.

The current public-demo scan reports `button-name` (critical) and
`color-contrast` (serious) findings on both pages. These are reported as
application findings, not suppressed or treated as automation failures.

## CI

`.github/workflows/playwright.yml` runs type checking, then runs the API suite
in its own job alongside sharded tagged browser smoke checks on pull requests.
Pushes to `main`, scheduled runs, and manual dispatch run the full API suite and
sharded Chromium, cross-browser, and visual suites. The shard count defaults
to two and can be changed with the repository variable
`PLAYWRIGHT_SHARDS`, set to a contiguous JSON list such as `[1,2,3,4]`. Shards
use the pinned `mcr.microsoft.com/playwright:v1.65.0-noble` image and merge
blob reports into one HTML report. Failed-test diagnostics are retained.

Accessibility runs as a blocking job on pull requests and full-suite workflow
events. The tests compare serious and critical findings against the
page-specific node baseline in `tests/a11y/known-violations.json`; new affected
nodes fail the job. Findings remain available in the `accessibility-report`
artifact. Local `npm test` and Jenkins' `all` suite run accessibility too;
Jenkins also offers `pr`,
`smoke`, `api`, `ui`, `a11y`, and `visual` suite choices. Its `TEST_SHARD`
parameter accepts an index/count value such as `1/4`, and `pr` runs the same
API plus tagged browser checks as GitHub pull requests.

The catalog in `src/data/catalog.ts` is a small, static fixture. The API suite
validates its IDs, names, and prices against `GET /api/productsList` at the
configured `API_BASE_URL`; configure that URL for the same environment as
`UI_BASE_URL` when running against another deployment. The API job runs
separately from sharded browser and visual jobs so API test growth does not skew
browser shard duration. Tests using `authenticatedTest` must preserve the
worker account and session; auth-mutating tests use `test` with per-test
`accountState`, as described above.

The API request and response fields used by the account fixture are documented
by [Automation Exercise's API list](https://automationexercise.com/api_list).
