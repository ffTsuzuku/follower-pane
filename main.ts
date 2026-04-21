import { Plugin, WorkspaceLeaf, Menu, Editor, MarkdownView, TFile, setIcon } from 'obsidian';

interface FollowerRelationship {
  anchorLeaf: WorkspaceLeaf;
  followerLeaf: WorkspaceLeaf;
  anchorClickHandler: (evt: MouseEvent) => void;
}

export default class FollowerPanePlugin extends Plugin {
  private relationship: FollowerRelationship | null = null;
  private lastRightClickTarget: HTMLElement | null = null;

  async onload() {
    console.log('Follower Pane plugin loaded');

    // Track right-clicks so we know which element triggered the context menu
    this.registerDomEvent(document, 'contextmenu', (evt: MouseEvent) => {
      this.lastRightClickTarget = evt.target as HTMLElement;
      this.tryHandleReadingModeContextMenu(evt);
    }, true);

    // Hook into the editor context menu
    this.registerEvent(
      this.app.workspace.on('editor-menu', this.handleEditorMenu.bind(this))
    );

    // Detect follower pane being closed via layout changes
    this.registerEvent(
      this.app.workspace.on('layout-change', this.handleLayoutChange.bind(this))
    );

    this.injectStyles();
  }

  // ─── Reading Mode Context Menu ────────────────────────────────────────────────

  tryHandleReadingModeContextMenu(evt: MouseEvent) {
    const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!activeView) return;

    if (activeView.getMode && activeView.getMode() !== 'preview') return;

    const target = evt.target as HTMLElement;
    const linkEl = this.findLinkElement(target);
    if (!linkEl) return;

    const href = this.getLinkHref(linkEl);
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

  // ─── Editor Context Menu (Live Preview + Source Mode) ─────────────────────────

  handleEditorMenu(menu: Menu, editor: Editor, info: MarkdownView | any) {
    let href = '';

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
        // Not all editors support getting cursor
      }
    }

    if (!href) {
      return;
    }

    const leaf = info instanceof MarkdownView ? info.leaf : this.app.workspace.activeLeaf;
    if (!leaf) return;

    menu.addSeparator();

    this.addFollowerMenuItems(menu, href, leaf);
  }

  // ─── Shared Menu Items ────────────────────────────────────────────────────────

  addFollowerMenuItems(menu: Menu, href: string, anchorLeaf: WorkspaceLeaf) {
    menu.addItem((item) => {
      item
        .setTitle('Open in Follower Pane | Side by side →')
        .setIcon('layout-columns')
        .onClick(() => this.openFollower(href, anchorLeaf, 'vertical'));
    });

    menu.addItem((item) => {
      item
        .setTitle('Open in Follower Pane | Stacked ↓')
        .setIcon('layout-rows')
        .onClick(() => this.openFollower(href, anchorLeaf, 'horizontal'));
    });
  }

  // ─── Link Detection Helpers ───────────────────────────────────────────────────

  findLinkElement(el: HTMLElement): HTMLElement | null {
    return el.closest('.internal-link') || el.closest('[data-href]');
  }

  getLinkHref(el: HTMLElement): string {
    return el.getAttribute('data-href') || el.getAttribute('href') || '';
  }

  extractWikiLinkAt(line: string, ch: number): string {
    const regex = /\[\[([^\]|#]+)(?:[|#][^\]]*)?\]\]/g;
    let match;
    while ((match = regex.exec(line)) !== null) {
      if (ch >= match.index && ch <= match.index + match[0].length) {
        return match[1].trim();
      }
    }
    return '';
  }

  // ─── Open Follower ────────────────────────────────────────────────────────────

  async openFollower(
    target: string,
    anchorLeaf: WorkspaceLeaf,
    direction: 'vertical' | 'horizontal'
  ) {
    if (this.relationship) {
      this.endRelationship(false);
    }

    const followerLeaf = this.app.workspace.createLeafBySplit(
      anchorLeaf,
      direction,
      false
    );

    const anchorFile = (anchorLeaf.view as any)?.file;
    const sourcePath = anchorFile ? anchorFile.path : '';
    const file = this.app.metadataCache.getFirstLinkpathDest(target, sourcePath);
    if (file) {
      await followerLeaf.openFile(file);
    }

    const anchorEl = anchorLeaf.view.containerEl;
    const clickHandler = async (evt: MouseEvent) => {
      const el = evt.target as HTMLElement;
      const link = this.findLinkElement(el);
      if (!link || !this.relationship) return;

      evt.preventDefault();
      evt.stopPropagation();

      const href = this.getLinkHref(link);
      if (!href) return;

      const anchorFile = (this.relationship.anchorLeaf.view as any)?.file;
      const sp = anchorFile ? anchorFile.path : '';
      const dest = this.app.metadataCache.getFirstLinkpathDest(href, sp);
      if (dest) {
        await this.relationship.followerLeaf.openFile(dest);
        this.app.workspace.setActiveLeaf(this.relationship.anchorLeaf, { focus: false });
      }
    };

    anchorEl.addEventListener('click', clickHandler, true);

    const originalOpenFile = anchorLeaf.openFile.bind(anchorLeaf);
    (anchorLeaf as any).__followerOriginalOpenFile = originalOpenFile;
    (anchorLeaf as any).openFile = async (file: TFile, state?: unknown) => {
      this.endRelationship(false);
      (anchorLeaf as any).openFile = originalOpenFile;
      delete (anchorLeaf as any).__followerOriginalOpenFile;
      return originalOpenFile(file, state);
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

  endRelationship(detachFollower: boolean) {
    if (!this.relationship) return;

    const { anchorLeaf, followerLeaf, anchorClickHandler } = this.relationship;

    anchorLeaf.view.containerEl.removeEventListener('click', anchorClickHandler, true);

    if ((anchorLeaf as any).__followerOriginalOpenFile) {
      (anchorLeaf as any).openFile = (anchorLeaf as any).__followerOriginalOpenFile;
      delete (anchorLeaf as any).__followerOriginalOpenFile;
    }

    this.removeFollowerIndicator();

    if (detachFollower) {
      followerLeaf.detach();
    }

    this.relationship = null;
  }

  // ─── Visual Indicator ────────────────────────────────────────────────────────

  addFollowerIndicator(leaf: WorkspaceLeaf) {
    this.removeFollowerIndicator();

    const banner = document.createElement('div');
    banner.classList.add('follower-pane-banner');
    banner.setText('Follower Pane');
    leaf.view.containerEl.appendChild(banner);

  }

  removeFollowerIndicator() {
    document.querySelectorAll('.follower-pane-banner').forEach((el) => el.remove());
  }

  // ─── Styles ──────────────────────────────────────────────────────────────────

  injectStyles() {
    const existing = document.getElementById('follower-pane-styles');
    if (existing) existing.remove();

    const style = document.createElement('style');
    style.id = 'follower-pane-styles';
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
    console.log('Follower Pane plugin unloaded');
    this.endRelationship(false);
    document.getElementById('follower-pane-styles')?.remove();
  }
}
