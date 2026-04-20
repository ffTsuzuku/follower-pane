import { Plugin, WorkspaceLeaf, Menu, Editor, MarkdownView, TFile } from 'obsidian';

interface FollowerRelationship {
  anchorLeaf: WorkspaceLeaf;
  followerLeaf: WorkspaceLeaf;
  anchorClickHandler: (evt: MouseEvent) => void;
}

export default class FollowerPanePlugin extends Plugin {
  private relationship: FollowerRelationship | null = null;
  private lastRightClickedEl: HTMLElement | null = null;

  async onload() {
    console.log('Follower Pane plugin loaded');

    // Track right-clicks so we know which element triggered the context menu
    this.registerDomEvent(document, 'contextmenu', (evt: MouseEvent) => {
      this.lastRightClickedEl = evt.target as HTMLElement;
    });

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

  // ─── Context Menu ────────────────────────────────────────────────────────────

  handleEditorMenu(menu: Menu, editor: Editor, view: MarkdownView) {
    if (!this.lastRightClickedEl) return;

    // Walk up the DOM to find the nearest internal link
    const linkEl = this.lastRightClickedEl.closest('.internal-link') as HTMLElement | null;
    if (!linkEl) return;

    const href = linkEl.getAttribute('href') || linkEl.dataset.href || '';
    if (!href) return;

    menu.addSeparator();

    menu.addItem((item) => {
      item
        .setTitle('Open in Follower Pane | Side by side →')
        .setIcon('layout-columns')
        .onClick(() => this.openFollower(href, view.leaf, 'vertical'));
    });

    menu.addItem((item) => {
      item
        .setTitle('Open in Follower Pane | Stacked ↓')
        .setIcon('layout-rows')
        .onClick(() => this.openFollower(href, view.leaf, 'horizontal'));
    });
  }

  // ─── Open Follower ────────────────────────────────────────────────────────────

  async openFollower(
    target: string,
    anchorLeaf: WorkspaceLeaf,
    direction: 'vertical' | 'horizontal'
  ) {
    // Tear down any previous relationship (without detaching the old follower)
    if (this.relationship) {
      this.endRelationship(false);
    }

    // Split from the anchor leaf — false = place AFTER (right or bottom)
    const followerLeaf = this.app.workspace.createLeafBySplit(
      anchorLeaf,
      direction,
      false
    );

    // Resolve link target to a file and open it
    const anchorFile = (anchorLeaf.view as MarkdownView).file;
    const sourcePath = anchorFile ? anchorFile.path : '';
    const file = this.app.metadataCache.getFirstLinkpathDest(target, sourcePath);
    if (file) {
      await followerLeaf.openFile(file);
    }

    // Click handler: intercept internal-link clicks inside the anchor pane
    const anchorEl = anchorLeaf.view.containerEl;
    const clickHandler = async (evt: MouseEvent) => {
      const el = evt.target as HTMLElement;
      const link = el.closest('.internal-link') as HTMLElement | null;
      if (!link || !this.relationship) return;

      evt.preventDefault();
      evt.stopPropagation();

      const href = link.getAttribute('href') || link.dataset.href || '';
      if (!href) return;

      const anchorFile = (this.relationship.anchorLeaf.view as MarkdownView).file;
      const sp = anchorFile ? anchorFile.path : '';
      const dest = this.app.metadataCache.getFirstLinkpathDest(href, sp);
      if (dest) {
        await this.relationship.followerLeaf.openFile(dest);
        // Keep focus on anchor pane
        this.app.workspace.setActiveLeaf(this.relationship.anchorLeaf, { focus: false });
      }
    };

    anchorEl.addEventListener('click', clickHandler, true);

    // Monkey-patch openFile on the anchor leaf to detect manual navigation away
    // (e.g. file explorer click, search result, quick switcher)
    const originalOpenFile = anchorLeaf.openFile.bind(anchorLeaf);
    (anchorLeaf as any).__followerOriginalOpenFile = originalOpenFile;
    (anchorLeaf as any).openFile = async (file: TFile, state?: unknown) => {
      // Navigation away from anchor — end the relationship first
      this.endRelationship(false);
      // Restore and then call through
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
      // Follower was closed — end relationship without trying to detach it
      this.endRelationship(false);
    }
  }

  // ─── End Relationship ────────────────────────────────────────────────────────

  endRelationship(detachFollower: boolean) {
    if (!this.relationship) return;

    const { anchorLeaf, followerLeaf, anchorClickHandler } = this.relationship;

    // Remove our click interceptor
    anchorLeaf.view.containerEl.removeEventListener('click', anchorClickHandler, true);

    // Restore patched openFile if it's still ours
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

    // tabHeaderEl is an internal but stable Obsidian property
    const tabHeader = (leaf as any).tabHeaderEl as HTMLElement | undefined;
    if (tabHeader) {
      const dot = tabHeader.createEl('span', { cls: 'follower-pane-dot' });
      dot.setAttribute('aria-label', 'Follower Pane');
    }
  }

  removeFollowerIndicator() {
    document.querySelectorAll('.follower-pane-dot').forEach((el) => el.remove());
  }

  // ─── Styles ──────────────────────────────────────────────────────────────────

  injectStyles() {
    const existing = document.getElementById('follower-pane-styles');
    if (existing) existing.remove();

    const style = document.createElement('style');
    style.id = 'follower-pane-styles';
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

  // ─── Cleanup ─────────────────────────────────────────────────────────────────

  onunload() {
    console.log('Follower Pane plugin unloaded');
    this.endRelationship(false);
    document.getElementById('follower-pane-styles')?.remove();
  }
}
