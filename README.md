# Follower Pane

An [Obsidian](https://obsidian.md) plugin that lets you explore linked notes without ever losing your place.

Inspired by Vivaldi's Follower Tab feature.

![Follower Pane Demo](assets/follower-pane-demo.gif)

---

## The Problem

You're reading a note. There's an interesting link. You click it. Twenty minutes later you're three notes deep and you've lost the thread entirely.

## The Solution

Right-click any internal link and open it as a **Follower Pane** — a split view that sits right alongside your original note. From that point on, every internal link you click in your original note loads in the follower pane automatically. Your original note stays exactly where it was.

Your anchor note becomes a home base. You can explore freely because you always know where you are.

---

## Features

- **Right-click any internal link** to open it in a follower pane, split vertically (side by side) or horizontally (stacked)
- **Automatic routing** — once a follower pane is open, all internal link clicks in your anchor note load there without any extra steps
- **Self-contained follower** — links you click *inside* the follower pane load within the follower pane itself
- **"Follower Pane" banner indicator** on the follower pane so you always know which pane is which
- **Graceful teardown** — the relationship ends cleanly when you close the follower pane or navigate away from the anchor note
- Works in **Reading mode**, **Live Preview**, and **Source mode**

---

## Installation

### Manual (current)

1. Download `main.js` and `manifest.json` from the latest release
2. In your vault, create the folder `.obsidian/plugins/follower-pane/`
3. Place both files inside that folder
4. Open Obsidian → Settings → Community Plugins → enable **Follower Pane**

> Community plugin store submission is planned.

---

## How to Use

1. Open any note that contains internal links (`[[Like This]]`)
2. **Right-click** a link
3. Choose one of:
   - **Open in Follower Pane | Side by side →** — opens to the right
   - **Open in Follower Pane | Stacked ↓** — opens below
4. The linked note opens in the new pane. From here, every internal link you click in your original note will load in that follower pane automatically
5. Keep reading your anchor note. Follow links freely. Come back whenever you want

### Ending the relationship

The follower relationship ends automatically when:
- You **close the follower pane**
- You **navigate away** from the anchor note (via file explorer, quick switcher, search, etc.)

To start a new follower session, just right-click another link.

---

## Behavior Reference

| Action | Result |
|---|---|
| Right-click internal link in anchor | Opens follower pane (your choice of direction) |
| Click internal link in anchor | Loads in follower pane |
| Click internal link in follower | Loads within follower pane |
| Close follower pane | Relationship ends |
| Navigate anchor note away | Relationship ends |
| Right-click a second follower option | Replaces existing follower pane |
| External URL in anchor | Opens normally (not routed to follower) |

---

## Compatibility

- Obsidian **0.15.0** and above
- Desktop and mobile

---

## Development

```bash
# Clone the repo and install dev dependencies
npm install

# Compile main.ts → main.js
node build.js
```

Built with [esbuild](https://esbuild.github.io/). No runtime dependencies — everything is bundled into `main.js`.

To test locally, copy `main.js` and `manifest.json` into your vault's `.obsidian/plugins/follower-pane/` folder and reload Obsidian. Enable the "Reload app without saving" command or use the [Hot Reload](https://github.com/pjeby/hot-reload) plugin during development.

---

## Contributing

Bug reports and pull requests are welcome. When reporting an issue, please include:
- Your Obsidian version
- Which editor mode you were using (Reading / Live Preview / Source)
- Any "Follower Pane" log lines from the developer console (Ctrl+Shift+I / Cmd+Option+I)

---

## License

MIT
