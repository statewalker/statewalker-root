# Right-to-left languages and white-labelled applications

**Status**: accepted, 2026-12-19. Decided by the human on
[statewalker-root#209](https://github.com/statewalker/statewalker-root/issues/209), round 1: "yes
to all for #209". It amends [fragment-manifest-and-extension-points](2026-11-18-fragment-manifest-and-extension-points.md)
§7 (the brand is the application's, typed) and
[kernel-and-core-fragments](2026-11-20-kernel-and-core-fragments.md) (no `branding` or `themes`
points; `system.appearance` stays retired). The 2026-12-04 answers on #209 are superseded where
this ADR differs. §5 is amended by
[styles-frames-and-personal-look](2026-12-31-styles-frames-and-personal-look.md): the accent is
optional with a named style, and a brand also holds shapes, a greeting and what a person may change.

## Context

The research on statewalker-platform 154287e (record on #209) found:

- l10n is per fragment, with sidecars (`<id>.l10n`, `<id>.l10n-<locale>`) and per-locale assets;
  de, fr and ru ship; no right-to-left locale exists, and the page sets `lang` but never `dir`.
- The UI code uses physical utilities (left/right) about 75 times and logical ones never; Tailwind
  v4.3 offers logical utilities and the `rtl:` variant without a plugin.
- Workbench zones are already logical (`main | side | aside | settings`); one function, `placeOf`,
  maps them to Dockview positions. `SurfaceGroup.direction` (`"right" | "below"`) is physical.
  Saved layouts live in the browser's localStorage, not the profile.
- The installed Dockview (8.9) has no right-to-left code; its sashes are placed with `style.left`.
- `system.appearance`, `brandSchema` and the branding and themes points were retired (#760).
  `Application.branding` is an untyped `Record<string,string>`; every app sets `title` and `accent`.
- The only way to reword a platform text is a host-catalog single-locale sidecar, which wins over
  everything, the vault and consent texts included.
- Platform names appear on screen ("CellB in this tab", the runtime id badge, the MCP server name).

## Decision

### Right-to-left

1. **Direction from the locale.** The page sets `dir` next to `lang`, from the locale it already
   receives: `Intl.Locale(locale).getTextInfo().direction`, falling back to a fixed list (ar, he,
   fa, ur). No reload, no new setting.
2. **Zones and layouts.** `side` and `aside` stay; `placeOf` swaps them under right-to-left.
   `SurfaceGroup.direction` becomes `"end" | "below"`; `"right"` is read as `"end"` for one release.
   Saved layouts are keyed by direction (`…:<mode>:rtl`), so nothing migrates.
3. **Dockview.** A small prototype first. If Dockview misbehaves under `dir="rtl"`, the dock
   container stays left-to-right, panel contents and tab strips follow the document's direction, and
   only zone placement is mirrored. *Amended 2026-12-19 after the prototype
   ([#912](https://github.com/statewalker/statewalker-root/issues/912), confirmed by the human): tab
   strips also stay left-to-right. Under a mirrored tab strip, Dockview inserts a dropped tab on the
   wrong side and does not scroll the active tab into view. So Dockview's container, groups and tab
   strips are `dir="ltr"`, each tab label is `dir="auto"`, panel contents follow the document, and
   only zone placement is mirrored (decision 2).*
4. **Logical CSS, icons and keys.** `ui.view.shadcn`, `core.workbench.view-shadcn` (its `styles.css`
   included) and our fragments' clients use logical utilities and properties;
   `tests/architecture.test.ts` refuses new physical ones, with an exception list that may only
   shrink. Directional icons mirror in one place, `Icon()`. ArrowLeft and ArrowRight swap in trees
   and lists. One right-to-left locale fixture is tested on the page.

### White-labelling

5. **A typed brand.** `Application.branding` becomes
   `{ title, accent, logo?, favicon?, tokens?: { light, dark }, fonts? }`. The page applies it from
   `describe()`: tokens as CSS variables on `:root` and `.dark`, the favicon, the logo in the header.
   The layout stays in `Application.layout`. Build-time overrides in an app's own `web/styles.css`
   stay allowed for fully branded builds such as SandClaw's.
6. **Rewording platform texts.** An application may declare `messages` that reword `system.*`
   chrome keys, resolved above language packs; the application is trusted because the host ships
   it. Vault, consent, access and permission keys are **protected**: they can be translated, never
   reworded; a test enforces it, and a single-locale sidecar in the default locale does not override
   them. Fragments cannot contribute a brand.
7. **Platform names on screen.** "CellB in this tab" becomes brand-neutral ("in this tab"). A
   branded application may hide the runtime id badge. The MCP server name comes from the
   application. Protocol and storage identifiers (`x-statewalker-peer`, `statewalker.layout:`, the
   vault's key-derivation info, the files MIME type) are not brandable: renaming them breaks data.

## Consequences

- A spec on statewalker-root, cut into tickets: right-to-left first (decisions 1–4, the Dockview
  prototype before 2's placement work), then the brand (5–7).
- The minimal-core ADR's page options mention `brand`, while the code reads it from `describe()`;
  decision 5 keeps `describe()` as the source, and the minimal-core text is read that way.
- Third-party fragments are asked, not forced, to use logical CSS; ours are checked.
