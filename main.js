"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// main.ts
var main_exports = {};
__export(main_exports, {
  default: () => FollowerPanePlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian = require("obsidian");
var FollowerPanePlugin = class extends import_obsidian.Plugin {
  constructor() {
    super(...arguments);
    this.relationship = null;
    this.lastRightClickTarget = null;
  }
  async onload() {
    console.log("Follower Pane plugin loaded");
    this.registerDomEvent(document, "contextmenu", (evt) => {
      this.lastRightClickTarget = evt.target;
      this.tryHandleReadingModeContextMenu(evt);
    }, true);
    this.registerEvent(
      this.app.workspace.on("editor-menu", this.handleEditorMenu.bind(this))
    );
    this.registerEvent(
      this.app.workspace.on("layout-change", this.handleLayoutChange.bind(this))
    );
    this.injectStyles();
  }
  // ─── Reading Mode Context Menu ────────────────────────────────────────────────
  tryHandleReadingModeContextMenu(evt) {
    const activeView = this.app.workspace.getActiveViewOfType(import_obsidian.MarkdownView);
    if (!activeView) return;
    if (activeView.getMode && activeView.getMode() !== "preview") return;
    const target = evt.target;
    const linkEl = this.findLinkElement(target);
    if (!linkEl) return;
    const href = this.getLinkHref(linkEl);
    if (!href) return;
    evt.preventDefault();
    evt.stopImmediatePropagation();
    const anchorLeaf = activeView.leaf;
    const sourcePath = activeView.file?.path ?? "";
    const menu = new import_obsidian.Menu();
    menu.addItem(
      (item) => item.setTitle("Open link").setIcon("go-to-file").onClick(() => {
        this.app.workspace.openLinkText(href, sourcePath, false);
      })
    );
    menu.addItem(
      (item) => item.setTitle("Open in new tab").setIcon("file-plus").onClick(() => {
        this.app.workspace.openLinkText(href, sourcePath, "tab");
      })
    );
    menu.addItem(
      (item) => item.setTitle("Open to the right").setIcon("separator-vertical").onClick(() => {
        this.app.workspace.openLinkText(href, sourcePath, "split");
      })
    );
    menu.addSeparator();
    this.addFollowerMenuItems(menu, href, anchorLeaf);
    menu.showAtMouseEvent(evt);
  }
  // ─── Editor Context Menu (Live Preview + Source Mode) ─────────────────────────
  handleEditorMenu(menu, editor, info) {
    let href = "";
    if (this.lastRightClickTarget) {
      const linkEl = this.findLinkElement(this.lastRightClickTarget);
      if (linkEl) {
        href = this.getLinkHref(linkEl);
      }
    }
    if (!href) {
      try {
        const cursor = editor.getCursor();
        const line = editor.getLine(cursor.line);
        href = this.extractWikiLinkAt(line, cursor.ch);
      } catch (e) {
      }
    }
    if (!href) {
      return;
    }
    const leaf = info instanceof import_obsidian.MarkdownView ? info.leaf : this.app.workspace.activeLeaf;
    if (!leaf) return;
    menu.addSeparator();
    this.addFollowerMenuItems(menu, href, leaf);
  }
  // ─── Shared Menu Items ────────────────────────────────────────────────────────
  addFollowerMenuItems(menu, href, anchorLeaf) {
    menu.addItem((item) => {
      item.setTitle("Open in Follower Pane | Side by side \u2192").setIcon("layout-columns").onClick(() => this.openFollower(href, anchorLeaf, "vertical"));
    });
    menu.addItem((item) => {
      item.setTitle("Open in Follower Pane | Stacked \u2193").setIcon("layout-rows").onClick(() => this.openFollower(href, anchorLeaf, "horizontal"));
    });
  }
  // ─── Link Detection Helpers ───────────────────────────────────────────────────
  findLinkElement(el) {
    return el.closest(".internal-link") || el.closest("[data-href]");
  }
  getLinkHref(el) {
    return el.getAttribute("data-href") || el.getAttribute("href") || "";
  }
  extractWikiLinkAt(line, ch) {
    const regex = /\[\[([^\]|#]+)(?:[|#][^\]]*)?\]\]/g;
    let match;
    while ((match = regex.exec(line)) !== null) {
      if (ch >= match.index && ch <= match.index + match[0].length) {
        return match[1].trim();
      }
    }
    return "";
  }
  // ─── Open Follower ────────────────────────────────────────────────────────────
  async openFollower(target, anchorLeaf, direction) {
    if (this.relationship) {
      this.endRelationship(false);
    }
    const followerLeaf = this.app.workspace.createLeafBySplit(
      anchorLeaf,
      direction,
      false
    );
    const anchorFile = anchorLeaf.view?.file;
    const sourcePath = anchorFile ? anchorFile.path : "";
    const file = this.app.metadataCache.getFirstLinkpathDest(target, sourcePath);
    if (file) {
      await followerLeaf.openFile(file);
    }
    const anchorEl = anchorLeaf.view.containerEl;
    const clickHandler = async (evt) => {
      const el = evt.target;
      const link = this.findLinkElement(el);
      if (!link || !this.relationship) return;
      evt.preventDefault();
      evt.stopPropagation();
      const href = this.getLinkHref(link);
      if (!href) return;
      const anchorFile2 = this.relationship.anchorLeaf.view?.file;
      const sp = anchorFile2 ? anchorFile2.path : "";
      const dest = this.app.metadataCache.getFirstLinkpathDest(href, sp);
      if (dest) {
        await this.relationship.followerLeaf.openFile(dest);
        this.app.workspace.setActiveLeaf(this.relationship.anchorLeaf, { focus: false });
      }
    };
    anchorEl.addEventListener("click", clickHandler, true);
    const originalOpenFile = anchorLeaf.openFile.bind(anchorLeaf);
    anchorLeaf.__followerOriginalOpenFile = originalOpenFile;
    anchorLeaf.openFile = async (file2, state) => {
      this.endRelationship(false);
      anchorLeaf.openFile = originalOpenFile;
      delete anchorLeaf.__followerOriginalOpenFile;
      return originalOpenFile(file2, state);
    };
    this.relationship = { anchorLeaf, followerLeaf, anchorClickHandler: clickHandler };
    this.addFollowerIndicator(followerLeaf);
  }
  // ─── Layout Change ────────────────────────────────────────────────────────────
  handleLayoutChange() {
    if (!this.relationship) return;
    let followerExists = false;
    this.app.workspace.iterateAllLeaves((leaf) => {
      if (leaf === this.relationship?.followerLeaf) {
        followerExists = true;
      }
    });
    if (!followerExists) {
      this.endRelationship(false);
    }
  }
  // ─── End Relationship ────────────────────────────────────────────────────────
  endRelationship(detachFollower) {
    if (!this.relationship) return;
    const { anchorLeaf, followerLeaf, anchorClickHandler } = this.relationship;
    anchorLeaf.view.containerEl.removeEventListener("click", anchorClickHandler, true);
    if (anchorLeaf.__followerOriginalOpenFile) {
      anchorLeaf.openFile = anchorLeaf.__followerOriginalOpenFile;
      delete anchorLeaf.__followerOriginalOpenFile;
    }
    this.removeFollowerIndicator();
    if (detachFollower) {
      followerLeaf.detach();
    }
    this.relationship = null;
  }
  // ─── Visual Indicator ────────────────────────────────────────────────────────
  addFollowerIndicator(leaf) {
    this.removeFollowerIndicator();
    const banner = document.createElement("div");
    banner.classList.add("follower-pane-banner");
    banner.setText("Follower Pane");
    leaf.view.containerEl.appendChild(banner);
  }
  removeFollowerIndicator() {
    document.querySelectorAll(".follower-pane-banner").forEach((el) => el.remove());
  }
  // ─── Styles ──────────────────────────────────────────────────────────────────
  injectStyles() {
    const existing = document.getElementById("follower-pane-styles");
    if (existing) existing.remove();
    const style = document.createElement("style");
    style.id = "follower-pane-styles";
    style.textContent = `
      .follower-pane-banner {
        position: absolute;
        top: 16px;
        left: 16px;
        z-index: 100;
        padding: 4px 10px;
        border-radius: 12px;
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.04em;
        background-color: var(--interactive-accent);
        color: var(--text-on-accent);
        pointer-events: none;
        opacity: 0.85;
      }

    `;
    document.head.appendChild(style);
  }
  // ─── Cleanup ─────────────────────────────────────────────────────────────────
  onunload() {
    console.log("Follower Pane plugin unloaded");
    this.endRelationship(false);
    document.getElementById("follower-pane-styles")?.remove();
  }
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsibWFpbi50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHsgUGx1Z2luLCBXb3Jrc3BhY2VMZWFmLCBNZW51LCBFZGl0b3IsIE1hcmtkb3duVmlldywgVEZpbGUsIHNldEljb24gfSBmcm9tICdvYnNpZGlhbic7XG5cbmludGVyZmFjZSBGb2xsb3dlclJlbGF0aW9uc2hpcCB7XG4gIGFuY2hvckxlYWY6IFdvcmtzcGFjZUxlYWY7XG4gIGZvbGxvd2VyTGVhZjogV29ya3NwYWNlTGVhZjtcbiAgYW5jaG9yQ2xpY2tIYW5kbGVyOiAoZXZ0OiBNb3VzZUV2ZW50KSA9PiB2b2lkO1xufVxuXG5leHBvcnQgZGVmYXVsdCBjbGFzcyBGb2xsb3dlclBhbmVQbHVnaW4gZXh0ZW5kcyBQbHVnaW4ge1xuICBwcml2YXRlIHJlbGF0aW9uc2hpcDogRm9sbG93ZXJSZWxhdGlvbnNoaXAgfCBudWxsID0gbnVsbDtcbiAgcHJpdmF0ZSBsYXN0UmlnaHRDbGlja1RhcmdldDogSFRNTEVsZW1lbnQgfCBudWxsID0gbnVsbDtcblxuICBhc3luYyBvbmxvYWQoKSB7XG4gICAgY29uc29sZS5sb2coJ0ZvbGxvd2VyIFBhbmUgcGx1Z2luIGxvYWRlZCcpO1xuXG4gICAgLy8gVHJhY2sgcmlnaHQtY2xpY2tzIHNvIHdlIGtub3cgd2hpY2ggZWxlbWVudCB0cmlnZ2VyZWQgdGhlIGNvbnRleHQgbWVudVxuICAgIHRoaXMucmVnaXN0ZXJEb21FdmVudChkb2N1bWVudCwgJ2NvbnRleHRtZW51JywgKGV2dDogTW91c2VFdmVudCkgPT4ge1xuICAgICAgdGhpcy5sYXN0UmlnaHRDbGlja1RhcmdldCA9IGV2dC50YXJnZXQgYXMgSFRNTEVsZW1lbnQ7XG4gICAgICB0aGlzLnRyeUhhbmRsZVJlYWRpbmdNb2RlQ29udGV4dE1lbnUoZXZ0KTtcbiAgICB9LCB0cnVlKTtcblxuICAgIC8vIEhvb2sgaW50byB0aGUgZWRpdG9yIGNvbnRleHQgbWVudVxuICAgIHRoaXMucmVnaXN0ZXJFdmVudChcbiAgICAgIHRoaXMuYXBwLndvcmtzcGFjZS5vbignZWRpdG9yLW1lbnUnLCB0aGlzLmhhbmRsZUVkaXRvck1lbnUuYmluZCh0aGlzKSlcbiAgICApO1xuXG4gICAgLy8gRGV0ZWN0IGZvbGxvd2VyIHBhbmUgYmVpbmcgY2xvc2VkIHZpYSBsYXlvdXQgY2hhbmdlc1xuICAgIHRoaXMucmVnaXN0ZXJFdmVudChcbiAgICAgIHRoaXMuYXBwLndvcmtzcGFjZS5vbignbGF5b3V0LWNoYW5nZScsIHRoaXMuaGFuZGxlTGF5b3V0Q2hhbmdlLmJpbmQodGhpcykpXG4gICAgKTtcblxuICAgIHRoaXMuaW5qZWN0U3R5bGVzKCk7XG4gIH1cblxuICAvLyBcdTI1MDBcdTI1MDBcdTI1MDAgUmVhZGluZyBNb2RlIENvbnRleHQgTWVudSBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcblxuICB0cnlIYW5kbGVSZWFkaW5nTW9kZUNvbnRleHRNZW51KGV2dDogTW91c2VFdmVudCkge1xuICAgIGNvbnN0IGFjdGl2ZVZpZXcgPSB0aGlzLmFwcC53b3Jrc3BhY2UuZ2V0QWN0aXZlVmlld09mVHlwZShNYXJrZG93blZpZXcpO1xuICAgIGlmICghYWN0aXZlVmlldykgcmV0dXJuO1xuXG4gICAgaWYgKGFjdGl2ZVZpZXcuZ2V0TW9kZSAmJiBhY3RpdmVWaWV3LmdldE1vZGUoKSAhPT0gJ3ByZXZpZXcnKSByZXR1cm47XG5cbiAgICBjb25zdCB0YXJnZXQgPSBldnQudGFyZ2V0IGFzIEhUTUxFbGVtZW50O1xuICAgIGNvbnN0IGxpbmtFbCA9IHRoaXMuZmluZExpbmtFbGVtZW50KHRhcmdldCk7XG4gICAgaWYgKCFsaW5rRWwpIHJldHVybjtcblxuICAgIGNvbnN0IGhyZWYgPSB0aGlzLmdldExpbmtIcmVmKGxpbmtFbCk7XG4gICAgaWYgKCFocmVmKSByZXR1cm47XG5cbiAgICBldnQucHJldmVudERlZmF1bHQoKTtcbiAgICBldnQuc3RvcEltbWVkaWF0ZVByb3BhZ2F0aW9uKCk7XG5cbiAgICBjb25zdCBhbmNob3JMZWFmID0gYWN0aXZlVmlldy5sZWFmO1xuICAgIGNvbnN0IHNvdXJjZVBhdGggPSBhY3RpdmVWaWV3LmZpbGU/LnBhdGggPz8gJyc7XG5cbiAgICBjb25zdCBtZW51ID0gbmV3IE1lbnUoKTtcblxuICAgIG1lbnUuYWRkSXRlbSgoaXRlbSkgPT5cbiAgICAgIGl0ZW1cbiAgICAgICAgLnNldFRpdGxlKCdPcGVuIGxpbmsnKVxuICAgICAgICAuc2V0SWNvbignZ28tdG8tZmlsZScpXG4gICAgICAgIC5vbkNsaWNrKCgpID0+IHtcbiAgICAgICAgICB0aGlzLmFwcC53b3Jrc3BhY2Uub3BlbkxpbmtUZXh0KGhyZWYsIHNvdXJjZVBhdGgsIGZhbHNlKTtcbiAgICAgICAgfSlcbiAgICApO1xuXG4gICAgbWVudS5hZGRJdGVtKChpdGVtKSA9PlxuICAgICAgaXRlbVxuICAgICAgICAuc2V0VGl0bGUoJ09wZW4gaW4gbmV3IHRhYicpXG4gICAgICAgIC5zZXRJY29uKCdmaWxlLXBsdXMnKVxuICAgICAgICAub25DbGljaygoKSA9PiB7XG4gICAgICAgICAgdGhpcy5hcHAud29ya3NwYWNlLm9wZW5MaW5rVGV4dChocmVmLCBzb3VyY2VQYXRoLCAndGFiJyk7XG4gICAgICAgIH0pXG4gICAgKTtcblxuICAgIG1lbnUuYWRkSXRlbSgoaXRlbSkgPT5cbiAgICAgIGl0ZW1cbiAgICAgICAgLnNldFRpdGxlKCdPcGVuIHRvIHRoZSByaWdodCcpXG4gICAgICAgIC5zZXRJY29uKCdzZXBhcmF0b3ItdmVydGljYWwnKVxuICAgICAgICAub25DbGljaygoKSA9PiB7XG4gICAgICAgICAgdGhpcy5hcHAud29ya3NwYWNlLm9wZW5MaW5rVGV4dChocmVmLCBzb3VyY2VQYXRoLCAnc3BsaXQnKTtcbiAgICAgICAgfSlcbiAgICApO1xuXG4gICAgbWVudS5hZGRTZXBhcmF0b3IoKTtcblxuICAgIHRoaXMuYWRkRm9sbG93ZXJNZW51SXRlbXMobWVudSwgaHJlZiwgYW5jaG9yTGVhZik7XG5cbiAgICBtZW51LnNob3dBdE1vdXNlRXZlbnQoZXZ0KTtcbiAgfVxuXG4gIC8vIFx1MjUwMFx1MjUwMFx1MjUwMCBFZGl0b3IgQ29udGV4dCBNZW51IChMaXZlIFByZXZpZXcgKyBTb3VyY2UgTW9kZSkgXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXG5cbiAgaGFuZGxlRWRpdG9yTWVudShtZW51OiBNZW51LCBlZGl0b3I6IEVkaXRvciwgaW5mbzogTWFya2Rvd25WaWV3IHwgYW55KSB7XG4gICAgbGV0IGhyZWYgPSAnJztcblxuICAgIGlmICh0aGlzLmxhc3RSaWdodENsaWNrVGFyZ2V0KSB7XG4gICAgICBjb25zdCBsaW5rRWwgPSB0aGlzLmZpbmRMaW5rRWxlbWVudCh0aGlzLmxhc3RSaWdodENsaWNrVGFyZ2V0KTtcbiAgICAgIGlmIChsaW5rRWwpIHtcbiAgICAgICAgaHJlZiA9IHRoaXMuZ2V0TGlua0hyZWYobGlua0VsKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBpZiAoIWhyZWYpIHtcbiAgICAgIHRyeSB7XG4gICAgICAgIGNvbnN0IGN1cnNvciA9IGVkaXRvci5nZXRDdXJzb3IoKTtcbiAgICAgICAgY29uc3QgbGluZSA9IGVkaXRvci5nZXRMaW5lKGN1cnNvci5saW5lKTtcbiAgICAgICAgaHJlZiA9IHRoaXMuZXh0cmFjdFdpa2lMaW5rQXQobGluZSwgY3Vyc29yLmNoKTtcbiAgICAgIH0gY2F0Y2ggKGUpIHtcbiAgICAgICAgLy8gTm90IGFsbCBlZGl0b3JzIHN1cHBvcnQgZ2V0dGluZyBjdXJzb3JcbiAgICAgIH1cbiAgICB9XG5cbiAgICBpZiAoIWhyZWYpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBjb25zdCBsZWFmID0gaW5mbyBpbnN0YW5jZW9mIE1hcmtkb3duVmlldyA/IGluZm8ubGVhZiA6IHRoaXMuYXBwLndvcmtzcGFjZS5hY3RpdmVMZWFmO1xuICAgIGlmICghbGVhZikgcmV0dXJuO1xuXG4gICAgbWVudS5hZGRTZXBhcmF0b3IoKTtcblxuICAgIHRoaXMuYWRkRm9sbG93ZXJNZW51SXRlbXMobWVudSwgaHJlZiwgbGVhZik7XG4gIH1cblxuICAvLyBcdTI1MDBcdTI1MDBcdTI1MDAgU2hhcmVkIE1lbnUgSXRlbXMgXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXG5cbiAgYWRkRm9sbG93ZXJNZW51SXRlbXMobWVudTogTWVudSwgaHJlZjogc3RyaW5nLCBhbmNob3JMZWFmOiBXb3Jrc3BhY2VMZWFmKSB7XG4gICAgbWVudS5hZGRJdGVtKChpdGVtKSA9PiB7XG4gICAgICBpdGVtXG4gICAgICAgIC5zZXRUaXRsZSgnT3BlbiBpbiBGb2xsb3dlciBQYW5lIHwgU2lkZSBieSBzaWRlIFx1MjE5MicpXG4gICAgICAgIC5zZXRJY29uKCdsYXlvdXQtY29sdW1ucycpXG4gICAgICAgIC5vbkNsaWNrKCgpID0+IHRoaXMub3BlbkZvbGxvd2VyKGhyZWYsIGFuY2hvckxlYWYsICd2ZXJ0aWNhbCcpKTtcbiAgICB9KTtcblxuICAgIG1lbnUuYWRkSXRlbSgoaXRlbSkgPT4ge1xuICAgICAgaXRlbVxuICAgICAgICAuc2V0VGl0bGUoJ09wZW4gaW4gRm9sbG93ZXIgUGFuZSB8IFN0YWNrZWQgXHUyMTkzJylcbiAgICAgICAgLnNldEljb24oJ2xheW91dC1yb3dzJylcbiAgICAgICAgLm9uQ2xpY2soKCkgPT4gdGhpcy5vcGVuRm9sbG93ZXIoaHJlZiwgYW5jaG9yTGVhZiwgJ2hvcml6b250YWwnKSk7XG4gICAgfSk7XG4gIH1cblxuICAvLyBcdTI1MDBcdTI1MDBcdTI1MDAgTGluayBEZXRlY3Rpb24gSGVscGVycyBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcblxuICBmaW5kTGlua0VsZW1lbnQoZWw6IEhUTUxFbGVtZW50KTogSFRNTEVsZW1lbnQgfCBudWxsIHtcbiAgICByZXR1cm4gZWwuY2xvc2VzdCgnLmludGVybmFsLWxpbmsnKSB8fCBlbC5jbG9zZXN0KCdbZGF0YS1ocmVmXScpO1xuICB9XG5cbiAgZ2V0TGlua0hyZWYoZWw6IEhUTUxFbGVtZW50KTogc3RyaW5nIHtcbiAgICByZXR1cm4gZWwuZ2V0QXR0cmlidXRlKCdkYXRhLWhyZWYnKSB8fCBlbC5nZXRBdHRyaWJ1dGUoJ2hyZWYnKSB8fCAnJztcbiAgfVxuXG4gIGV4dHJhY3RXaWtpTGlua0F0KGxpbmU6IHN0cmluZywgY2g6IG51bWJlcik6IHN0cmluZyB7XG4gICAgY29uc3QgcmVnZXggPSAvXFxbXFxbKFteXFxdfCNdKykoPzpbfCNdW15cXF1dKik/XFxdXFxdL2c7XG4gICAgbGV0IG1hdGNoO1xuICAgIHdoaWxlICgobWF0Y2ggPSByZWdleC5leGVjKGxpbmUpKSAhPT0gbnVsbCkge1xuICAgICAgaWYgKGNoID49IG1hdGNoLmluZGV4ICYmIGNoIDw9IG1hdGNoLmluZGV4ICsgbWF0Y2hbMF0ubGVuZ3RoKSB7XG4gICAgICAgIHJldHVybiBtYXRjaFsxXS50cmltKCk7XG4gICAgICB9XG4gICAgfVxuICAgIHJldHVybiAnJztcbiAgfVxuXG4gIC8vIFx1MjUwMFx1MjUwMFx1MjUwMCBPcGVuIEZvbGxvd2VyIFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFxuXG4gIGFzeW5jIG9wZW5Gb2xsb3dlcihcbiAgICB0YXJnZXQ6IHN0cmluZyxcbiAgICBhbmNob3JMZWFmOiBXb3Jrc3BhY2VMZWFmLFxuICAgIGRpcmVjdGlvbjogJ3ZlcnRpY2FsJyB8ICdob3Jpem9udGFsJ1xuICApIHtcbiAgICBpZiAodGhpcy5yZWxhdGlvbnNoaXApIHtcbiAgICAgIHRoaXMuZW5kUmVsYXRpb25zaGlwKGZhbHNlKTtcbiAgICB9XG5cbiAgICBjb25zdCBmb2xsb3dlckxlYWYgPSB0aGlzLmFwcC53b3Jrc3BhY2UuY3JlYXRlTGVhZkJ5U3BsaXQoXG4gICAgICBhbmNob3JMZWFmLFxuICAgICAgZGlyZWN0aW9uLFxuICAgICAgZmFsc2VcbiAgICApO1xuXG4gICAgY29uc3QgYW5jaG9yRmlsZSA9IChhbmNob3JMZWFmLnZpZXcgYXMgYW55KT8uZmlsZTtcbiAgICBjb25zdCBzb3VyY2VQYXRoID0gYW5jaG9yRmlsZSA/IGFuY2hvckZpbGUucGF0aCA6ICcnO1xuICAgIGNvbnN0IGZpbGUgPSB0aGlzLmFwcC5tZXRhZGF0YUNhY2hlLmdldEZpcnN0TGlua3BhdGhEZXN0KHRhcmdldCwgc291cmNlUGF0aCk7XG4gICAgaWYgKGZpbGUpIHtcbiAgICAgIGF3YWl0IGZvbGxvd2VyTGVhZi5vcGVuRmlsZShmaWxlKTtcbiAgICB9XG5cbiAgICBjb25zdCBhbmNob3JFbCA9IGFuY2hvckxlYWYudmlldy5jb250YWluZXJFbDtcbiAgICBjb25zdCBjbGlja0hhbmRsZXIgPSBhc3luYyAoZXZ0OiBNb3VzZUV2ZW50KSA9PiB7XG4gICAgICBjb25zdCBlbCA9IGV2dC50YXJnZXQgYXMgSFRNTEVsZW1lbnQ7XG4gICAgICBjb25zdCBsaW5rID0gdGhpcy5maW5kTGlua0VsZW1lbnQoZWwpO1xuICAgICAgaWYgKCFsaW5rIHx8ICF0aGlzLnJlbGF0aW9uc2hpcCkgcmV0dXJuO1xuXG4gICAgICBldnQucHJldmVudERlZmF1bHQoKTtcbiAgICAgIGV2dC5zdG9wUHJvcGFnYXRpb24oKTtcblxuICAgICAgY29uc3QgaHJlZiA9IHRoaXMuZ2V0TGlua0hyZWYobGluayk7XG4gICAgICBpZiAoIWhyZWYpIHJldHVybjtcblxuICAgICAgY29uc3QgYW5jaG9yRmlsZSA9ICh0aGlzLnJlbGF0aW9uc2hpcC5hbmNob3JMZWFmLnZpZXcgYXMgYW55KT8uZmlsZTtcbiAgICAgIGNvbnN0IHNwID0gYW5jaG9yRmlsZSA/IGFuY2hvckZpbGUucGF0aCA6ICcnO1xuICAgICAgY29uc3QgZGVzdCA9IHRoaXMuYXBwLm1ldGFkYXRhQ2FjaGUuZ2V0Rmlyc3RMaW5rcGF0aERlc3QoaHJlZiwgc3ApO1xuICAgICAgaWYgKGRlc3QpIHtcbiAgICAgICAgYXdhaXQgdGhpcy5yZWxhdGlvbnNoaXAuZm9sbG93ZXJMZWFmLm9wZW5GaWxlKGRlc3QpO1xuICAgICAgICB0aGlzLmFwcC53b3Jrc3BhY2Uuc2V0QWN0aXZlTGVhZih0aGlzLnJlbGF0aW9uc2hpcC5hbmNob3JMZWFmLCB7IGZvY3VzOiBmYWxzZSB9KTtcbiAgICAgIH1cbiAgICB9O1xuXG4gICAgYW5jaG9yRWwuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCBjbGlja0hhbmRsZXIsIHRydWUpO1xuXG4gICAgY29uc3Qgb3JpZ2luYWxPcGVuRmlsZSA9IGFuY2hvckxlYWYub3BlbkZpbGUuYmluZChhbmNob3JMZWFmKTtcbiAgICAoYW5jaG9yTGVhZiBhcyBhbnkpLl9fZm9sbG93ZXJPcmlnaW5hbE9wZW5GaWxlID0gb3JpZ2luYWxPcGVuRmlsZTtcbiAgICAoYW5jaG9yTGVhZiBhcyBhbnkpLm9wZW5GaWxlID0gYXN5bmMgKGZpbGU6IFRGaWxlLCBzdGF0ZT86IHVua25vd24pID0+IHtcbiAgICAgIHRoaXMuZW5kUmVsYXRpb25zaGlwKGZhbHNlKTtcbiAgICAgIChhbmNob3JMZWFmIGFzIGFueSkub3BlbkZpbGUgPSBvcmlnaW5hbE9wZW5GaWxlO1xuICAgICAgZGVsZXRlIChhbmNob3JMZWFmIGFzIGFueSkuX19mb2xsb3dlck9yaWdpbmFsT3BlbkZpbGU7XG4gICAgICByZXR1cm4gb3JpZ2luYWxPcGVuRmlsZShmaWxlLCBzdGF0ZSk7XG4gICAgfTtcblxuICAgIHRoaXMucmVsYXRpb25zaGlwID0geyBhbmNob3JMZWFmLCBmb2xsb3dlckxlYWYsIGFuY2hvckNsaWNrSGFuZGxlcjogY2xpY2tIYW5kbGVyIH07XG5cbiAgICB0aGlzLmFkZEZvbGxvd2VySW5kaWNhdG9yKGZvbGxvd2VyTGVhZik7XG4gIH1cblxuICAvLyBcdTI1MDBcdTI1MDBcdTI1MDAgTGF5b3V0IENoYW5nZSBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcblxuICBoYW5kbGVMYXlvdXRDaGFuZ2UoKSB7XG4gICAgaWYgKCF0aGlzLnJlbGF0aW9uc2hpcCkgcmV0dXJuO1xuXG4gICAgbGV0IGZvbGxvd2VyRXhpc3RzID0gZmFsc2U7XG4gICAgdGhpcy5hcHAud29ya3NwYWNlLml0ZXJhdGVBbGxMZWF2ZXMoKGxlYWYpID0+IHtcbiAgICAgIGlmIChsZWFmID09PSB0aGlzLnJlbGF0aW9uc2hpcD8uZm9sbG93ZXJMZWFmKSB7XG4gICAgICAgIGZvbGxvd2VyRXhpc3RzID0gdHJ1ZTtcbiAgICAgIH1cbiAgICB9KTtcblxuICAgIGlmICghZm9sbG93ZXJFeGlzdHMpIHtcbiAgICAgIHRoaXMuZW5kUmVsYXRpb25zaGlwKGZhbHNlKTtcbiAgICB9XG4gIH1cblxuICAvLyBcdTI1MDBcdTI1MDBcdTI1MDAgRW5kIFJlbGF0aW9uc2hpcCBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcblxuICBlbmRSZWxhdGlvbnNoaXAoZGV0YWNoRm9sbG93ZXI6IGJvb2xlYW4pIHtcbiAgICBpZiAoIXRoaXMucmVsYXRpb25zaGlwKSByZXR1cm47XG5cbiAgICBjb25zdCB7IGFuY2hvckxlYWYsIGZvbGxvd2VyTGVhZiwgYW5jaG9yQ2xpY2tIYW5kbGVyIH0gPSB0aGlzLnJlbGF0aW9uc2hpcDtcblxuICAgIGFuY2hvckxlYWYudmlldy5jb250YWluZXJFbC5yZW1vdmVFdmVudExpc3RlbmVyKCdjbGljaycsIGFuY2hvckNsaWNrSGFuZGxlciwgdHJ1ZSk7XG5cbiAgICBpZiAoKGFuY2hvckxlYWYgYXMgYW55KS5fX2ZvbGxvd2VyT3JpZ2luYWxPcGVuRmlsZSkge1xuICAgICAgKGFuY2hvckxlYWYgYXMgYW55KS5vcGVuRmlsZSA9IChhbmNob3JMZWFmIGFzIGFueSkuX19mb2xsb3dlck9yaWdpbmFsT3BlbkZpbGU7XG4gICAgICBkZWxldGUgKGFuY2hvckxlYWYgYXMgYW55KS5fX2ZvbGxvd2VyT3JpZ2luYWxPcGVuRmlsZTtcbiAgICB9XG5cbiAgICB0aGlzLnJlbW92ZUZvbGxvd2VySW5kaWNhdG9yKCk7XG5cbiAgICBpZiAoZGV0YWNoRm9sbG93ZXIpIHtcbiAgICAgIGZvbGxvd2VyTGVhZi5kZXRhY2goKTtcbiAgICB9XG5cbiAgICB0aGlzLnJlbGF0aW9uc2hpcCA9IG51bGw7XG4gIH1cblxuICAvLyBcdTI1MDBcdTI1MDBcdTI1MDAgVmlzdWFsIEluZGljYXRvciBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcblxuICBhZGRGb2xsb3dlckluZGljYXRvcihsZWFmOiBXb3Jrc3BhY2VMZWFmKSB7XG4gICAgdGhpcy5yZW1vdmVGb2xsb3dlckluZGljYXRvcigpO1xuXG4gICAgY29uc3QgYmFubmVyID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnZGl2Jyk7XG4gICAgYmFubmVyLmNsYXNzTGlzdC5hZGQoJ2ZvbGxvd2VyLXBhbmUtYmFubmVyJyk7XG4gICAgYmFubmVyLnNldFRleHQoJ0ZvbGxvd2VyIFBhbmUnKTtcbiAgICBsZWFmLnZpZXcuY29udGFpbmVyRWwuYXBwZW5kQ2hpbGQoYmFubmVyKTtcblxuICB9XG5cbiAgcmVtb3ZlRm9sbG93ZXJJbmRpY2F0b3IoKSB7XG4gICAgZG9jdW1lbnQucXVlcnlTZWxlY3RvckFsbCgnLmZvbGxvd2VyLXBhbmUtYmFubmVyJykuZm9yRWFjaCgoZWwpID0+IGVsLnJlbW92ZSgpKTtcbiAgfVxuXG4gIC8vIFx1MjUwMFx1MjUwMFx1MjUwMCBTdHlsZXMgXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXG5cbiAgaW5qZWN0U3R5bGVzKCkge1xuICAgIGNvbnN0IGV4aXN0aW5nID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2ZvbGxvd2VyLXBhbmUtc3R5bGVzJyk7XG4gICAgaWYgKGV4aXN0aW5nKSBleGlzdGluZy5yZW1vdmUoKTtcblxuICAgIGNvbnN0IHN0eWxlID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnc3R5bGUnKTtcbiAgICBzdHlsZS5pZCA9ICdmb2xsb3dlci1wYW5lLXN0eWxlcyc7XG4gICAgc3R5bGUudGV4dENvbnRlbnQgPSBgXG4gICAgICAuZm9sbG93ZXItcGFuZS1iYW5uZXIge1xuICAgICAgICBwb3NpdGlvbjogYWJzb2x1dGU7XG4gICAgICAgIHRvcDogMTZweDtcbiAgICAgICAgbGVmdDogMTZweDtcbiAgICAgICAgei1pbmRleDogMTAwO1xuICAgICAgICBwYWRkaW5nOiA0cHggMTBweDtcbiAgICAgICAgYm9yZGVyLXJhZGl1czogMTJweDtcbiAgICAgICAgZm9udC1zaXplOiAxMXB4O1xuICAgICAgICBmb250LXdlaWdodDogNjAwO1xuICAgICAgICBsZXR0ZXItc3BhY2luZzogMC4wNGVtO1xuICAgICAgICBiYWNrZ3JvdW5kLWNvbG9yOiB2YXIoLS1pbnRlcmFjdGl2ZS1hY2NlbnQpO1xuICAgICAgICBjb2xvcjogdmFyKC0tdGV4dC1vbi1hY2NlbnQpO1xuICAgICAgICBwb2ludGVyLWV2ZW50czogbm9uZTtcbiAgICAgICAgb3BhY2l0eTogMC44NTtcbiAgICAgIH1cblxuICAgIGA7XG4gICAgZG9jdW1lbnQuaGVhZC5hcHBlbmRDaGlsZChzdHlsZSk7XG4gIH1cblxuICAvLyBcdTI1MDBcdTI1MDBcdTI1MDAgQ2xlYW51cCBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcdTI1MDBcblxuICBvbnVubG9hZCgpIHtcbiAgICBjb25zb2xlLmxvZygnRm9sbG93ZXIgUGFuZSBwbHVnaW4gdW5sb2FkZWQnKTtcbiAgICB0aGlzLmVuZFJlbGF0aW9uc2hpcChmYWxzZSk7XG4gICAgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2ZvbGxvd2VyLXBhbmUtc3R5bGVzJyk/LnJlbW92ZSgpO1xuICB9XG59XG4iXSwKICAibWFwcGluZ3Mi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aUJBQWlCQSxPQUFNLEtBQUs7QUFBQSxJQUNyQztBQUVBLFNBQUssZUFBZSxFQUFFLFlBQVksY0FBYyxvQkFBb0IsYUFBYTtBQUVqRixTQUFLLHFCQUFxQixZQUFZO0FBQUEsRUFDeEM7QUFBQTtBQUFBLEVBSUEscUJBQXFCO0FBQ25CLFFBQUksQ0FBQyxLQUFLLGFBQWM7QUFFeEIsUUFBSSxpQkFBaUI7QUFDckIsU0FBSyxJQUFJLFVBQVUsaUJBQWlCLENBQUMsU0FBUztBQUM1QyxVQUFJLFNBQVMsS0FBSyxjQUFjLGNBQWM7QUFDNUMseUJBQWlCO0FBQUEsTUFDbkI7QUFBQSxJQUNGLENBQUM7QUFFRCxRQUFJLENBQUMsZ0JBQWdCO0FBQ25CLFdBQUssZ0JBQWdCLEtBQUs7QUFBQSxJQUM1QjtBQUFBLEVBQ0Y7QUFBQTtBQUFBLEVBSUEsZ0JBQWdCLGdCQUF5QjtBQUN2QyxRQUFJLENBQUMsS0FBSyxhQUFjO0FBRXhCLFVBQU0sRUFBRSxZQUFZLGNBQWMsbUJBQW1CLElBQUksS0FBSztBQUU5RCxlQUFXLEtBQUssWUFBWSxvQkFBb0IsU0FBUyxvQkFBb0IsSUFBSTtBQUVqRixRQUFLLFdBQW1CLDRCQUE0QjtBQUNsRCxNQUFDLFdBQW1CLFdBQVksV0FBbUI7QUFDbkQsYUFBUSxXQUFtQjtBQUFBLElBQzdCO0FBRUEsU0FBSyx3QkFBd0I7QUFFN0IsUUFBSSxnQkFBZ0I7QUFDbEIsbUJBQWEsT0FBTztBQUFBLElBQ3RCO0FBRUEsU0FBSyxlQUFlO0FBQUEsRUFDdEI7QUFBQTtBQUFBLEVBSUEscUJBQXFCLE1BQXFCO0FBQ3hDLFNBQUssd0JBQXdCO0FBRTdCLFVBQU0sU0FBUyxTQUFTLGNBQWMsS0FBSztBQUMzQyxXQUFPLFVBQVUsSUFBSSxzQkFBc0I7QUFDM0MsV0FBTyxRQUFRLGVBQWU7QUFDOUIsU0FBSyxLQUFLLFlBQVksWUFBWSxNQUFNO0FBQUEsRUFFMUM7QUFBQSxFQUVBLDBCQUEwQjtBQUN4QixhQUFTLGlCQUFpQix1QkFBdUIsRUFBRSxRQUFRLENBQUMsT0FBTyxHQUFHLE9BQU8sQ0FBQztBQUFBLEVBQ2hGO0FBQUE7QUFBQSxFQUlBLGVBQWU7QUFDYixVQUFNLFdBQVcsU0FBUyxlQUFlLHNCQUFzQjtBQUMvRCxRQUFJLFNBQVUsVUFBUyxPQUFPO0FBRTlCLFVBQU0sUUFBUSxTQUFTLGNBQWMsT0FBTztBQUM1QyxVQUFNLEtBQUs7QUFDWCxVQUFNLGNBQWM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBa0JwQixhQUFTLEtBQUssWUFBWSxLQUFLO0FBQUEsRUFDakM7QUFBQTtBQUFBLEVBSUEsV0FBVztBQUNULFlBQVEsSUFBSSwrQkFBK0I7QUFDM0MsU0FBSyxnQkFBZ0IsS0FBSztBQUMxQixhQUFTLGVBQWUsc0JBQXNCLEdBQUcsT0FBTztBQUFBLEVBQzFEO0FBQ0Y7IiwKICAibmFtZXMiOiBbImFuY2hvckZpbGUiLCAiZmlsZSJdCn0K
