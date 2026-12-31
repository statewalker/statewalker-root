# Named styles, the assistant's page and a person's own look

**Status**: accepted, 2026-12-31. The human chose "Styles and the assistant layout" after an
exploration of how the page could look like Gemini, Claude, Cloudflare OS or ChatGPT. Spec
[statewalker-root#1210](https://github.com/statewalker/statewalker-root/issues/1210). It amends
[rtl-and-white-labelling](2026-12-19-rtl-and-white-labelling.md) §5 (the typed brand).

## Context

Applications have to look like products of different makers: a reading assistant (Claude), a plain
one (ChatGPT), an operations tool (Cloudflare OS), a soft one for everyone (Gemini). The brand of
2026-12-19 changes the accent, tokens and fonts, but each application had to find some forty colours
that work together, in two themes; corners, sizes and line widths were fixed; and every application
had the workbench's page, whose icons and panels suit those who work in files, not those who
start with a conversation.

## Decision

1. **Three parts, all the application's.** The *brand* says who it is, the *style* what it is drawn
   with, the *frame* how its page is arranged. They are fields of `application.ts`, applied by the
   page from `describe()` with no build. A fragment brings none of them.
2. **Four styles, with names of our own**: `paper`, `mono`, `ember`, `aurora`
   (`Application.branding.style`). A style is a set of values for shadcn/ui's tokens, our few added
   ones (bars, selection, shapes) and fonts under an open licence. No maker's name, logo or font is
   used. Every text of a style has a contrast of 4.5:1 or more; a test keeps it.
3. **The brand goes before the style, value by value.** `accent` is optional when a style is named.
   Given `sidebar` and `sidebar-foreground` alone, the page makes the bars' other colours from the
   two, so dark bars take two values. Without a style, a page is drawn as before.
4. **Two frames**: `workbench` (the default) and `assistant`, chosen by the application, not by a
   person. The assistant's page has a column of names (zone `column`, which a workbench reads as
   its side), one conversation in the middle, and what it opens beside it. The same fragments run in
   both.
5. **A person's own look is offered by the application** (`branding.personal`: which styles, and
   whether the accent). Name, logo and icon stay. An accent that would make text unreadable is drawn
   darker or lighter, and the settings say so. A person's choice, the theme's included (light, dark
   or as the system), goes before the workspace's value.

## Considered

- **Brand settings alone**: cheapest, but the forty colours stay every application's work.
- **Themes contributed by fragments**: refused in 2026-12-19, and still: two fragments would decide
  one page.
- **A theme editor, or any shadcn theme pasted in**: `tokens` already takes such a theme's colours;
  an editor waits for someone who asks.
- **The frame as a person's setting**: saved places of views differ between the two, and an
  application is designed for one.

## Consequences

- Views take the style's shapes by class (`rounded-control`, `rounded-row`, `rounded-message`,
  `bg-selected`) and name no colour; the guide's page "Look and brand" says it to authors.
- A new style is a table of values and must pass the contrast test; pictures of an application in
  every style are taken by one command, and are looked at when a style or a shared component changes.
- Built in four pull requests of statewalker-platform: styles
  ([#1211](https://github.com/statewalker/statewalker-root/issues/1211)), the assistant's page
  (#1212), the settings (#1213), the pictures, the template's brand and the guide (#1214).
