# CLAUDE.md — Follower Pane Obsidian Plugin

## Project Overview
An Obsidian plugin that implements a "Follower Pane" feature inspired by Vivaldi's Follower Tab. The user right-clicks an internal link and opens it in a split pane. That pane becomes the "follower" — all subsequent internal link clicks in the original (anchor) pane automatically load in the follower pane, keeping the anchor in place.

## Architecture

### Single-file plugin
- `main.ts` — all plugin logic, compiled to `main.js` via esbuild
- `manifest.json` — Obsidian plugin metadata
- No settings tab (no user-configurable settings currently)
- Styles are injected at runtime via `injectStyles()`, not a separate `styles.css`

### Core Concepts

**Anchor Leaf** — the pane where the user right-clicked the link. Not locked; the user can navigate away from it, which ends the relationship.

**Follower Leaf** — the split pane that opens to the right (vertical split) or bottom (horizontal split). Has a purple dot indicator on its tab header. Receives all internal link clicks from the anchor.

**Relationship** — the active anchor↔follower pairing, stored in `this.relationship: FollowerRelationship | null`. Ends when:
- The follower pane is closed (detected via `layout-change`)
- The anchor pane navigates to a different file (detected by monkey-patching `anchorLeaf.openFile`)

### Key Implementation Details

**Two context menu entry points** (Obsidian has different mechanisms by mode):
- **Live Preview / Source mode** → `editor-menu` workspace event
- **Reading / Preview mode** → DOM `contextmenu` event intercepted in capture phase; Obsidian's native reading-mode link menu is replaced with a custom `Menu` that replicates standard options + adds follower items

**Link detection uses two strategies** (run in order):
1. DOM: `evt.target.closest('.internal-link')` or `closest('[data-href]')` — works for rendered links
2. Cursor: regex parse of `[[wikilink]]` pattern at `editor.getCursor()` position — works when cursor is on raw link text in Live Preview

**Click interception** on anchor pane uses a capture-phase `addEventListener('click', handler, true)` on `anchorLeaf.view.containerEl`. This fires before Obsidian's own link handler and calls `evt.preventDefault()` + `evt.stopPropagation()` to suppress normal navigation.

**Monkey-patching** `anchorLeaf.openFile` detects when the user navigates the anchor pane away via external means (file explorer, quick switcher, search). The original is stored as `anchorLeaf.__followerOriginalOpenFile` and restored on cleanup.

**Only one relationship at a time.** Opening a new follower replaces the old one (no detach of old follower — it stays open but is no longer a follower).

**Only internal links** are routed to the follower. External URLs are not intercepted.

## Build

```bash
npm install          # only needed once for dev dependencies
node build.js        # compiles main.ts → main.js via esbuild
```

esbuild config externalizes: `obsidian`, `electron`, all `@codemirror/*` and `@lezer/*` packages.

Output: `main.js` (CJS format, inline sourcemaps).

## Installing into Obsidian

Copy `main.js` and `manifest.json` into:
```
<vault>/.obsidian/plugins/follower-pane/
```
Then enable in Settings → Community Plugins.

## Debugging

All significant events log to the browser console prefixed with `[FollowerPane]`. Open the Obsidian dev console (Ctrl+Shift+I / Cmd+Option+I) to trace:
- `contextmenu` target class names
- Which link detection strategy succeeded
- Relationship lifecycle events (established, ended, follower closed, anchor navigated)

## Known Constraints / Edge Cases

- **One follower at a time** — right-clicking a second follower option replaces the existing one
- **Multiple existing panes** — always opens a third pane rather than reusing an existing one
- **Cursor on raw link text** — the cursor-based detection handles this but requires the cursor to be within the `[[...]]` span
- **`tabHeaderEl`** is an internal (non-public) Obsidian API — stable in practice but not guaranteed across major Obsidian versions
- **`createLeafBySplit`** direction: `'vertical'` = side by side, `'horizontal'` = top/bottom

## Future Improvements to Consider
- Settings tab: configurable dot color, default split direction
- Visual distinction on anchor pane header as well
- Support for right-click in source mode when cursor is not on a link (show menu only if cursor is on a link)
- Handle embedded notes (`![[link]]`) — currently not intercepted
