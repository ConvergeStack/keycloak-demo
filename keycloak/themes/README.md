# Keycloak Login Themes

This folder contains all custom login themes for the enterprise-demo realm.
Two theme families live here, each designed for a different use case.

---

## Theme overview

| Theme | Parent | Purpose |
|---|---|---|
| `enterprise-pro` | `keycloak` | Fully custom login UI — dark brand panel, white form panel, custom layout and FTL templates |
| `enterprise-tokens` | `keycloak` | Thin wrapper — keeps KC's official UI, injects a CSS token system for easy re-skinning |
| `demo-client-brand` | `enterprise-tokens` | Example client brand — shows how any client overrides only the tokens it cares about |

---

## Theme 1 — `enterprise-pro`

A fully bespoke login experience with a two-column layout (brand panel + form panel).
Every page template (login, register, OTP, TOTP setup, forgot password, etc.) is
custom-written in FreeMarker.

**When to use:** When a deployment needs a completely custom UI that diverges significantly
from Keycloak's default layout.

**Maintenance:** Any Keycloak upgrade that changes core FTL variables or the
`registrationLayout` macro contract may require updating the FTL files in this theme.

---

## Theme 2 — `enterprise-tokens` + client brand children

This is the recommended approach for multi-client deployments. It extends Keycloak's
official v2 theme without replacing it, exposing a CSS custom-property token system
that child themes use for re-skinning.

### How it works

```
keycloak (official v2, PatternFly 4)
  └─ enterprise-tokens          ← adds 2 CSS files to <head>, changes nothing else
       └─ <client-brand>        ← overrides only the CSS tokens that differ
```

The two injected files, loaded after all PatternFly CSS:

- **`tokens-base.css`** — defines 35 semantic tokens (`--kcep-*`) with default values,
  then maps them to PatternFly variables (`--pf-global--*`). This is the design system.
- **`tokens-override.css`** — empty placeholder in `enterprise-tokens`. Each client
  theme replaces this file with their brand values.

Because `${url.resourcesPath}` in Keycloak always resolves to the **currently active
theme's** resource directory, the correct client `tokens-override.css` is picked up
automatically — no extra configuration needed.

---

## Onboarding a new client brand

### Step 1 — Copy the starter theme

```bash
# From the project root
cp -r keycloak/themes/demo-client-brand keycloak/themes/<client-name>
```

### Step 2 — Edit the token overrides

Open `keycloak/themes/<client-name>/login/resources/css/tokens-override.css`.

The file lists every available token as a commented-out line. Uncomment and change
only the values that differ from the enterprise defaults. Leave the rest commented —
the base defaults apply automatically.

**Minimum viable brand (colors + font):**

```css
:root {
  --kcep-color-primary:       #e63946;   /* brand red    */
  --kcep-color-primary-hover: #c1121f;
  --kcep-color-link:          #e63946;
  --kcep-color-link-hover:    #c1121f;

  --kcep-font-family:         'Inter', sans-serif;
  --kcep-font-family-heading: 'Inter', sans-serif;
}
```

That is a complete, valid override file. Everything else inherits the base.

**Common customisations:**

| Goal | Token(s) to uncomment |
|---|---|
| Change brand color | `--kcep-color-primary`, `--kcep-color-primary-hover` |
| Change font | `--kcep-font-family`, `--kcep-font-family-heading` |
| Increase text size | `--kcep-font-size-md` (base body size) |
| Sharper / flatter look | Set `--kcep-radius-sm: 0` and `--kcep-radius-md: 0` |
| Compact layout | Set `--kcep-spacer-unit: 3px` |
| Flat design (no shadows) | Set all `--kcep-shadow-*: none` |
| Dark page background | `--kcep-color-bg` |

### Step 3 — Verify theme.properties

`keycloak/themes/<client-name>/login/theme.properties` should contain exactly:

```properties
parent=enterprise-tokens
```

No other content is needed unless you are adding custom messages or scripts.

### Step 4 — Assign the theme to the client in Keycloak Admin

Themes are assigned **per-client** (not per-realm) in this setup:

1. Open **http://localhost:8080** → sign in as `admin / admin`
2. Switch to the **enterprise-demo** realm
3. Navigate to **Clients** → select your client
4. Open the **Advanced** tab
5. Under **Login Settings**, set **Login Theme** → `<client-name>`
6. Click **Save**

> No Keycloak restart is needed. Theme changes take effect on the next login page load.

---

## Available tokens (quick reference)

All tokens are defined with defaults in
`enterprise-tokens/login/resources/css/tokens-base.css`.
The file is the source of truth — refer to it for exact default values and descriptions.

### A1 — Brand Colors
| Token | Default | Purpose |
|---|---|---|
| `--kcep-color-primary` | `#0066cc` | Buttons, active states, focus rings |
| `--kcep-color-primary-hover` | `#004d99` | Button hover state |
| `--kcep-color-primary-active` | `#003366` | Button pressed state |
| `--kcep-color-link` | `#0066cc` | Hyperlinks |
| `--kcep-color-link-hover` | `#004d99` | Hyperlink hover |
| `--kcep-color-link-visited` | `#551a8b` | Visited links |

### A2 — Surface & Text
| Token | Default | Purpose |
|---|---|---|
| `--kcep-color-bg` | `#f0f0f0` | Outer page background |
| `--kcep-color-surface` | `#ffffff` | Login card background |
| `--kcep-color-text` | `#151515` | Primary body text |
| `--kcep-color-text-muted` | `#6a6e73` | Secondary / hint text |
| `--kcep-color-text-disabled` | `#aaabac` | Disabled element text |
| `--kcep-color-border` | `#d2d2d2` | Input and card borders |
| `--kcep-color-border-strong` | `#8a8d90` | Focused / active borders |

### A3 — Status Colors
| Token | Default |
|---|---|
| `--kcep-color-danger` | `#c9190b` |
| `--kcep-color-danger-bg` | `#faeae8` |
| `--kcep-color-success` | `#3e8635` |
| `--kcep-color-success-bg` | `#f3faf2` |
| `--kcep-color-warning` | `#f0ab00` |
| `--kcep-color-warning-bg` | `#fdf7e7` |
| `--kcep-color-info` | `#2b9af3` |
| `--kcep-color-info-bg` | `#e7f3fc` |

### A4 — Typography
| Token | Default | Purpose |
|---|---|---|
| `--kcep-font-family` | RedHatDisplay stack | Body and input text |
| `--kcep-font-family-heading` | RedHatDisplay stack | Headings |
| `--kcep-font-family-mono` | RedHatMono stack | Code / OTP inputs |
| `--kcep-font-size-xs` | `0.75rem` | 12px — tiny labels |
| `--kcep-font-size-sm` | `0.875rem` | 14px — helper text |
| `--kcep-font-size-md` | `1rem` | 16px — body / inputs |
| `--kcep-font-size-lg` | `1.125rem` | 18px — large body |
| `--kcep-font-size-xl` | `1.25rem` | 20px — card sub-heading |
| `--kcep-font-size-2xl` | `1.5rem` | 24px — page heading |
| `--kcep-font-size-3xl` | `1.75rem` | 28px — display heading |
| `--kcep-line-height` | `1.5` | Body line height |
| `--kcep-line-height-heading` | `1.3` | Heading line height |
| `--kcep-font-weight-normal` | `400` | Regular body |
| `--kcep-font-weight-medium` | `500` | Semi-emphasis |
| `--kcep-font-weight-bold` | `700` | Labels and headings |

### A5 — Shape
| Token | Default | Purpose |
|---|---|---|
| `--kcep-radius-sm` | `3px` | Inputs and small buttons |
| `--kcep-radius-md` | `6px` | Cards and modals |
| `--kcep-radius-pill` | `30px` | Full-round pill buttons |

### A6 — Spacing
| Token | Default | Resolves to |
|---|---|---|
| `--kcep-spacer-unit` | `4px` | Base unit — change this to scale everything |
| `--kcep-spacer-xs` | `1 × unit` | 4px |
| `--kcep-spacer-sm` | `2 × unit` | 8px |
| `--kcep-spacer-md` | `4 × unit` | 16px |
| `--kcep-spacer-lg` | `6 × unit` | 24px |
| `--kcep-spacer-xl` | `8 × unit` | 32px |
| `--kcep-spacer-2xl` | `12 × unit` | 48px |

### A7 — Shadows
| Token | Purpose |
|---|---|
| `--kcep-shadow-sm` | Subtle card lift |
| `--kcep-shadow-md` | Normal card elevation |
| `--kcep-shadow-lg` | Prominent elevation |

Set any shadow to `none` for a flat, shadow-free design.

---

## Upgrade procedure (when Keycloak upgrades)

The upgrade surface for the `enterprise-tokens` system is a single file and a
single code block.

1. Get the new `template.ftl` from the upstream Keycloak repository:
   `themes/src/main/resources/theme/keycloak/login/template.ftl`

2. Diff it against `enterprise-tokens/login/template.ftl`.

3. Re-apply the two `<link>` tags from the `ENTERPRISE-TOKENS INJECTION` block
   (clearly marked with banner comments in the file) into the new version.

4. Optionally check `tokens-base.css` Section B (PatternFly mappings) against the
   PatternFly changelog — variable renames are rare but possible on major PF versions.

**Nothing in the child client themes (`<client-name>/`) ever needs to change on a
Keycloak upgrade.**

---

## Folder structure reference

```
keycloak/themes/
├── README.md                          ← you are here
│
├── enterprise-pro/                    ← fully custom UI theme
│   └── login/
│       ├── theme.properties           (parent=keycloak)
│       ├── template.ftl               (custom two-column layout)
│       ├── login.ftl
│       ├── register.ftl
│       ├── login-otp.ftl
│       ├── login-reset-password.ftl
│       ├── login-update-password.ftl
│       ├── login-verify-email.ftl
│       ├── login-config-totp.ftl
│       ├── login-page-expired.ftl
│       ├── error.ftl
│       ├── info.ftl
│       ├── messages/
│       │   └── messages_en.properties
│       └── resources/css/
│           └── login.css
│
├── enterprise-tokens/                 ← token-system base (extend this for new clients)
│   └── login/
│       ├── theme.properties           (parent=keycloak)
│       ├── template.ftl               (KC copy + 2-line injection, see upgrade notes)
│       └── resources/css/
│           ├── tokens-base.css        (35 tokens + PatternFly mappings — the design system)
│           └── tokens-override.css    (empty placeholder — clients replace this file)
│
└── demo-client-brand/                 ← example child brand (copy this for new clients)
    └── login/
        ├── theme.properties           (parent=enterprise-tokens)
        └── resources/css/
            └── tokens-override.css    (only the tokens that differ from base)
```
