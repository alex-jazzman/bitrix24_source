import { Dom, Type } from 'main.core';
import { Loader } from 'note.ui.loader';

import { TreeNode } from './tree-node';
import { SidebarLoader } from './sidebar-loader';
import { MoveNestedToggle } from './move-nested-toggle';
import { type MoveTargetTree } from '../application/move/move-target-tree';
import { type SidebarDocument } from '../type';

import '../styles/move-document-dialog.css';

const ROOT = 'root';
// The next page of a level is asked for a little before its sentinel scrolls into view.
const SENTINEL_MARGIN = '0px 0px 120px 0px';
// The title of the item with the focus is in view across when it starts no closer to the right edge than
// this; else the tree is panned to it, the chevron before it in view too.
const TITLE_ROOM = 96;
const TITLE_CONTEXT = 32;

let treeCount = 0;

function no(): boolean
{
	return false;
}

function nothing(): void
{}

// A variable the rows answer to is written only when it changes: a write lays the rows out again. The window
// is the only one to write them, so what it wrote last is what the element holds.
const writtenVariables: WeakMap<HTMLElement, Map<string, string>> = new WeakMap();

function writeVariable(element: HTMLElement, name: string, value: string): void
{
	const written = writtenVariables.get(element) ?? new Map();
	if (written.get(name) !== value)
	{
		Dom.style(element, name, value);
		written.set(name, value);
		writtenVariables.set(element, written);
	}
}

// The tree of the "Move article" window: the root of the chosen base and its articles, drawn with the
// rows of the sidebar in their `move-target` context. The rows read the tree of the window and tell it
// what was pressed; the keys of the tree are the window's own.
export const MoveDocumentDialog = {
	name: 'MoveDocumentDialog',
	components: {
		TreeNode,
		SidebarLoader,
		Loader,
		MoveNestedToggle,
	},
	props: {
		tree: { type: Object, required: true },
		// `error` of the last attempt to move, shown in the window; `submitting` while the move is on its way;
		// `collectionTitle` of the base the tree shows; `nested` - whether the "with nested articles" toggle
		// is shown and ticked.
		view: { type: Object, required: true },
		messages: { type: Object, required: true },
		setNested: { type: Function, default: null },
	},
	data(): Object
	{
		treeCount += 1;

		return {
			focusedId: ROOT,
			currentPlaceId: `note-move-dialog-current-${treeCount}`,
			placeLabelId: `note-move-dialog-place-${treeCount}`,
		};
	},
	computed: {
		model(): MoveTargetTree
		{
			return this.tree;
		},
		state(): Object
		{
			return this.tree.state;
		},
		hasCollection(): boolean
		{
			return this.state.collectionId !== null;
		},
		isOpening(): boolean
		{
			return this.state.opening === true;
		},
		rootChildren(): SidebarDocument[]
		{
			return this.model.childrenOf(null);
		},
		isRootSelected(): boolean
		{
			return this.state.selection !== null && this.state.selection.parentId === null;
		},
		selectedDocId(): number | null
		{
			return this.state.selection?.parentId ?? null;
		},
		focusedDocId(): number | null
		{
			return this.focusedId === ROOT ? null : this.focusedId;
		},
		// The root of the tree is the base itself; until its title is known it is named by the phrase.
		rootTitle(): string
		{
			return this.view.collectionTitle || this.messages.root;
		},
		isRootCurrent(): boolean
		{
			return this.model.isCurrentPlace(null);
		},
		rowMessages(): Object
		{
			return { favoritesRetry: this.messages.retry };
		},
		// The parts of the tree that change what is on screen: the rows to observe and the item to keep.
		renderKey(): string
		{
			return JSON.stringify([
				this.state.collectionId,
				this.state.opening,
				this.state.chain,
				this.state.expanded,
				Object.entries(this.state.branches).map(([key, branch]) => [key, branch.status, branch.items.length]),
			]);
		},
	},
	watch: {
		renderKey: {
			handler(): void
			{
				this.observeSentinels();
				this.keepFocusedItem();
				this.publishLayout();
			},
			flush: 'post',
		},
		// A base opened anew, or the chain of the article arrived: the item to land on is the chosen place.
		'state.collectionId': function(): void
		{
			this.focusSelection();
		},
		'state.chain': function(value: string): void
		{
			if (value !== 'loading')
			{
				this.focusSelection();
			}
		},
		// The tree comes on screen whole: the focus asked for while it was hidden lands on the chosen place,
		// unless the person has put it on a control meanwhile. The window itself holds it until then: its
		// focus trap puts it on the container once shown. The control the window was opened from is no
		// such place: the menu it was opened from gives the focus back to it as it goes, and without the
		// focus trap of the portal nothing takes it from there.
		'state.opening': function(value: boolean): void
		{
			if (value)
			{
				return;
			}

			const pending = this.pendingFocus;
			this.pendingFocus = null;
			const active = document.activeElement;
			const untouched = pending !== null && (
				!active
				|| !active.isConnected
				|| active === pending.element
				|| active === pending.opener
				|| active.contains(this.$el)
			);
			this.focusSelection({ force: untouched });
		},
	},
	created(): void
	{
		// Asked while the tree was still hidden: the element that had the focus then, to know whether
		// the person has put it somewhere else meanwhile.
		this.pendingFocus = null;
	},
	mounted(): void
	{
		this.observer = new IntersectionObserver(this.onSentinels, {
			root: this.$refs.scroller,
			rootMargin: SENTINEL_MARGIN,
		});
		this.focusSelection();
		this.observeSentinels();
		this.publishLayout();
		if (Type.isFunction(window.ResizeObserver))
		{
			this.resizeObserver = new ResizeObserver(() => this.publishLayout());
			this.resizeObserver.observe(this.$refs.scroller);
		}
	},
	beforeUnmount(): void
	{
		this.observer?.disconnect();
		this.observer = null;
		this.resizeObserver?.disconnect();
		this.resizeObserver = null;
	},
	methods: {
		no,
		nothing,
		getChildren(collectionId: number, parentId: number): SidebarDocument[]
		{
			return this.model.childrenOf(parentId);
		},
		isLoadingChildren(collectionId: number, parentId: number): boolean
		{
			return this.model.isLoading(parentId);
		},
		hasNextChildren(collectionId: number, parentId: number): boolean
		{
			return this.model.hasNext(parentId);
		},
		branchErrorOf(doc: SidebarDocument): string | null
		{
			return this.model.branchError(doc.id) ? this.messages.branchError : null;
		},
		isTargetDisabled(doc: SidebarDocument): boolean
		{
			return !this.model.isSelectable(doc.id);
		},
		// The place the article stands in is told as such to a screen reader.
		descriptionOf(doc: SidebarDocument): string | null
		{
			return this.model.isCurrentPlace(doc.id) ? this.currentPlaceId : null;
		},
		// The place a move is on its way to stays chosen until the answer.
		select(id: number | null): void
		{
			if (!this.view.submitting)
			{
				this.model.select(id);
			}
		},
		onSelect(doc: SidebarDocument): void
		{
			this.focusedId = Number(doc.id);
			this.select(doc.id);
		},
		onSelectRoot(): void
		{
			this.focusedId = ROOT;
			this.select(null);
		},
		onToggle(doc: SidebarDocument): void
		{
			// The item that had the focus may be inside the branch that closes. A pressed chevron may take the
			// focus itself, and it takes no keys: the focus goes to its item.
			const id = Number(doc.id);
			const hadFocus = this.$refs.tree?.contains(document.activeElement) === true;
			this.focusedId = id;
			this.model.toggle(doc);
			if (hadFocus)
			{
				this.$nextTick(() => {
					this.itemOf(id)?.focus();
				});
			}
		},
		onNestedChange(checked: boolean): void
		{
			this.setNested?.(checked);
		},
		onRetry(doc: SidebarDocument | null): void
		{
			this.model.retry(doc === null ? null : doc.id);
		},
		// The width of the tree on screen, as the sidebar publishes it for its own areas: the highlight of a row
		// and the end of a title answer to it, so they stay in view while the tree is panned. The tree itself is
		// as wide as its deepest row needs and no wider: a title that grows as the tree is panned does not
		// widen it.
		publishLayout(): void
		{
			const scroller = this.$refs.scroller;
			if (!(scroller instanceof HTMLElement))
			{
				return;
			}

			// Everything is read before anything is written: a write between two reads would lay the window out
			// once more.
			const style = getComputedStyle(scroller);
			const padding = (Number.parseFloat(style.paddingLeft) || 0) + (Number.parseFloat(style.paddingRight) || 0);
			const width = Math.floor(scroller.clientWidth - padding);
			if (width <= 0)
			{
				return;
			}

			let treeWidth = width;
			for (const row of scroller.querySelectorAll('.tree-row'))
			{
				treeWidth = Math.max(treeWidth, Math.ceil(Number.parseFloat(getComputedStyle(row).minWidth) || 0));
			}

			const pan = Math.round(scroller.scrollLeft);
			writeVariable(scroller, '--kb-vw', `${width}px`);
			writeVariable(scroller, '--note-move-tree-width', `${treeWidth}px`);
			writeVariable(scroller, '--note-move-tree-pan', `${pan}px`);
		},
		// How far the tree is panned: a title reaches the right edge of what is on screen. A scroll up or down
		// leaves the pan as it was, and the titles are not laid out again for it.
		publishPan(): void
		{
			const scroller = this.$refs.scroller;
			if (scroller instanceof HTMLElement)
			{
				writeVariable(scroller, '--note-move-tree-pan', `${Math.round(scroller.scrollLeft)}px`);
			}
		},
		// Every sentinel is observed anew after a change: one that stays in view after its page arrived
		// would otherwise never be reported again.
		observeSentinels(): void
		{
			if (!this.observer)
			{
				return;
			}

			this.observer.disconnect();
			for (const sentinel of this.$el.querySelectorAll('.js-doc-load-more-sentinel'))
			{
				this.observer.observe(sentinel);
			}
		},
		onSentinels(entries: IntersectionObserverEntry[]): void
		{
			for (const entry of entries)
			{
				if (entry.isIntersecting)
				{
					const parentId = entry.target.dataset.parentId;
					this.model.loadMore(parentId ? Number(parentId) : null);
				}
			}
		},
		items(): HTMLElement[]
		{
			return [...(this.$refs.tree?.querySelectorAll('li[role="treeitem"]') ?? [])];
		},
		idOf(item: HTMLElement): number | string
		{
			if (item.hasAttribute('data-move-root'))
			{
				return ROOT;
			}

			return Number(item.querySelector(':scope > .tree-row')?.dataset.docId);
		},
		itemOf(id: number | string): HTMLElement | null
		{
			return this.items().find((item) => this.idOf(item) === id) ?? null;
		},
		focusItem(item: HTMLElement | null): void
		{
			if (!item)
			{
				return;
			}

			this.focusedId = this.idOf(item);
			this.putFocus(item);
		},
		// The item holds its whole branch: the row of it is what has to be in view, the start of its title too.
		putFocus(item: HTMLElement): void
		{
			item.focus({ preventScroll: true });
			item.querySelector(':scope > .tree-row')?.scrollIntoView?.({ block: 'nearest' });
			this.revealTitle(item);
		},
		// A deep item starts past the right edge of a narrow window: the tree is panned to the start of its
		// title. The titles follow the pan as they always do.
		revealTitle(item: HTMLElement): void
		{
			const scroller = this.$refs.scroller;
			const title = item.querySelector(':scope > .tree-row .tree-title');
			if (!(scroller instanceof HTMLElement) || !(title instanceof HTMLElement))
			{
				return;
			}

			const left = scroller.scrollLeft;
			const start = title.getBoundingClientRect().left - scroller.getBoundingClientRect().left
				- scroller.clientLeft + left
			;
			const room = Math.min(TITLE_ROOM, scroller.clientWidth / 2);
			if (start >= left && start <= left + scroller.clientWidth - room)
			{
				return;
			}

			scroller.scrollLeft = Math.max(0, Math.round(start - TITLE_CONTEXT));
		},
		// `force` puts the focus there even from outside the tree: the window gives back a focus it lost.
		focusSelection({ force = false }: { force?: boolean } = {}): void
		{
			const hadFocus = force || this.$refs.tree?.contains(document.activeElement) === true;
			this.focusedId = this.selectedDocId ?? ROOT;
			this.$nextTick(() => {
				const item = this.itemOf(this.focusedId);
				item?.querySelector(':scope > .tree-row')?.scrollIntoView?.({ block: 'nearest' });
				if (hadFocus && item)
				{
					this.putFocus(item);
				}
			});
		},
		// Wherever the item with the focus went (a branch read anew, another base), the tree keeps one
		// item the Tab key lands on.
		keepFocusedItem(): void
		{
			if (this.hasCollection && !this.isOpening && this.itemOf(this.focusedId) === null)
			{
				this.focusedId = ROOT;
			}
		},
		onFocusIn(event: FocusEvent): void
		{
			const item = event.target.closest?.('li[role="treeitem"]');
			if (item && item === event.target)
			{
				this.focusedId = this.idOf(item);
			}
		},
		// The window may be shown before the tree has drawn the base it opened: the focus lands once it has.
		// `opener` is the control the window was opened from.
		focus(opener: HTMLElement | null = null): void
		{
			if (this.isOpening)
			{
				this.pendingFocus = { element: document.activeElement, opener };

				return;
			}

			this.$nextTick(() => {
				const item = this.itemOf(this.focusedId);
				if (item)
				{
					this.putFocus(item);
				}
			});
		},
		onKeydown(event: KeyboardEvent): void
		{
			const item = event.target;
			if (!item.matches?.('li[role="treeitem"]') || event.altKey || event.ctrlKey || event.metaKey)
			{
				return;
			}

			const handled = this.handleKey(event.key, item);
			if (handled)
			{
				event.preventDefault();
				event.stopPropagation();
			}
		},
		handleKey(key: string, item: HTMLElement): boolean
		{
			const items = this.items();
			const index = items.indexOf(item);
			const moves = {
				ArrowDown: () => items[index + 1],
				ArrowUp: () => items[index - 1],
				Home: () => items[0],
				End: () => items[items.length - 1],
			};

			if (moves[key])
			{
				this.focusItem(moves[key]() ?? null);

				return true;
			}

			switch (key)
			{
				case 'ArrowRight':
					this.expandOrEnter(items, index);

					return true;
				case 'ArrowLeft':
					this.collapseOrLeave(items, index);

					return true;
				case 'Enter':
				case ' ':
					this.choose(item);

					return true;
				default:
					return false;
			}
		},
		// A closed branch opens; an open one is stepped into.
		expandOrEnter(items: HTMLElement[], index: number): void
		{
			const item = items[index];
			const expanded = item.getAttribute('aria-expanded');
			if (expanded === 'false')
			{
				this.model.toggle(this.idOf(item));

				return;
			}

			const next = items[index + 1];
			if (expanded === 'true' && next && this.levelOf(next) === this.levelOf(item) + 1)
			{
				this.focusItem(next);
			}
		},
		// An open branch closes; anything else steps up to its parent. The root of the base stays open.
		collapseOrLeave(items: HTMLElement[], index: number): void
		{
			const item = items[index];
			const id = this.idOf(item);
			if (item.getAttribute('aria-expanded') === 'true' && id !== ROOT)
			{
				this.model.toggle(id);

				return;
			}

			this.focusItem(this.parentItemOf(items, index));
		},
		choose(item: HTMLElement): void
		{
			if (item.getAttribute('aria-disabled') === 'true')
			{
				return;
			}

			const id = this.idOf(item);
			this.select(id === ROOT ? null : id);
		},
		levelOf(item: HTMLElement): number
		{
			return Number(item.getAttribute('aria-level'));
		},
		parentItemOf(items: HTMLElement[], index: number): HTMLElement | null
		{
			const level = this.levelOf(items[index]);
			for (let i = index - 1; i >= 0; i--)
			{
				if (this.levelOf(items[i]) < level)
				{
					return items[i];
				}
			}

			return null;
		},
	},
	template: `
		<div class="note-move-dialog__body">
			<div
				v-if="view.error"
				class="note-move-dialog__error"
				role="alert"
				data-testid="note-move-dialog-error"
			>{{ view.error }}</div>
			<span :id="currentPlaceId" hidden>{{ messages.currentPlace }}</span>
			<div :id="placeLabelId" class="note-move-dialog__label">{{ messages.placeLabel }}</div>
			<div
				ref="scroller"
				class="note-move-dialog__tree"
				:aria-busy="isOpening ? 'true' : null"
				@scroll.passive="publishPan"
			>
				<div
					v-if="isOpening"
					class="note-move-dialog__loader"
					data-testid="note-move-dialog-loader"
				>
					<Loader />
				</div>
				<ul
					v-else-if="hasCollection"
					ref="tree"
					class="tree-branch"
					role="tree"
					:aria-labelledby="placeLabelId"
					data-testid="note-move-dialog-tree"
					@keydown="onKeydown"
					@focusin="onFocusIn"
				>
					<li
						class="is-move-target"
						role="treeitem"
						aria-level="1"
						aria-expanded="true"
						:aria-label="rootTitle"
						:aria-selected="String(isRootSelected)"
						:aria-describedby="isRootCurrent ? currentPlaceId : null"
						:tabindex="focusedId === 'root' ? 0 : -1"
						data-move-root
					>
						<div
							class="tree-row is-move-target"
							:class="{ 'is-active': isRootSelected }"
							style="--indent: 12px"
							data-testid="note-move-dialog-root"
							@click="onSelectRoot"
						>
							<span class="tree-row__pill" aria-hidden="true">
								<span class="tree-row__pill-fill"></span>
							</span>
							<span class="tree-item tree-button" :title="rootTitle">
								<span class="tree-row__indent" aria-hidden="true"></span>
								<span class="tree-disclosure-spacer note-move-dialog__root-glyph" aria-hidden="true">
									<span class="collection-row__icon note-collection-glyph"></span>
								</span>
								<span class="tree-title">{{ rootTitle }}</span>
							</span>
						</div>
						<ul class="tree-branch tree-children" role="group">
							<TreeNode
								v-for="doc in rootChildren"
								:key="doc.id"
								:doc="doc"
								:level="1"
								:selected-doc-id="selectedDocId"
								:expanded-docs="state.expanded"
								:get-children="getChildren"
								:is-loading-children="isLoadingChildren"
								:has-next-children="hasNextChildren"
								:can-edit-document="no"
								:can-manage-document="no"
								:is-document-favorite="no"
								:toggle-document-favorite="nothing"
								:branch-error-of="branchErrorOf"
								:messages="rowMessages"
								tree-namespace="move-target"
								row-context="move-target"
								:is-target-disabled="isTargetDisabled"
								:target-description-of="descriptionOf"
								:focused-doc-id="focusedDocId"
								@toggle="onToggle"
								@select="onSelect"
								@retry-branch="onRetry"
							/>
							<li v-if="model.isLoading(null)" class="sidebar-muted" role="none">
								<SidebarLoader :level="1" />
							</li>
							<li
								v-if="model.branchError(null)"
								class="sidebar-muted sidebar-muted--flow favorites-empty note-move-dialog__root-error"
								role="none"
							>
								{{ messages.branchError }}
								<button type="button" class="favorites-retry" @click="onRetry(null)">
									{{ messages.retry }}
								</button>
							</li>
							<li
								v-if="model.hasNext(null)"
								class="doc-load-more-sentinel js-doc-load-more-sentinel"
								data-parent-id=""
								role="none"
								aria-hidden="true"
							/>
						</ul>
					</li>
				</ul>
			</div>
			<MoveNestedToggle
				v-if="view.nested.shown"
				:checked="view.nested.checked"
				:disabled="view.submitting"
				:label="messages.withNested"
				:keeps-children="messages.keepsChildren"
				@update:checked="onNestedChange"
			/>
		</div>
	`,
};
