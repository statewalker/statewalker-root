# An editor declares its tools once, and the page draws them

**Status**: accepted, 2027-01-01. The human chose "One system, the page draws the tools" from the
exploration [statewalker-root#1288](https://github.com/statewalker/statewalker-root/issues/1288)
([its page](../pages/2027-01-01-toolbars-ribbons-palettes/index.html)).

## Context

Editors of texts show their tools in a bar or a ribbon at the top; editors of pictures, maps and 3D
in palettes and panels beside or over the canvas. Fragments for maps and vector images are planned,
and the bar over today's editors fills up. An editor already gives the page one list of tools
(`EditorTool`), from which the page draws the bar over the document, the menus and the keys. But the
list knows buttons and switches alone. Zoom, page and style are drawn by each view, so the page can't
put them in a menu or a phone's bar. Only the rich text editor has tools at the selection, by itself.

## Decision

1. **There are five kinds of tools:** in the hand (it stays until another is taken: a pen), done
   once (save), a value (a colour, a zoom), the parts of the document (layers, headings), and those
   at the selection. An editor declares which kind a tool is, never where it stands.
2. **The page decides where a tool stands**, by its kind and the room: the bar over the document, a
   strip at the canvas's edge, a panel, beside the selection, the foot of a phone.
3. **Large panels are docked, small palettes may float**, and floating is the person's choice, kept
   for them. What floats stays inside the document's area and can be moved and docked by keyboard.
4. **A panel exists once for all editors** and follows the document in front, as the Outline does:
   Properties, and Layers, which is the Outline with parts to hide, lock and reorder.
5. **In a text nothing appears by itself over the words** (the human, 2027-01-01: "contextual
   toolbars should not cover the text on focus"). A handle beside the paragraph, as in Notion and
   TipTap, opens its tools on a click, and they stay clear of the paragraph. On a canvas the tools
   stand beside the selected shape.
6. **Everything is in the menus too.** A tool that can't work now is greyed, not removed. Only the
   tools at the selection come and go.

## Considered

- **The toolbar improved**: enough for texts; maps and drawings would need their own solution.
- **A ribbon**: good names, but tabs part what drawing needs together, and it is three times as high
  in the mock-up. It stays possible as another way to draw the same groups.
- **Floating palettes everywhere**: they cover the document and don't fit a phone. Figma floated its
  panels in 2024 and docked them again, since they slowed people down.
- **The fragment says where**: editors by different authors would differ, and a phone could not
  rearrange them.

## Consequences

- Editors move the controls they draw in the bar into their list.
- A tool's value needs types the page can draw; a new type is a change of the SDK.
- Built in five steps, each useful alone; the last is an editor of SVG images, as the proof.
