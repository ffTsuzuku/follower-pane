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
    console.log("[FollowerPane] Plugin loading...");
    this.registerDomEvent(document, "contextmenu", (evt) => {
      this.lastRightClickTarget = evt.target;
      console.log("[FollowerPane] contextmenu on:", evt.target.className);
      this.tryHandleReadingModeContextMenu(evt);
    }, true);
    this.registerEvent(
      this.app.workspace.on("editor-menu", this.handleEditorMenu.bind(this))
    );
    this.registerEvent(
      this.app.workspace.on("layout-change", this.handleLayoutChange.bind(this))
    );
    this.injectStyles();
    console.log("[FollowerPane] Plugin loaded.");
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
    console.log("[FollowerPane] Reading mode link detected:", href);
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
    console.log("[FollowerPane] editor-menu fired");
    let href = "";
    if (this.lastRightClickTarget) {
      const linkEl = this.findLinkElement(this.lastRightClickTarget);
      if (linkEl) {
        href = this.getLinkHref(linkEl);
        console.log("[FollowerPane] Found link via DOM:", href);
      }
    }
    if (!href) {
      try {
        const cursor = editor.getCursor();
        const line = editor.getLine(cursor.line);
        href = this.extractWikiLinkAt(line, cursor.ch);
        if (href) console.log("[FollowerPane] Found link via cursor:", href);
      } catch (e) {
        console.log("[FollowerPane] cursor check failed:", e);
      }
    }
    if (!href) {
      console.log("[FollowerPane] No link found");
      return;
    }
    const leaf = info instanceof import_obsidian.MarkdownView ? info.leaf : this.app.workspace.activeLeaf;
    if (!leaf) return;
    menu.addSeparator();
    this.addFollowerMenuItems(menu, href, leaf);
  }
  // ─── Shared Menu Items ────────────────────────────────────────────────────────
  addFollowerMenuItems(menu, href, anchorLeaf) {
    menu.addItem(
      (item) => item.setTitle("Open in Follower Pane | Side by side \u2192").setIcon("layout-columns").onClick(() => {
        console.log("[FollowerPane] Opening vertical follower:", href);
        this.openFollower(href, anchorLeaf, "vertical");
      })
    );
    menu.addItem(
      (item) => item.setTitle("Open in Follower Pane | Stacked \u2193").setIcon("layout-rows").onClick(() => {
        console.log("[FollowerPane] Opening horizontal follower:", href);
        this.openFollower(href, anchorLeaf, "horizontal");
      })
    );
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
    const followerLeaf = this.app.workspace.createLeafBySplit(anchorLeaf, direction, false);
    const anchorView = anchorLeaf.view;
    const sourcePath = anchorView?.file?.path ?? "";
    const file = this.app.metadataCache.getFirstLinkpathDest(target, sourcePath);
    if (file) {
      await followerLeaf.openFile(file);
    } else {
      console.warn("[FollowerPane] Could not resolve:", target);
    }
    const anchorEl = anchorLeaf.view.containerEl;
    const clickHandler = async (evt) => {
      if (!this.relationship) return;
      const el = evt.target;
      const linkEl = this.findLinkElement(el);
      if (!linkEl) return;
      const href = this.getLinkHref(linkEl);
      if (!href) return;
      evt.preventDefault();
      evt.stopPropagation();
      const av = this.relationship.anchorLeaf.view;
      const sp = av?.file?.path ?? "";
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
      console.log("[FollowerPane] Anchor navigated away");
      this.endRelationship(false);
      anchorLeaf.openFile = originalOpenFile;
      delete anchorLeaf.__followerOriginalOpenFile;
      return originalOpenFile(file2, state);
    };
    this.relationship = { anchorLeaf, followerLeaf, anchorClickHandler: clickHandler };
    this.addFollowerIndicator(followerLeaf);
    console.log("[FollowerPane] Relationship established");
  }
  // ─── Layout Change ────────────────────────────────────────────────────────────
  handleLayoutChange() {
    if (!this.relationship) return;
    let followerExists = false;
    this.app.workspace.iterateAllLeaves((leaf) => {
      if (leaf === this.relationship?.followerLeaf) followerExists = true;
    });
    if (!followerExists) {
      console.log("[FollowerPane] Follower closed");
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
    if (detachFollower) followerLeaf.detach();
    this.relationship = null;
    console.log("[FollowerPane] Relationship ended");
  }
  // ─── Visual Indicator ────────────────────────────────────────────────────────
  addFollowerIndicator(leaf) {
    this.removeFollowerIndicator();
    const tabHeader = leaf.tabHeaderEl;
    if (tabHeader) {
      const dot = tabHeader.createEl("span", { cls: "follower-pane-dot" });
      dot.setAttribute("aria-label", "Follower Pane");
    }
  }
  removeFollowerIndicator() {
    document.querySelectorAll(".follower-pane-dot").forEach((el) => el.remove());
  }
  // ─── Styles ──────────────────────────────────────────────────────────────────
  injectStyles() {
    document.getElementById("follower-pane-styles")?.remove();
    const style = document.createElement("style");
    style.id = "follower-pane-styles";
    style.textContent = `
      .follower-pane-dot {
        display: inline-block;
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background-color: #a78bfa;
        margin-left: 5px;
        vertical-align: middle;
        flex-shrink: 0;
        box-shadow: 0 0 4px #a78bfa88;
      }
    `;
    document.head.appendChild(style);
  }
  onunload() {
    this.endRelationship(false);
    document.getElementById("follower-pane-styles")?.remove();
    console.log("[FollowerPane] Unloaded");
  }
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsibWFpbi50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHsgUGx1Z2luLCBXb3Jrc3BhY2VMZWFmLCBNZW51LCBFZGl0b3IsIE1hcmtkb3duVmlldywgVEZpbGUsIE1hcmtkb3duRmlsZUluZm8gfSBmcm9tICdvYnNpZGlhbic7XG5cbmludGVyZmFjZSBGb2xsb3dlclJlbGF0aW9uc2hpcCB7XG4gIGFuY2hvckxlYWY6IFdvcmtzcGFjZUxlYWY7XG4gIGZvbGxvd2VyTGVhZjogV29ya3NwYWNlTGVhZjtcbiAgYW5jaG9yQ2xpY2tIYW5kbGVyOiAoZXZ0OiBNb3VzZUV2ZW50KSA9PiB2b2lkO1xufVxuXG5leHBvcnQgZGVmYXVsdCBjbGFzcyBGb2xsb3dlclBhbmVQbHVnaW4gZXh0ZW5kcyBQbHVnaW4ge1xuICBwcml2YXRlIHJlbGF0aW9uc2hpcDogRm9sbG93ZXJSZWxhdGlvbnNoaXAgfCBudWxsID0gbnVsbDtcbiAgcHJpdmF0ZSBsYXN0UmlnaHRDbGlja1RhcmdldDogSFRNTEVsZW1lbnQgfCBudWxsID0gbnVsbDtcblxuICBhc3luYyBvbmxvYWQoKSB7XG4gICAgY29uc29sZS5sb2coJ1tGb2xsb3dlclBhbmVdIFBsdWdpbiBsb2FkaW5nLi4uJyk7XG5cbiAgICAvLyBDYXB0dXJlIHJpZ2h0LWNsaWNrIHRhcmdldCBCRUZPUkUgYW55IG1lbnVzIG9wZW4gKGNhcHR1cmUgcGhhc2UpXG4gICAgdGhpcy5yZWdpc3RlckRvbUV2ZW50KGRvY3VtZW50LCAnY29udGV4dG1lbnUnLCAoZXZ0OiBNb3VzZUV2ZW50KSA9PiB7XG4gICAgICB0aGlzLmxhc3RSaWdodENsaWNrVGFyZ2V0ID0gZXZ0LnRhcmdldCBhcyBIVE1MRWxlbWVudDtcbiAgICAgIGNvbnNvbGUubG9nKCdbRm9sbG93ZXJQYW5lXSBjb250ZXh0bWVudSBvbjonLCAoZXZ0LnRhcmdldCBhcyBIVE1MRWxlbWVudCkuY2xhc3NOYW1lKTtcbiAgICAgIHRoaXMudHJ5SGFuZGxlUmVhZGluZ01vZGVDb250ZXh0TWVudShldnQpO1xuICAgIH0sIHRydWUpO1xuXG4gICAgLy8gSG9vayBpbnRvIGVkaXRvciBjb250ZXh0IG1lbnUgKExpdmUgUHJldmlldyArIFNvdXJjZSBtb2RlKVxuICAgIHRoaXMucmVnaXN0ZXJFdmVudChcbiAgICAgIHRoaXMuYXBwLndvcmtzcGFjZS5vbignZWRpdG9yLW1lbnUnLCB0aGlzLmhhbmRsZUVkaXRvck1lbnUuYmluZCh0aGlzKSlcbiAgICApO1xuXG4gICAgLy8gRGV0ZWN0IGZvbGxvd2VyIHBhbmUgYmVpbmcgY2xvc2VkXG4gICAgdGhpcy5yZWdpc3RlckV2ZW50KFxuICAgICAgdGhpcy5hcHAud29ya3NwYWNlLm9uKCdsYXlvdXQtY2hhbmdlJywgdGhpcy5oYW5kbGVMYXlvdXRDaGFuZ2UuYmluZCh0aGlzKSlcbiAgICApO1xuXG4gICAgdGhpcy5pbmplY3RTdHlsZXMoKTtcbiAgICBjb25zb2xlLmxvZygnW0ZvbGxvd2VyUGFuZV0gUGx1Z2luIGxvYWRlZC4nKTtcbiAgfVxuXG4gIC8vIFx1MjUwMFx1MjUwMFx1MjUwMCBSZWFkaW5nIE1vZGUgQ29udGV4dCBNZW51IFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFxuXG4gIHRyeUhhbmRsZVJlYWRpbmdNb2RlQ29udGV4dE1lbnUoZXZ0OiBNb3VzZUV2ZW50KSB7XG4gICAgY29uc3QgYWN0aXZlVmlldyA9IHRoaXMuYXBwLndvcmtzcGFjZS5nZXRBY3RpdmVWaWV3T2ZUeXBlKE1hcmtkb3duVmlldyk7XG4gICAgaWYgKCFhY3RpdmVWaWV3KSByZXR1cm47XG4gICAgaWYgKChhY3RpdmVWaWV3IGFzIGFueSkuZ2V0TW9kZSAmJiAoYWN0aXZlVmlldyBhcyBhbnkpLmdldE1vZGUoKSAhPT0gJ3ByZXZpZXcnKSByZXR1cm47XG5cbiAgICBjb25zdCB0YXJnZXQgPSBldnQudGFyZ2V0IGFzIEhUTUxFbGVtZW50O1xuICAgIGNvbnN0IGxpbmtFbCA9IHRoaXMuZmluZExpbmtFbGVtZW50KHRhcmdldCk7XG4gICAgaWYgKCFsaW5rRWwpIHJldHVybjtcblxuICAgIGNvbnN0IGhyZWYgPSB0aGlzLmdldExpbmtIcmVmKGxpbmtFbCk7XG4gICAgaWYgKCFocmVmKSByZXR1cm47XG5cbiAgICBjb25zb2xlLmxvZygnW0ZvbGxvd2VyUGFuZV0gUmVhZGluZyBtb2RlIGxpbmsgZGV0ZWN0ZWQ6JywgaHJlZik7XG5cbiAgICBldnQucHJldmVudERlZmF1bHQoKTtcbiAgICBldnQuc3RvcEltbWVkaWF0ZVByb3BhZ2F0aW9uKCk7XG5cbiAgICBjb25zdCBhbmNob3JMZWFmID0gYWN0aXZlVmlldy5sZWFmO1xuICAgIGNvbnN0IHNvdXJjZVBhdGggPSBhY3RpdmVWaWV3LmZpbGU/LnBhdGggPz8gJyc7XG5cbiAgICBjb25zdCBtZW51ID0gbmV3IE1lbnUoKTtcblxuICAgIG1lbnUuYWRkSXRlbSgoaXRlbSkgPT5cbiAgICAgIGl0ZW0uc2V0VGl0bGUoJ09wZW4gbGluaycpLnNldEljb24oJ2dvLXRvLWZpbGUnKS5vbkNsaWNrKCgpID0+IHtcbiAgICAgICAgdGhpcy5hcHAud29ya3NwYWNlLm9wZW5MaW5rVGV4dChocmVmLCBzb3VyY2VQYXRoLCBmYWxzZSk7XG4gICAgICB9KVxuICAgICk7XG4gICAgbWVudS5hZGRJdGVtKChpdGVtKSA9PlxuICAgICAgaXRlbS5zZXRUaXRsZSgnT3BlbiBpbiBuZXcgdGFiJykuc2V0SWNvbignZmlsZS1wbHVzJykub25DbGljaygoKSA9PiB7XG4gICAgICAgIHRoaXMuYXBwLndvcmtzcGFjZS5vcGVuTGlua1RleHQoaHJlZiwgc291cmNlUGF0aCwgJ3RhYicpO1xuICAgICAgfSlcbiAgICApO1xuICAgIG1lbnUuYWRkSXRlbSgoaXRlbSkgPT5cbiAgICAgIGl0ZW0uc2V0VGl0bGUoJ09wZW4gdG8gdGhlIHJpZ2h0Jykuc2V0SWNvbignc2VwYXJhdG9yLXZlcnRpY2FsJykub25DbGljaygoKSA9PiB7XG4gICAgICAgIHRoaXMuYXBwLndvcmtzcGFjZS5vcGVuTGlua1RleHQoaHJlZiwgc291cmNlUGF0aCwgJ3NwbGl0Jyk7XG4gICAgICB9KVxuICAgICk7XG5cbiAgICBtZW51LmFkZFNlcGFyYXRvcigpO1xuICAgIHRoaXMuYWRkRm9sbG93ZXJNZW51SXRlbXMobWVudSwgaHJlZiwgYW5jaG9yTGVhZik7XG4gICAgbWVudS5zaG93QXRNb3VzZUV2ZW50KGV2dCk7XG4gIH1cblxuICAvLyBcdTI1MDBcdTI1MDBcdTI1MDAgRWRpdG9yIENvbnRleHQgTWVudSAoTGl2ZSBQcmV2aWV3ICsgU291cmNlIE1vZGUpIFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFxuXG4gIGhhbmRsZUVkaXRvck1lbnUobWVudTogTWVudSwgZWRpdG9yOiBFZGl0b3IsIGluZm86IE1hcmtkb3duVmlldyB8IE1hcmtkb3duRmlsZUluZm8pIHtcbiAgICBjb25zb2xlLmxvZygnW0ZvbGxvd2VyUGFuZV0gZWRpdG9yLW1lbnUgZmlyZWQnKTtcblxuICAgIGxldCBocmVmID0gJyc7XG5cbiAgICAvLyBTdHJhdGVneSAxOiBET00gZWxlbWVudCB0aGF0IHdhcyByaWdodC1jbGlja2VkXG4gICAgaWYgKHRoaXMubGFzdFJpZ2h0Q2xpY2tUYXJnZXQpIHtcbiAgICAgIGNvbnN0IGxpbmtFbCA9IHRoaXMuZmluZExpbmtFbGVtZW50KHRoaXMubGFzdFJpZ2h0Q2xpY2tUYXJnZXQpO1xuICAgICAgaWYgKGxpbmtFbCkge1xuICAgICAgICBocmVmID0gdGhpcy5nZXRMaW5rSHJlZihsaW5rRWwpO1xuICAgICAgICBjb25zb2xlLmxvZygnW0ZvbGxvd2VyUGFuZV0gRm91bmQgbGluayB2aWEgRE9NOicsIGhyZWYpO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIFN0cmF0ZWd5IDI6IHdpa2ktbGluayBwYXR0ZXJuIGF0IGN1cnNvciBwb3NpdGlvbiAoc291cmNlIG1vZGUgLyBjdXJzb3Igb24gcmF3IGxpbmspXG4gICAgaWYgKCFocmVmKSB7XG4gICAgICB0cnkge1xuICAgICAgICBjb25zdCBjdXJzb3IgPSBlZGl0b3IuZ2V0Q3Vyc29yKCk7XG4gICAgICAgIGNvbnN0IGxpbmUgPSBlZGl0b3IuZ2V0TGluZShjdXJzb3IubGluZSk7XG4gICAgICAgIGhyZWYgPSB0aGlzLmV4dHJhY3RXaWtpTGlua0F0KGxpbmUsIGN1cnNvci5jaCk7XG4gICAgICAgIGlmIChocmVmKSBjb25zb2xlLmxvZygnW0ZvbGxvd2VyUGFuZV0gRm91bmQgbGluayB2aWEgY3Vyc29yOicsIGhyZWYpO1xuICAgICAgfSBjYXRjaCAoZSkge1xuICAgICAgICBjb25zb2xlLmxvZygnW0ZvbGxvd2VyUGFuZV0gY3Vyc29yIGNoZWNrIGZhaWxlZDonLCBlKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBpZiAoIWhyZWYpIHtcbiAgICAgIGNvbnNvbGUubG9nKCdbRm9sbG93ZXJQYW5lXSBObyBsaW5rIGZvdW5kJyk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3QgbGVhZiA9IChpbmZvIGluc3RhbmNlb2YgTWFya2Rvd25WaWV3KSA/IGluZm8ubGVhZiA6IHRoaXMuYXBwLndvcmtzcGFjZS5hY3RpdmVMZWFmO1xuICAgIGlmICghbGVhZikgcmV0dXJuO1xuXG4gICAgbWVudS5hZGRTZXBhcmF0b3IoKTtcbiAgICB0aGlzLmFkZEZvbGxvd2VyTWVudUl0ZW1zKG1lbnUsIGhyZWYsIGxlYWYpO1xuICB9XG5cbiAgLy8gXHUyNTAwXHUyNTAwXHUyNTAwIFNoYXJlZCBNZW51IEl0ZW1zIFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFxuXG4gIGFkZEZvbGxvd2VyTWVudUl0ZW1zKG1lbnU6IE1lbnUsIGhyZWY6IHN0cmluZywgYW5jaG9yTGVhZjogV29ya3NwYWNlTGVhZikge1xuICAgIG1lbnUuYWRkSXRlbSgoaXRlbSkgPT5cbiAgICAgIGl0ZW1cbiAgICAgICAgLnNldFRpdGxlKCdPcGVuIGluIEZvbGxvd2VyIFBhbmUgfCBTaWRlIGJ5IHNpZGUgXHUyMTkyJylcbiAgICAgICAgLnNldEljb24oJ2xheW91dC1jb2x1bW5zJylcbiAgICAgICAgLm9uQ2xpY2soKCkgPT4ge1xuICAgICAgICAgIGNvbnNvbGUubG9nKCdbRm9sbG93ZXJQYW5lXSBPcGVuaW5nIHZlcnRpY2FsIGZvbGxvd2VyOicsIGhyZWYpO1xuICAgICAgICAgIHRoaXMub3BlbkZvbGxvd2VyKGhyZWYsIGFuY2hvckxlYWYsICd2ZXJ0aWNhbCcpO1xuICAgICAgICB9KVxuICAgICk7XG4gICAgbWVudS5hZGRJdGVtKChpdGVtKSA9PlxuICAgICAgaXRlbVxuICAgICAgICAuc2V0VGl0bGUoJ09wZW4gaW4gRm9sbG93ZXIgUGFuZSB8IFN0YWNrZWQgXHUyMTkzJylcbiAgICAgICAgLnNldEljb24oJ2xheW91dC1yb3dzJylcbiAgICAgICAgLm9uQ2xpY2soKCkgPT4ge1xuICAgICAgICAgIGNvbnNvbGUubG9nKCdbRm9sbG93ZXJQYW5lXSBPcGVuaW5nIGhvcml6b250YWwgZm9sbG93ZXI6JywgaHJlZik7XG4gICAgICAgICAgdGhpcy5vcGVuRm9sbG93ZXIoaHJlZiwgYW5jaG9yTGVhZiwgJ2hvcml6b250YWwnKTtcbiAgICAgICAgfSlcbiAgICApO1xuICB9XG5cbiAgLy8gXHUyNTAwXHUyNTAwXHUyNTAwIExpbmsgRGV0ZWN0aW9uIEhlbHBlcnMgXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXG5cbiAgZmluZExpbmtFbGVtZW50KGVsOiBIVE1MRWxlbWVudCk6IEhUTUxFbGVtZW50IHwgbnVsbCB7XG4gICAgcmV0dXJuIChcbiAgICAgIChlbC5jbG9zZXN0KCcuaW50ZXJuYWwtbGluaycpIGFzIEhUTUxFbGVtZW50IHwgbnVsbCkgfHxcbiAgICAgIChlbC5jbG9zZXN0KCdbZGF0YS1ocmVmXScpIGFzIEhUTUxFbGVtZW50IHwgbnVsbClcbiAgICApO1xuICB9XG5cbiAgZ2V0TGlua0hyZWYoZWw6IEhUTUxFbGVtZW50KTogc3RyaW5nIHtcbiAgICByZXR1cm4gZWwuZ2V0QXR0cmlidXRlKCdkYXRhLWhyZWYnKSB8fCBlbC5nZXRBdHRyaWJ1dGUoJ2hyZWYnKSB8fCAnJztcbiAgfVxuXG4gIGV4dHJhY3RXaWtpTGlua0F0KGxpbmU6IHN0cmluZywgY2g6IG51bWJlcik6IHN0cmluZyB7XG4gICAgY29uc3QgcmVnZXggPSAvXFxbXFxbKFteXFxdfCNdKykoPzpbfCNdW15cXF1dKik/XFxdXFxdL2c7XG4gICAgbGV0IG1hdGNoO1xuICAgIHdoaWxlICgobWF0Y2ggPSByZWdleC5leGVjKGxpbmUpKSAhPT0gbnVsbCkge1xuICAgICAgaWYgKGNoID49IG1hdGNoLmluZGV4ICYmIGNoIDw9IG1hdGNoLmluZGV4ICsgbWF0Y2hbMF0ubGVuZ3RoKSB7XG4gICAgICAgIHJldHVybiBtYXRjaFsxXS50cmltKCk7XG4gICAgICB9XG4gICAgfVxuICAgIHJldHVybiAnJztcbiAgfVxuXG4gIC8vIFx1MjUwMFx1MjUwMFx1MjUwMCBPcGVuIEZvbGxvd2VyIFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFx1MjUwMFxuXG4gIGFzeW5jIG9wZW5Gb2xsb3dlcihcbiAgICB0YXJnZXQ6IHN0cmluZyxcbiAgICBhbmNob3JMZWFmOiBXb3Jrc3BhY2VMZWFmLFxuICAgIGRpcmVjdGlvbjogJ3ZlcnRpY2FsJyB8ICdob3Jpem9udGFsJ1xuICApIHtcbiAgICBpZiAodGhpcy5yZWxhdGlvbnNoaXApIHtcbiAgICAgIHRoaXMuZW5kUmVsYXRpb25zaGlwKGZhbHNlKTtcbiAgICB9XG5cbiAgICBjb25zdCBmb2xsb3dlckxlYWYgPSB0aGlzLmFwcC53b3Jrc3BhY2UuY3JlYXRlTGVhZkJ5U3BsaXQoYW5jaG9yTGVhZiwgZGlyZWN0aW9uLCBmYWxzZSk7XG5cbiAgICBjb25zdCBhbmNob3JWaWV3ID0gYW5jaG9yTGVhZi52aWV3IGFzIE1hcmtkb3duVmlldztcbiAgICBjb25zdCBzb3VyY2VQYXRoID0gYW5jaG9yVmlldz8uZmlsZT8ucGF0aCA/PyAnJztcbiAgICBjb25zdCBmaWxlID0gdGhpcy5hcHAubWV0YWRhdGFDYWNoZS5nZXRGaXJzdExpbmtwYXRoRGVzdCh0YXJnZXQsIHNvdXJjZVBhdGgpO1xuICAgIGlmIChmaWxlKSB7XG4gICAgICBhd2FpdCBmb2xsb3dlckxlYWYub3BlbkZpbGUoZmlsZSk7XG4gICAgfSBlbHNlIHtcbiAgICAgIGNvbnNvbGUud2FybignW0ZvbGxvd2VyUGFuZV0gQ291bGQgbm90IHJlc29sdmU6JywgdGFyZ2V0KTtcbiAgICB9XG5cbiAgICAvLyBJbnRlcmNlcHQgYWxsIGludGVybmFsIGxpbmsgY2xpY2tzIGluIHRoZSBhbmNob3IgcGFuZVxuICAgIGNvbnN0IGFuY2hvckVsID0gYW5jaG9yTGVhZi52aWV3LmNvbnRhaW5lckVsO1xuICAgIGNvbnN0IGNsaWNrSGFuZGxlciA9IGFzeW5jIChldnQ6IE1vdXNlRXZlbnQpID0+IHtcbiAgICAgIGlmICghdGhpcy5yZWxhdGlvbnNoaXApIHJldHVybjtcbiAgICAgIGNvbnN0IGVsID0gZXZ0LnRhcmdldCBhcyBIVE1MRWxlbWVudDtcbiAgICAgIGNvbnN0IGxpbmtFbCA9IHRoaXMuZmluZExpbmtFbGVtZW50KGVsKTtcbiAgICAgIGlmICghbGlua0VsKSByZXR1cm47XG4gICAgICBjb25zdCBocmVmID0gdGhpcy5nZXRMaW5rSHJlZihsaW5rRWwpO1xuICAgICAgaWYgKCFocmVmKSByZXR1cm47XG5cbiAgICAgIGV2dC5wcmV2ZW50RGVmYXVsdCgpO1xuICAgICAgZXZ0LnN0b3BQcm9wYWdhdGlvbigpO1xuXG4gICAgICBjb25zdCBhdiA9IHRoaXMucmVsYXRpb25zaGlwLmFuY2hvckxlYWYudmlldyBhcyBNYXJrZG93blZpZXc7XG4gICAgICBjb25zdCBzcCA9IGF2Py5maWxlPy5wYXRoID8/ICcnO1xuICAgICAgY29uc3QgZGVzdCA9IHRoaXMuYXBwLm1ldGFkYXRhQ2FjaGUuZ2V0Rmlyc3RMaW5rcGF0aERlc3QoaHJlZiwgc3ApO1xuICAgICAgaWYgKGRlc3QpIHtcbiAgICAgICAgYXdhaXQgdGhpcy5yZWxhdGlvbnNoaXAuZm9sbG93ZXJMZWFmLm9wZW5GaWxlKGRlc3QpO1xuICAgICAgICB0aGlzLmFwcC53b3Jrc3BhY2Uuc2V0QWN0aXZlTGVhZih0aGlzLnJlbGF0aW9uc2hpcC5hbmNob3JMZWFmLCB7IGZvY3VzOiBmYWxzZSB9KTtcbiAgICAgIH1cbiAgICB9O1xuXG4gICAgYW5jaG9yRWwuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCBjbGlja0hhbmRsZXIsIHRydWUpO1xuXG4gICAgLy8gRGV0ZWN0IG1hbnVhbCBuYXZpZ2F0aW9uIGF3YXkgZnJvbSBhbmNob3JcbiAgICBjb25zdCBvcmlnaW5hbE9wZW5GaWxlID0gYW5jaG9yTGVhZi5vcGVuRmlsZS5iaW5kKGFuY2hvckxlYWYpO1xuICAgIChhbmNob3JMZWFmIGFzIGFueSkuX19mb2xsb3dlck9yaWdpbmFsT3BlbkZpbGUgPSBvcmlnaW5hbE9wZW5GaWxlO1xuICAgIChhbmNob3JMZWFmIGFzIGFueSkub3BlbkZpbGUgPSBhc3luYyAoZmlsZTogVEZpbGUsIHN0YXRlPzogdW5rbm93bikgPT4ge1xuICAgICAgY29uc29sZS5sb2coJ1tGb2xsb3dlclBhbmVdIEFuY2hvciBuYXZpZ2F0ZWQgYXdheScpO1xuICAgICAgdGhpcy5lbmRSZWxhdGlvbnNoaXAoZmFsc2UpO1xuICAgICAgKGFuY2hvckxlYWYgYXMgYW55KS5vcGVuRmlsZSA9IG9yaWdpbmFsT3BlbkZpbGU7XG4gICAgICBkZWxldGUgKGFuY2hvckxlYWYgYXMgYW55KS5fX2ZvbGxvd2VyT3JpZ2luYWxPcGVuRmlsZTtcbiAgICAgIHJldHVybiBvcmlnaW5hbE9wZW5GaWxlKGZpbGUsIHN0YXRlKTtcbiAgICB9O1xuXG4gICAgdGhpcy5yZWxhdGlvbnNoaXAgPSB7IGFuY2hvckxlYWYsIGZvbGxvd2VyTGVhZiwgYW5jaG9yQ2xpY2tIYW5kbGVyOiBjbGlja0hhbmRsZXIgfTtcbiAgICB0aGlzLmFkZEZvbGxvd2VySW5kaWNhdG9yKGZvbGxvd2VyTGVhZik7XG4gICAgY29uc29sZS5sb2coJ1tGb2xsb3dlclBhbmVdIFJlbGF0aW9uc2hpcCBlc3RhYmxpc2hlZCcpO1xuICB9XG5cbiAgLy8gXHUyNTAwXHUyNTAwXHUyNTAwIExheW91dCBDaGFuZ2UgXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXG5cbiAgaGFuZGxlTGF5b3V0Q2hhbmdlKCkge1xuICAgIGlmICghdGhpcy5yZWxhdGlvbnNoaXApIHJldHVybjtcbiAgICBsZXQgZm9sbG93ZXJFeGlzdHMgPSBmYWxzZTtcbiAgICB0aGlzLmFwcC53b3Jrc3BhY2UuaXRlcmF0ZUFsbExlYXZlcygobGVhZikgPT4ge1xuICAgICAgaWYgKGxlYWYgPT09IHRoaXMucmVsYXRpb25zaGlwPy5mb2xsb3dlckxlYWYpIGZvbGxvd2VyRXhpc3RzID0gdHJ1ZTtcbiAgICB9KTtcbiAgICBpZiAoIWZvbGxvd2VyRXhpc3RzKSB7XG4gICAgICBjb25zb2xlLmxvZygnW0ZvbGxvd2VyUGFuZV0gRm9sbG93ZXIgY2xvc2VkJyk7XG4gICAgICB0aGlzLmVuZFJlbGF0aW9uc2hpcChmYWxzZSk7XG4gICAgfVxuICB9XG5cbiAgLy8gXHUyNTAwXHUyNTAwXHUyNTAwIEVuZCBSZWxhdGlvbnNoaXAgXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXG5cbiAgZW5kUmVsYXRpb25zaGlwKGRldGFjaEZvbGxvd2VyOiBib29sZWFuKSB7XG4gICAgaWYgKCF0aGlzLnJlbGF0aW9uc2hpcCkgcmV0dXJuO1xuICAgIGNvbnN0IHsgYW5jaG9yTGVhZiwgZm9sbG93ZXJMZWFmLCBhbmNob3JDbGlja0hhbmRsZXIgfSA9IHRoaXMucmVsYXRpb25zaGlwO1xuICAgIGFuY2hvckxlYWYudmlldy5jb250YWluZXJFbC5yZW1vdmVFdmVudExpc3RlbmVyKCdjbGljaycsIGFuY2hvckNsaWNrSGFuZGxlciwgdHJ1ZSk7XG4gICAgaWYgKChhbmNob3JMZWFmIGFzIGFueSkuX19mb2xsb3dlck9yaWdpbmFsT3BlbkZpbGUpIHtcbiAgICAgIChhbmNob3JMZWFmIGFzIGFueSkub3BlbkZpbGUgPSAoYW5jaG9yTGVhZiBhcyBhbnkpLl9fZm9sbG93ZXJPcmlnaW5hbE9wZW5GaWxlO1xuICAgICAgZGVsZXRlIChhbmNob3JMZWFmIGFzIGFueSkuX19mb2xsb3dlck9yaWdpbmFsT3BlbkZpbGU7XG4gICAgfVxuICAgIHRoaXMucmVtb3ZlRm9sbG93ZXJJbmRpY2F0b3IoKTtcbiAgICBpZiAoZGV0YWNoRm9sbG93ZXIpIGZvbGxvd2VyTGVhZi5kZXRhY2goKTtcbiAgICB0aGlzLnJlbGF0aW9uc2hpcCA9IG51bGw7XG4gICAgY29uc29sZS5sb2coJ1tGb2xsb3dlclBhbmVdIFJlbGF0aW9uc2hpcCBlbmRlZCcpO1xuICB9XG5cbiAgLy8gXHUyNTAwXHUyNTAwXHUyNTAwIFZpc3VhbCBJbmRpY2F0b3IgXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXG5cbiAgYWRkRm9sbG93ZXJJbmRpY2F0b3IobGVhZjogV29ya3NwYWNlTGVhZikge1xuICAgIHRoaXMucmVtb3ZlRm9sbG93ZXJJbmRpY2F0b3IoKTtcbiAgICBjb25zdCB0YWJIZWFkZXIgPSAobGVhZiBhcyBhbnkpLnRhYkhlYWRlckVsIGFzIEhUTUxFbGVtZW50IHwgdW5kZWZpbmVkO1xuICAgIGlmICh0YWJIZWFkZXIpIHtcbiAgICAgIGNvbnN0IGRvdCA9IHRhYkhlYWRlci5jcmVhdGVFbCgnc3BhbicsIHsgY2xzOiAnZm9sbG93ZXItcGFuZS1kb3QnIH0pO1xuICAgICAgZG90LnNldEF0dHJpYnV0ZSgnYXJpYS1sYWJlbCcsICdGb2xsb3dlciBQYW5lJyk7XG4gICAgfVxuICB9XG5cbiAgcmVtb3ZlRm9sbG93ZXJJbmRpY2F0b3IoKSB7XG4gICAgZG9jdW1lbnQucXVlcnlTZWxlY3RvckFsbCgnLmZvbGxvd2VyLXBhbmUtZG90JykuZm9yRWFjaCgoZWwpID0+IGVsLnJlbW92ZSgpKTtcbiAgfVxuXG4gIC8vIFx1MjUwMFx1MjUwMFx1MjUwMCBTdHlsZXMgXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXG5cbiAgaW5qZWN0U3R5bGVzKCkge1xuICAgIGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdmb2xsb3dlci1wYW5lLXN0eWxlcycpPy5yZW1vdmUoKTtcbiAgICBjb25zdCBzdHlsZSA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ3N0eWxlJyk7XG4gICAgc3R5bGUuaWQgPSAnZm9sbG93ZXItcGFuZS1zdHlsZXMnO1xuICAgIHN0eWxlLnRleHRDb250ZW50ID0gYFxuICAgICAgLmZvbGxvd2VyLXBhbmUtZG90IHtcbiAgICAgICAgZGlzcGxheTogaW5saW5lLWJsb2NrO1xuICAgICAgICB3aWR0aDogN3B4O1xuICAgICAgICBoZWlnaHQ6IDdweDtcbiAgICAgICAgYm9yZGVyLXJhZGl1czogNTAlO1xuICAgICAgICBiYWNrZ3JvdW5kLWNvbG9yOiAjYTc4YmZhO1xuICAgICAgICBtYXJnaW4tbGVmdDogNXB4O1xuICAgICAgICB2ZXJ0aWNhbC1hbGlnbjogbWlkZGxlO1xuICAgICAgICBmbGV4LXNocmluazogMDtcbiAgICAgICAgYm94LXNoYWRvdzogMCAwIDRweCAjYTc4YmZhODg7XG4gICAgICB9XG4gICAgYDtcbiAgICBkb2N1bWVudC5oZWFkLmFwcGVuZENoaWxkKHN0eWxlKTtcbiAgfVxuXG4gIG9udW5sb2FkKCkge1xuICAgIHRoaXMuZW5kUmVsYXRpb25zaGlwKGZhbHNlKTtcbiAgICBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnZm9sbG93ZXItcGFuZS1zdHlsZXMnKT8ucmVtb3ZlKCk7XG4gICAgY29uc29sZS5sb2coJ1tGb2xsb3dlclBhbmVdIFVubG9hZGVkJyk7XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7O0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLHNCQUEyRjtBQVEzRixJQUFxQixxQkFBckIsY0FBZ0QsdUJBQU87QUFBQSxFQUF2RDtBQUFBO0FBQ0UsU0FBUSxlQUE0QztBQUNwRCxTQUFRLHVCQUEyQztBQUFBO0FBQUEsRUFFbkQsTUFBTSxTQUFTO0FBQ2IsWUFBUSxJQUFJLGtDQUFrQztBQUc5QyxTQUFLLGlCQUFpQixVQUFVLGVBQWUsQ0FBQyxRQUFvQjtBQUNsRSxXQUFLLHVCQUF1QixJQUFJO0FBQ2hDLGNBQVEsSUFBSSxrQ0FBbUMsSUFBSSxPQUF1QixTQUFTO0FBQ25GLFdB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
