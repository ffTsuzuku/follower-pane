const fs = require('fs');

const mainTsPath = 'main.ts';
let tsContent = fs.readFileSync(mainTsPath, 'utf8');

tsContent = tsContent.replace(
  "private lastRightClickedEl: HTMLElement | null = null;",
  "private lastRightClickTarget: HTMLElement | null = null;"
);

tsContent = tsContent.replace(
  "this.lastRightClickedEl = evt.target as HTMLElement;",
  "this.lastRightClickTarget = evt.target as HTMLElement;\n      this.tryHandleReadingModeContextMenu(evt);"
);

// We need to inject tryHandleReadingModeContextMenu, findLinkElement, getLinkHref, extractWikiLinkAt
// Let's just create a new main.ts with all the proper TS typings.
