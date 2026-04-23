import { Plugin, WorkspaceLeaf, Menu, Editor, MarkdownView, TFile } from 'obsidian';

// ─── Domain Interfaces ────────────────────────────────────────────────────────

interface FollowerRelationship {
  anchorLeaf: WorkspaceLeaf;
  followerLeaf: WorkspaceLeaf;
  anchorClickHandler: (evt: MouseEvent) => void;
  anchorMousedownHandler: (evt: MouseEvent) => void;
}

// ─── Link Extraction ─────────────────────────────────────────────────────────

class LinkParser {
  static findLinkElement(el: HTMLElement): HTMLElement | null {
    return el.closest('.internal-link') || el.closest('[data-href]');
  }

  static getLinkHref(el: HTMLElement): string {
    return el.getAttribute('data-href') || el.getAttribute('href') || '';
  }

  static extractWikiLinkAt(line: string, ch: number): string {
    const regex = /\[\[([^\]|#]+)(?:[|#][^\]]*)?\]\]/g;
    let match;
    while ((match = regex.exec(line)) !== null) {
      if (ch >= match.index && ch <= match.index + match[0].length) {
        return match[1].trim();
      }
    }
    return '';
  }
}

// ─── UI Indicators & Styles ──────────────────────────────────────────────────

class FollowerUI {
  static injectStyles() {
    if (document.getElementById('follower-pane-styles')) return;

    const style = document.createElement('style');
    style.id = 'follower-pane-styles';
    style.textContent = `
      .follower-pane-banner {
        position: absolute;
        top: 40px;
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

  static removeStyles() {
    document.getElementById('follower-pane-styles')?.remove();
  }

  static addIndicator(leaf: WorkspaceLeaf) {
    this.removeIndicator();
    const banner = document.createElement('div');
    banner.classList.add('follower-pane-banner');
    banner.setText('Follower Pane');
    leaf.view.containerEl.appendChild(banner);
  }

  static removeIndicator() {
    document.querySelectorAll('.follower-pane-banner').forEach((el) => el.remove());
  }
}

// ─── Relationship Manager ────────────────────────────────────────────────────

class RelationshipManager {
  private relationship: FollowerRelationship | null = null;
  private anchorLinkClickAt = 0;

  constructor(private plugin: FollowerPanePlugin) {}

  isActive(): boolean {
    return this.relationship !== null;
  }

  async createRelationship(target: string, anchorLeaf: WorkspaceLeaf, direction: 'vertical' | 'horizontal') {
    this.endRelationship(false);

    const followerLeaf = this.plugin.app.workspace.createLeafBySplit(anchorLeaf, direction, false);

    await this.openFileInLeaf(followerLeaf, target, anchorLeaf);

    const clickHandler = this.createAnchorClickHandler(anchorLeaf);
    const mousedownHandler = this.createAnchorMousedownHandler(anchorLeaf);
    document.addEventListener('click', clickHandler, true);
    document.addEventListener('mousedown', mousedownHandler, true);

    this.hijackAnchorOpenFile(anchorLeaf);

    this.relationship = {
      anchorLeaf,
      followerLeaf,
      anchorClickHandler: clickHandler,
      anchorMousedownHandler: mousedownHandler,
    };
    FollowerUI.addIndicator(followerLeaf);
  }

  endRelationship(detachFollower: boolean) {
    if (!this.relationship) return;

    const { anchorLeaf, followerLeaf, anchorClickHandler, anchorMousedownHandler } = this.relationship;

    document.removeEventListener('click', anchorClickHandler, true);
    document.removeEventListener('mousedown', anchorMousedownHandler, true);
    this.restoreAnchorOpenFile(anchorLeaf);
    FollowerUI.removeIndicator();

    if (detachFollower) {
      followerLeaf.detach();
    }

    this.relationship = null;
  }

  verifyFollowerExists() {
    if (!this.relationship) return;

    let followerExists = false;
    this.plugin.app.workspace.iterateAllLeaves((leaf) => {
      if (leaf === this.relationship?.followerLeaf) {
        followerExists = true;
      }
    });

    if (!followerExists) {
      this.endRelationship(false);
    }
  }

  private async openFileInLeaf(leaf: WorkspaceLeaf, target: string, sourceLeaf: WorkspaceLeaf) {
    const sourcePath = this.getLeafFilePath(sourceLeaf);
    const file = this.plugin.app.metadataCache.getFirstLinkpathDest(target, sourcePath);

    if (file) {
      await leaf.openFile(file);
    }
  }

  private getLeafFilePath(leaf: WorkspaceLeaf): string {
    return (leaf.view as any)?.file?.path ?? '';
  }

  private createAnchorMousedownHandler(anchorLeaf: WorkspaceLeaf) {
    return (evt: MouseEvent) => {
      const el = evt.target as HTMLElement;
      if (!anchorLeaf.view.containerEl.contains(el)) return;
      
      const isLink = LinkParser.findLinkElement(el) || 
                     el.closest('.cm-link') || 
                     el.closest('.cm-hmd-internal-link');

      if (isLink) {
        this.anchorLinkClickAt = Date.now();
      }
    };
  }

  private createAnchorClickHandler(anchorLeaf: WorkspaceLeaf) {
    return async (evt: MouseEvent) => {
      if (!this.relationship) return;

      const el = evt.target as HTMLElement;
      if (!anchorLeaf.view.containerEl.contains(el)) return;

      const link = LinkParser.findLinkElement(el);
      if (!link) return;

      evt.preventDefault();
      evt.stopPropagation();

      const href = LinkParser.getLinkHref(link);
      if (!href) return;

      const sourcePath = this.getLeafFilePath(this.relationship.anchorLeaf);
      const dest = this.plugin.app.metadataCache.getFirstLinkpathDest(href, sourcePath);

      if (dest) {
        await this.relationship.followerLeaf.openFile(dest);
        this.plugin.app.workspace.setActiveLeaf(this.relationship.anchorLeaf, { focus: false });
      }
    };
  }

  private hijackAnchorOpenFile(anchorLeaf: WorkspaceLeaf) {
    const originalOpenFile = anchorLeaf.openFile.bind(anchorLeaf);
    (anchorLeaf as any).__followerOriginalOpenFile = originalOpenFile;

    (anchorLeaf as any).openFile = async (file: TFile, state?: unknown) => {
      const fromLinkClick = Date.now() - this.anchorLinkClickAt < 500;

      if (this.relationship && fromLinkClick) {
        this.anchorLinkClickAt = 0;
        return this.relationship.followerLeaf.openFile(file, state as any);
      }

      this.endRelationship(false);
      this.restoreAnchorOpenFile(anchorLeaf);
      return originalOpenFile(file, state);
    };
  }

  private restoreAnchorOpenFile(anchorLeaf: WorkspaceLeaf) {
    if ((anchorLeaf as any).__followerOriginalOpenFile) {
      (anchorLeaf as any).openFile = (anchorLeaf as any).__followerOriginalOpenFile;
      delete (anchorLeaf as any).__followerOriginalOpenFile;
    }
  }
}

// ─── Main Plugin Class ────────────────────────────────────────────────────────

export default class FollowerPanePlugin extends Plugin {
  private relationshipManager!: RelationshipManager;
  private lastRightClickTarget: HTMLElement | null = null;

  async onload() {
    console.log('Follower Pane plugin loaded');

    this.relationshipManager = new RelationshipManager(this);

    this.registerDomEvent(document, 'contextmenu', (evt: MouseEvent) => {
      this.lastRightClickTarget = evt.target as HTMLElement;
      this.tryHandleReadingModeContextMenu(evt);
    }, true);

    this.registerEvent(
      this.app.workspace.on('editor-menu', this.handleEditorMenu.bind(this))
    );

    this.registerEvent(
      this.app.workspace.on('layout-change', () => this.relationshipManager.verifyFollowerExists())
    );

    FollowerUI.injectStyles();
  }

  onunload() {
    console.log('Follower Pane plugin unloaded');
    if (this.relationshipManager) {
      this.relationshipManager.endRelationship(false);
    }
    FollowerUI.removeStyles();
  }

  private tryHandleReadingModeContextMenu(evt: MouseEvent) {
    const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!activeView) return;

    if (activeView.getMode && activeView.getMode() !== 'preview') return;

    const target = evt.target as HTMLElement;
    const linkEl = LinkParser.findLinkElement(target);
    if (!linkEl) return;

    const href = LinkParser.getLinkHref(linkEl);
    if (!href) return;

    evt.preventDefault();
    evt.stopImmediatePropagation();

    const anchorLeaf = activeView.leaf;
    const sourcePath = activeView.file?.path ?? '';

    const menu = new Menu();

    menu.addItem((item) =>
      item
        .setTitle('Open link')
        .setIcon('go-to-file')
        .onClick(() => {
          this.app.workspace.openLinkText(href, sourcePath, false);
        })
    );

    menu.addItem((item) =>
      item
        .setTitle('Open in new tab')
        .setIcon('file-plus')
        .onClick(() => {
          this.app.workspace.openLinkText(href, sourcePath, 'tab');
        })
    );

    menu.addItem((item) =>
      item
        .setTitle('Open to the right')
        .setIcon('separator-vertical')
        .onClick(() => {
          this.app.workspace.openLinkText(href, sourcePath, 'split');
        })
    );

    menu.addSeparator();

    this.addFollowerMenuItems(menu, href, anchorLeaf);

    menu.showAtMouseEvent(evt);
  }

  private handleEditorMenu(menu: Menu, editor: Editor, info: MarkdownView | any) {
    const href = this.getHrefFromRightClick() || this.getHrefFromCursor(editor);

    if (!href) return;

    const leaf = info instanceof MarkdownView ? info.leaf : this.app.workspace.activeLeaf;
    if (!leaf) return;

    menu.addSeparator();
    this.addFollowerMenuItems(menu, href, leaf);
  }

  private getHrefFromRightClick(): string {
    if (this.lastRightClickTarget) {
      const linkEl = LinkParser.findLinkElement(this.lastRightClickTarget);
      if (linkEl) {
        return LinkParser.getLinkHref(linkEl);
      }
    }
    return '';
  }

  private getHrefFromCursor(editor: Editor): string {
    try {
      const cursor = editor.getCursor();
      const line = editor.getLine(cursor.line);
      return LinkParser.extractWikiLinkAt(line, cursor.ch);
    } catch (e) {
      return '';
    }
  }

  private addFollowerMenuItems(menu: Menu, href: string, anchorLeaf: WorkspaceLeaf) {
    menu.addItem((item) => {
      item
        .setTitle('Open in Follower Pane | Side by side →')
        .setIcon('layout-columns')
        .onClick(() => this.relationshipManager.createRelationship(href, anchorLeaf, 'vertical'));
    });

    menu.addItem((item) => {
      item
        .setTitle('Open in Follower Pane | Stacked ↓')
        .setIcon('layout-rows')
        .onClick(() => this.relationshipManager.createRelationship(href, anchorLeaf, 'horizontal'));
    });
  }
}
