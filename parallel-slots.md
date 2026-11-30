# Parallel Routes (`@slot`): Next.js App Router vs. Dinou

> **Scope:** A practical architectural comparison and cookbook comparing **Next.js App Router** Parallel Routes (`@slot`) with **Dinou (`10.0.9`)** Parallel Slots — showing how to achieve equivalent UI patterns in Dinou today, where Dinou is simpler or faster, and where the two models intentionally diverge.

---

## 1. Two Mental Models at a Glance

Both Next.js and Dinou use `@slot` folder conventions to inject named JSX props (`{sidebar}`, `{panel}`, `{modal}`, etc.) into a `layout.tsx` alongside `{children}`. However, their underlying routing models are different:

| Dimension | Next.js App Router | Dinou (`10.0.9`) |
| --- | --- | --- |
| **Core Model** | **Route-driven parallel trees:** every `@slot` is an independent mini-router that matches URL subpaths (`@panel/invoices/page.tsx`, `@modal/login/page.tsx`). | **Layout-scoped slots:** every `@slot` is bound to its owning `layout.tsx` (`@sidebar/page.tsx`), paired with Route Groups `(group)` and nested layouts for per-section slots. |
| **Fallback file (`default.tsx`)** | **Mandatory** whenever a sibling route exists without a matching file inside `@slot/` (forgetting `default.tsx` causes build errors or hard-reload `404`s). | **Not needed.** A slot always resolves cleanly from its owning layout (`@slot/page.tsx`) with zero `404` risk when adding sibling pages. |
| **Soft-navigation cost** | Re-evaluates active route segments via RSC Flight payload. | **Horizontal Segmentation:** navigating between sibling pages under the same layout triggers **`0` layout fetches** — the layout and its `@slots` are untouched on both server and client. |
| **Caching & PPR complexity** | Every route × slot combination multiplies RSC/cache branches. | `O(1)` per-level layout caching (`shell.layout.own.json` / `layout.rsc`) with zero cross-subroute cache collisions. |
| **Global route-intercepting modals (`(.)`)** | Supported via `@modal/(.)login/page.tsx` + `default.tsx`. | Not built-in; handled via **inverted `@slot` + `{children}`** (for section-scoped modals) or **`?modal=...` query params / Context** (for app-wide modals). |

---

## 2. Pattern 1 — Persistent Slot Shared Across Sibling Routes (`@sidebar`)

**Goal:** Render a persistent `@sidebar` inside a layout while `{children}` switches across `/app/overview`, `/app/reports`, and `/app/settings`.

### Next.js App Router

```text
src/app/dashboard/
├── layout.tsx               # ({ sidebar, children })
├── @sidebar/
│   ├── default.tsx          # REQUIRED for /dashboard/overview, /reports, /settings
│   └── page.tsx             # Only matches /dashboard (omitted if /dashboard has no page.tsx)
├── overview/
│   └── page.tsx
├── reports/
│   └── page.tsx
└── settings/
    └── page.tsx
```

> **Next.js gotcha:** If `dashboard/` has no root `page.tsx`, putting `page.tsx` inside `@sidebar/` causes a build error in Next.js 16 — you must place the content in `@sidebar/default.tsx` instead.

### Dinou (`10.0.9`)

```text
src/dashboard/
├── layout.tsx               # ({ sidebar, children })
├── @sidebar/
│   └── page.tsx             # Always rendered for every route under /dashboard/*
├── overview/
│   └── page.tsx
├── reports/
│   └── page.tsx
└── settings/
    └── page.tsx
```

### Comparison

- **Dinou wins on ergonomics and network efficiency:** No `default.tsx` boilerplate, no hard-reload `404` pitfalls, and navigating `/dashboard/overview` → `/dashboard/reports` → `/dashboard/settings` makes **`0` `/____rsc_layout____` requests** — `@sidebar` is neither re-executed on the server nor remounted on the client.

---

## 3. Pattern 2 — Contextual Side Panel Changing per Subroute

**Goal:** A dashboard at `/dashboard` has a persistent top shell (navbar, navigation tabs, client state) plus a two-column workspace (`main` + contextual right `panel`) where **both** `main` and `panel` change depending on the active URL:

| URL | Main Content | Right Panel |
| --- | --- | --- |
| `/dashboard` | Overview summary | Overview widgets |
| `/dashboard/invoices` | Invoices table | Invoice filters & totals |
| `/dashboard/clients/42` | Client `#42` profile | Client `#42` activity feed (`params.id = "42"`) |
| `/dashboard/settings` | Settings form | No panel (or fallback) |

### Next.js App Router (Sub-Routed `@panel`)

Next.js uses a single `dashboard/layout.tsx` and mirrors the route hierarchy inside `@panel/`:

```text
src/app/dashboard/
├── layout.tsx                   # Renders shell + <SplitView main={children} panel={panel} />
├── page.tsx                     # /dashboard main
├── invoices/
│   └── page.tsx                 # /dashboard/invoices main (no own layout.tsx)
├── clients/
│   └── [id]/
│       └── page.tsx             # /dashboard/clients/[id] main (no own layout.tsx)
├── settings/
│   └── page.tsx                 # /dashboard/settings main
└── @panel/
    ├── default.tsx              # REQUIRED fallback so /dashboard/settings doesn't 404 on F5
    ├── page.tsx                 # /dashboard panel
    ├── invoices/
    │   └── page.tsx             # /dashboard/invoices panel
    └── clients/
        └── [id]/
            └── page.tsx         # /dashboard/clients/[id] panel
```

### Dinou (`10.0.9`) Equivalent — Option A: Shell Layout + `(overview)` Route Group + Mini Layouts

In Dinou, separate the **persistent shell** (`dashboard/layout.tsx`) from the **section-specific `@panel`** by placing each section's `@panel/page.tsx` beside a thin 3-line `layout.tsx`. Wrap the index route (`/dashboard`) in a transparent Route Group `(overview)/` so its `@panel` does not leak into `/dashboard/invoices`:

```text
src/dashboard/
├── _components/
│   └── split-view.tsx           # Reusable 2-column component (ignored by router via `_`)
├── layout.tsx                   # Persistent shell (navbar, tabs, client state). Renders {children}
│
├── (overview)/                  # Route group — URL stays /dashboard
│   ├── layout.tsx               # 3 lines: return <SplitView main={children} panel={panel} />
│   ├── page.tsx                 # /dashboard main
│   └── @panel/
│       └── page.tsx             # /dashboard panel
│
├── invoices/
│   ├── layout.tsx               # 3 lines: return <SplitView main={children} panel={panel} />
│   ├── page.tsx                 # /dashboard/invoices main
│   └── @panel/
│       └── page.tsx             # /dashboard/invoices panel
│
├── clients/
│   └── [id]/
│       ├── layout.tsx           # 3 lines: return <SplitView main={children} panel={panel} />
│       ├── page.tsx             # /dashboard/clients/[id] main
│       └── @panel/
│           └── page.tsx         # /dashboard/clients/[id] panel (receives params.id = "42")
│
└── settings/
    └── page.tsx                 # /dashboard/settings — works out of the box, NO default.tsx!
```

Each sub-layout is just three lines:

```tsx
// src/dashboard/invoices/layout.tsx
import { SplitView } from "../_components/split-view";

export default function InvoicesLayout({ children, panel }) {
  return <SplitView main={children} panel={panel} />;
}
```

### Dinou (`10.0.9`) Equivalent — Option B: Direct Composition (When You Don't Need an Independent Slot Boundary)

If the right panel does **not** need its own independent `error.tsx` boundary or separate layout-level cache granularity, you don't even need `@panel` at all — keep `dashboard/layout.tsx` as the persistent shell and compose `<SplitView>` directly inside each `page.tsx`:

```text
src/dashboard/
├── _components/
│   └── split-view.tsx
├── layout.tsx                   # Persistent shell (0 layout fetches across ALL subroutes!)
├── page.tsx                     # <SplitView main={<Overview />} panel={<OverviewPanel />} />
├── invoices/
│   └── page.tsx                 # <SplitView main={<Invoices />} panel={<InvoicesPanel />} />
├── clients/
│   └── [id]/
│       └── page.tsx             # <SplitView main={<Client id={id} />} panel={<Activity id={id} />} />
└── settings/
    └── page.tsx                 # <SettingsForm />
```

### Trade-Offs (Pattern 2)

| Aspect | Next.js (`@panel/<subpath>`) | Dinou Option A (`(overview)` + mini layouts) | Dinou Option B (composition in `page.tsx`) |
| --- | --- | --- | --- |
| Persistent shell state (`dashboard/layout.tsx`) | Preserved | Preserved | Preserved |
| Shared `<SplitView>` internal client state (e.g. draggable splitter width) | Preserved in place | Lift state to `dashboard/layout.tsx` (Context) | Lift state to `dashboard/layout.tsx` (Context) |
| Extra files per section | Mirrored `@panel/<path>/page.tsx` + mandatory `default.tsx` | Thin 3-line `layout.tsx` + `@panel/page.tsx` (no `default.tsx`) | **Zero extra files** |
| Adding `/dashboard/settings` without a panel | Requires `@panel/default.tsx` (else `404`) | Works automatically | Works automatically |
| Layout fetches during soft-nav | RSC tree update | Only child layout segment (parent `dashboard/layout.tsx` stays cached via Horizontal Segmentation) | **`0` layout fetches** |
| Independent slot `error.tsx` & `<Suspense>` | Yes | Yes (`@panel/error.tsx`) | Manual `<ErrorBoundary>` / `<Suspense>` |

---

## 4. Pattern 3 — URL-Driven Modal Over a Known Section (`/photos` → `/photos/42`)

**Goal:** Show a photo gallery at `/photos`. Clicking a photo navigates to `/photos/42`, opening a modal dialog **on top of the gallery** without reloading the gallery or losing scroll position. Closing the modal navigates back to `/photos`.

### Next.js App Router

```text
src/app/photos/
├── layout.tsx                   # Renders {children} and {modal}
├── page.tsx                     # Photo gallery (/photos)
├── [id]/
│   └── page.tsx                 # Standalone full-page photo view (on F5 reload of /photos/42)
└── @modal/
    ├── default.tsx              # Returns null on /photos
    └── (.)[id]/
        └── page.tsx             # Intercepting route: <Dialog>Photo {id}</Dialog> on soft-nav
```

### Dinou (`10.0.9`) Equivalent — Inverted Roles (`@gallery` as Persistent Slot + `{children}` as Modal)

In Dinou, invert the roles: put the persistent background gallery in `@gallery/page.tsx` and let `{children}` render the modal overlay!

```text
src/photos/
├── layout.tsx                   # Renders {gallery} in background + {children} on top
├── @gallery/
│   └── page.tsx                 # Photo gallery (always rendered & cached at layout level)
├── page.tsx                     # At /photos: returns null (no modal open)
└── [id]/
    └── page.tsx                 # At /photos/42: returns <Dialog>Photo {id}</Dialog>
```

```tsx
// src/photos/layout.tsx
export default function PhotosLayout({ gallery, children }) {
  return (
    <div className="relative">
      {gallery}
      {children}
    </div>
  );
}

// src/photos/page.tsx
export default function PhotosIndex() {
  return null;
}

// src/photos/[id]/page.tsx
import type { PageProps } from "./dinou";
import { PhotoModal } from "../_components/photo-modal";

export default function PhotoDetailModal({ params }: PageProps) {
  return <PhotoModal photoId={params.id} />;
}
```

### Why This Pattern Shines in Dinou

1. **At `/photos`:** `{gallery}` renders the grid; `{children}` renders `null`.
2. **Soft-nav `<Link href="/photos/42">`:**
   - Because `photos/[id]` has **no `layout.tsx` of its own**, Dinou's Horizontal Segmentation makes **`0` layout fetches**.
   - `@gallery` is **never re-executed on the server** and **never remounted on the client** — scroll position, filters, and loaded images stay 100% intact.
   - Only `photos/[id]/page.tsx` streams in and mounts `<PhotoModal />` over the gallery.
3. **Closing the modal (`<Link href="/photos">` or browser Back):** `{children}` returns to `null` and the modal unmounts cleanly.
4. **Zero `default.tsx`, zero `(.)` intercepting syntax.**

> **One behavioral difference to keep in mind:** On a **hard reload (`F5`)** of `/photos/42`, Dinou's inverted pattern renders the modal on top of the gallery (identical to soft-nav). If you explicitly want soft-nav `/photos` → `/photos/42` to open a modal over the gallery **and** `F5` on `/photos/42` to render a completely different standalone page without the gallery, see Pattern 4 below.

---

## 5. Pattern 4 — App-Wide Modal Over *Any* Arbitrary Page (`/login` over `/`, `/pricing`, `/docs`...)

**Goal:** From **any** page in the application, clicking "Sign in" opens a login modal on top of whichever page the user is currently viewing, with a shareable URL — while directly visiting `/login` (`F5`) renders a standalone full-page login screen.

### Next.js App Router (Sub-Routed `@modal` + Intercepting Routes)

Notice that even in Next.js, **sub-routed `@slots` alone are not enough** for this pattern — it requires combining Parallel Routes with a second routing primitive called **Intercepting Routes** (`(.)`):

```text
src/app/
├── layout.tsx                   # Renders {children} + {modal}
├── page.tsx                     # /
├── pricing/
│   └── page.tsx                 # /pricing
├── login/
│   └── page.tsx                 # Full-page login (rendered on hard reload of /login)
└── @modal/
    ├── default.tsx              # Returns null on all non-modal routes
    └── (.)login/
        └── page.tsx             # Intercepts soft-nav to /login → renders <LoginDialog /> over current page
```

### Dinou (`10.0.9`) Equivalent — Query-Param Modal (`?modal=login`) + Optional Standalone `/login`

Dinou `10.0.9` intentionally does not include sub-routed `@slots` or `(.)` Intercepting Routes. The idiomatic Dinou equivalent uses a query parameter handled by a lightweight Client Component mounted in the root `src/layout.tsx`, paired with a regular `src/login/page.tsx` for standalone visits:

```text
src/
├── _components/
│   ├── login-form.tsx           # Shared login form UI
│   └── global-modal-host.tsx    # "use client" — reads ?modal=login and opens <Dialog>
├── layout.tsx                   # Renders {children} + <GlobalModalHost />
├── page.tsx                     # /
├── pricing/
│   └── page.tsx                 # /pricing
└── login/
    └── page.tsx                 # Standalone full-page login (/login)
```

```tsx
// Anywhere in the app (keeps the current page visible underneath!):
// On /pricing -> navigates to /pricing?modal=login (0 layout fetches!)
<Link href="?modal=login">Sign in</Link>

// Direct link or bookmark to standalone page:
<Link href="/login">Full login page</Link>
```

### Honest Assessment of Pattern 4

- **What `?modal=login` gives you in Dinou:** Works over *every* page in the app, preserves the underlying page both on soft-nav **and** on `F5` reload (`/pricing?modal=login` reloads with `/pricing` still underneath — something Next.js `(.)` actually drops on `F5`!), supports browser `Back`/`Forward`, and triggers **`0` layout fetches**.
- **What only Next.js `(.)` Intercepting Routes can do:** Having the **exact path** `/login` (without a query string) render *two different UIs* for the exact same URL depending on navigation history (modal over `/pricing` on soft-nav vs. standalone page on `F5`).

---

## 6. Summary Equivalence Matrix

| Real-World UI Pattern | Next.js App Router | Dinou (`10.0.9`) Equivalent | Parity & Key Takeaway |
| --- | --- | --- | --- |
| **Persistent `@sidebar` / `@header` across siblings** | `@sidebar/default.tsx` | `@sidebar/page.tsx` | **100% parity** — Dinou avoids `default.tsx` and guarantees `0` layout fetches. |
| **Contextual `@panel` changing per subroute** | Single layout + `@panel/<subpath>/page.tsx` + `@panel/default.tsx` | Shell `layout.tsx` + `(overview)/` + 3-line sub-layouts with `@panel/page.tsx` (or direct composition in `page.tsx`) | **Functional parity** — Dinou trades 3-line sub-layouts for zero `default.tsx` 404s and simpler `O(1)` caching. |
| **Modal over a known list/gallery (`/photos` → `/photos/[id]`)** | `page.tsx` (gallery) + `@modal/(.)[id]/page.tsx` + `default.tsx` | Inverted: `@gallery/page.tsx` (background) + `page.tsx` (`null`) + `[id]/page.tsx` (`<Dialog>`) | **Simpler & faster in Dinou** — `0` layout fetches, gallery stays mounted and cached; F5 keeps modal-over-gallery UX. |
| **Global modal over any arbitrary page** | `@modal/(.)login/page.tsx` + `@modal/default.tsx` + `login/page.tsx` | `<GlobalModalHost />` in root `layout.tsx` driven by `?modal=login` + standalone `/login/page.tsx` | **URL-shape trade-off** — `?modal=login` works everywhere (even on F5) without `(.)` route-interception complexity; path-only `/login` dual rendering requires Intercepting Routes. |

---

## 7. Future Option

If Dinou ever decides to also support Next.js-style sub-routed `@slot/<subpath>/page.tsx` trees directly (preserving `0` layout fetches for regular root-only `@slot/page.tsx` layouts), the full layer-by-layer architectural blueprint across server matching, client routing, 3D caching/PPR, SSG, and `revalidateLayout()` is documented in [xx-fixes-10.0.10.md](./xx-fixes-10.0.10.md).
