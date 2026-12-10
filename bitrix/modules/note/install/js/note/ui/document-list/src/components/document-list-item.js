import { Loc, Type } from 'main.core';
import { DateTimeFormat } from 'main.date';
import { Hint } from 'ui.hint';
import { BIcon, Set } from 'ui.icon-set.api.vue';
import { CounterSize, CounterStyle } from 'ui.cnt';
import { Counter } from 'ui.vue3.components.counter';
import { Checkbox } from 'ui.system.checkbox.vue';
import { NoteAvatarStack, avatarFallbackColor } from 'note.ui.avatar-stack';
import { DocumentPath } from './document-path';
import { findScrollRoot, ONE_SCREEN_AHEAD } from '../scroll-root';

export const DocumentListItem = {
	name: 'NoteDocumentListItem',
	components: {
		BIcon,
		Checkbox,
		Counter,
		DocumentPath,
		NoteAvatarStack,
	},
	props: {
		item: { type: Object, required: true },
		mode: {
			type: String,
			default: 'cards',
			validator: (value: string): boolean =>
				value === 'cards' || value === 'detailed',
		},
		selectionEnabled: {
			type: Boolean,
			default: false,
		},
		// The list supports multi-select: on desktop a checkbox appears on hover and its
		// click enters selection mode. Ignored on mobile (entered via a toolbar button).
		selectable: {
			type: Boolean,
			default: false,
		},
		isMobile: {
			type: Boolean,
			default: false,
		},
		selected: {
			type: Boolean,
			default: false,
		},
		// The knowledge base this card lies in was picked whole. A base in the bin goes back whole
		// and by itself, so the card is not part of the selection and never travels in the request -
		// it is shown ticked because it IS going back, and the tick is not the reader's to undo
		// here: the base is.
		coveredByBase: {
			type: Boolean,
			default: false,
		},
		// Record ids of the whole selection: a nested card is drawn by this component itself, so the
		// deeper levels look their own state up here instead of waiting for it from the list.
		// Typed loosely on purpose: `Set` in this file is the icon set, not the global one.
		selectedIds: {
			type: [Object, Array],
			default: () => [],
		},
		// Without a level loader, the card has no chevron or nested list.
		tree: {
			type: Object,
			default: null,
		},
		showEmoji: {
			type: Boolean,
			default: false,
		},
		// Depth in the tree. A card below the top level carries no menu of its own - its actions are
		// the group ones, from the toolbar - but it is picked like any other: a document taken out of
		// the middle of a branch whose parent stays deleted comes back to the root of its base.
		level: {
			type: Number,
			default: 0,
		},
	},
	emits: ['open', 'open-collection', 'open-path-segment', 'select'],
	emits: ['open', 'open-collection', 'select'],
	inject: {
		// The base of the addresses of the circuit the shell runs in; the combat one by
		// default, so nothing changes where no base is provided.
		noteRouterBase: { default: '/note/' },
		// The circuit the row belongs to. Combat by default, so a mount without the provide
		// is unchanged.
		isPublicMode: { default: false },
	},
	data(): Object
	{
		return {
			// Set on pointerdown over the checkbox and consumed in onSelectChange, so blur() runs
			// only for pointer input. Keyboard (Space) toggles fire `change` without a preceding
			// pointerdown and must keep focus for multi-select (WCAG 2.4.3). Not used in render.
			pointerToggle: false,
		};
	},
	computed: {
		title(): string
		{
			return String(this.item?.title ?? '');
		},
		// Identity for tests: a card is otherwise reachable only by its BEM class or its title, and a
		// list of cards is exactly the place where one of many has to be named.
		cardId(): number
		{
			return Number(this.item?.id ?? 0);
		},
		emoji(): string
		{
			return this.showEmoji && Type.isString(this.item?.emoji) ? this.item.emoji : '';
		},
		selectAriaLabel(): string
		{
			// The checkbox is visually labelled only by an aria-hidden box, so give screen
			// readers the document title as the accessible name.
			return Loc.getMessage('NOTE_DOCUMENT_LIST_SELECT_ITEM_ARIA', { '#TITLE#': this.title }) || '';
		},
		showAuthor(): boolean
		{
			const author = this.item?.author;
			if (!author)
			{
				return false;
			}

			return author.isSystem === true || Number(author.id) > 0;
		},
		author(): ?Object
		{
			return this.showAuthor ? this.item.author : null;
		},
		showCollection(): boolean
		{
			return this.mode === 'detailed'
				&& typeof this.item?.collectionTitle === 'string'
				&& this.item.collectionTitle !== '';
		},
		collectionTitle(): string
		{
			return this.showCollection ? String(this.item.collectionTitle) : '';
		},
		hasCollectionLink(): boolean
		{
			return this.showCollection && Number(this.item?.collectionId) > 0;
		},
		// A card carries one date - the date of the operation - and says by the state what kind of
		// operation it was. The flat lists that predate the sections still send their own field.
		trashedAtValue(): ?string
		{
			return this.item?.trashedAt || (this.item?.state === 'trashed' ? this.item?.changedAt : null);
		},
		archivedAtValue(): ?string
		{
			return this.item?.archivedAt || (this.item?.state === 'archived' ? this.item?.changedAt : null);
		},
		// Every card has one meaningful time in the title row. Archive and recycle-bin cards use the
		// time of that operation; a live card uses the last change. This keeps dates in one column
		// without repeating them next to the author in the footer.
		displayedDateValue(): ?string
		{
			if (this.item?.state === 'trashed')
			{
				return this.trashedAtValue;
			}

			if (this.item?.state === 'archived')
			{
				return this.archivedAtValue;
			}

			return this.item?.changedAt || null;
		},
		hasDisplayedDate(): boolean
		{
			return Boolean(this.displayedDateValue);
		},
		displayedDateLabel(): string
		{
			return this.hasDisplayedDate ? this.formatRelativeDate(this.displayedDateValue) : '';
		},
		displayedDateFullLabel(): string
		{
			return this.hasDisplayedDate ? this.formatFullDate(this.displayedDateValue) : '';
		},
		hasAuthor(): boolean
		{
			return this.author !== null;
		},
		hasMeta(): boolean
		{
			return this.showCollection || this.hasAuthor;
		},
		isRoot(): boolean
		{
			return this.level === 0;
		},
		// The path is filled in by the screen inside a node; in the
		// recycle bin and the archive it is empty - there the base is named by the section header.
		// A nested card never carries one: its place in the structure is read from the shift.
		pathSegments(): Array
		{
			return this.isRoot && Array.isArray(this.item?.path) ? this.item.path : [];
		},
		// {collectionId, documentId} - the identity of a node both in the level loader and in the
		// selection: a document id alone is not enough, the technical section has no base at all.
		node(): Object
		{
			return {
				collectionId: Number(this.item?.collectionId) || null,
				documentId: Number(this.item?.documentId ?? this.item?.id) || 0,
			};
		},
		// Drawn from `hasChildren`, not from a non-zero counter: the counter shows direct children
		// while nested ones may sit deeper.
		expandable(): boolean
		{
			return this.tree !== null && this.item?.hasChildren === true;
		},
		childCount(): number
		{
			return Number(this.item?.childCount) || 0;
		},
		childLevel(): ?Object
		{
			return this.expandable ? this.tree.level(this.node.collectionId, this.node.documentId) : null;
		},
		expanded(): boolean
		{
			return this.childLevel?.expanded === true;
		},
		children(): Array
		{
			return this.childLevel?.items || [];
		},
		childrenLoading(): boolean
		{
			return this.childLevel?.loading === true;
		},
		childrenHasMore(): boolean
		{
			return Boolean(this.childLevel?.cursor);
		},
		nestedLabel(): string
		{
			return Loc.getMessage('NOTE_DOCUMENT_LIST_NESTED_LABEL') || '';
		},
		nestedToggleClass(): Array<string>
		{
			return [
				'note-document-card__nested',
				this.expanded ? 'note-document-card__nested--open' : '',
			];
		},
		chevronIcon(): string
		{
			return Set.CHEVRON_RIGHT;
		},
		counterStyle(): string
		{
			return CounterStyle.TINTED_NO_ACCENT;
		},
		counterSize(): string
		{
			return CounterSize.SMALL;
		},
		// A trashed card the surface can do nothing with takes no checkbox: neither restoring nor
		// deleting for good is offered to this reader.
		operable(): boolean
		{
			return this.item?.state !== 'trashed'
				|| this.item?.canRestore === true
				|| this.item?.canHardDelete === true;
		},
		// What the box shows. A card covered by its base is drawn ticked without being in the
		// selection - that is the whole point of picking a base: one unit, all of its content.
		selectionShown(): boolean
		{
			return this.coveredByBase || this.selected;
		},
		selectedSet(): Object
		{
			const ids = this.selectedIds;

			return typeof ids?.has === 'function'
				? ids
				: new globalThis.Set(Array.isArray(ids) ? ids : [])
			;
		},
		// Desktop-only: render a checkbox that stays hidden until the card is hovered; clicking
		// it enters selection mode. Once mode is active the checkbox is shown unconditionally.
		showHoverSelect(): boolean
		{
			return this.selectable && this.operable && !this.isMobile && !this.selectionEnabled;
		},
		// Mobile: in management sections the checkbox is shown permanently, so entering
		// selection mode does not require a separate toolbar button. The first tap toggles
		// selection just like the desktop hover checkbox.
		showMobileSelect(): boolean
		{
			return this.selectable && this.operable && this.isMobile;
		},
		showSelectBox(): boolean
		{
			return (this.selectionEnabled && (this.operable || this.coveredByBase))
				|| this.showHoverSelect
				|| this.showMobileSelect;
		},
		rootClass(): Array<string>
		{
			return [
				'note-document-card',
				this.mode === 'detailed' ? 'note-document-card--detailed' : '',
				this.showHoverSelect ? 'note-document-card--hover-select' : '',
				this.selectionEnabled ? 'note-document-card--selecting' : '',
				this.selectionEnabled && this.selectionShown ? 'note-document-card--picked' : '',
			];
		},
		// The card avatar is note.ui.avatar-stack in row mode (one participant), so an author looks
		// the same here as in the activity feed, the history tiles and the viewers list. `color` is
		// the server identity hue (see IdentityColor); the palette stays a defensive fallback for a
		// payload built before that field existed.
		authorParticipants(): Array
		{
			const author = this.author;
			if (!author)
			{
				return [];
			}

			return [{
				id: Number(author.id) || 0,
				name: String(author.name || ''),
				avatar: author.photoUrl || null,
				color: author.color || avatarFallbackColor(author.id),
			}];
		},
		docHref(): string
		{
			const raw = this.item?.documentId ?? this.item?.id;
			const id = Number(raw);

			return Number.isFinite(id) && id > 0 ? `${this.noteRouterBase}document/${id}/` : '';
		},
		collectionHref(): string
		{
			if (!this.hasCollectionLink)
			{
				return '';
			}
			const id = Number(this.item?.collectionId);

			return Number.isFinite(id) && id > 0 ? `${this.noteRouterBase}workspace/${id}/` : '';
		},
	},
	mounted()
	{
		this.childrenObserver = null;
		this.refreshHints();
		this.setupChildrenObserver();
	},
	updated()
	{
		this.refreshHints();
		this.setupChildrenObserver();
	},
	beforeUnmount()
	{
		this.destroyChildrenObserver();
	},
	methods: {
		emitSelectToggle(): void
		{
			// `activate` tells the page to switch into selection mode first — set when the click
			// arrives from the hover checkbox (mode not yet on).
			// The node travels along with the record id: the unit of selection is a branch, and a
			// branch is identified by the knowledge base plus the document.
			this.$emit('select', {
				id: Number(this.item?.id) || 0,
				collectionId: this.node.collectionId,
				documentId: this.node.documentId,
				// Whether anything lies inside: the operation asks about the nested ones only when
				// the selection actually holds a branch.
				hasChildren: this.item?.hasChildren === true,
				selected: !this.selected,
				activate: !this.selectionEnabled,
			});
		},
		isChildSelected(child: Object): boolean
		{
			return this.selectedSet.has(Number(child?.id));
		},
		// A pick made deeper in the branch is the page's business all the same: the card only passes
		// it up, so the selection stays in one place however deep the click happened.
		onChildSelect(payload: Object): void
		{
			this.$emit('select', payload);
		},
		onCardClick(event: MouseEvent): void
		{
			// In selection mode a click anywhere on the card toggles it (fallback for cards
			// without a title-link overlay); interactive children stop propagation themselves.
			// A card covered by its base is not the reader's to untick here - the base is.
			if (!this.selectionEnabled || this.coveredByBase)
			{
				return;
			}
			event.preventDefault();
			this.emitSelectToggle();
		},
		onTitleClick(event: MouseEvent): void
		{
			// In selection mode the whole card (the stretched title-link overlay) toggles
			// selection instead of opening the document.
			if (this.selectionEnabled)
			{
				event.preventDefault();
				event.stopPropagation();
				this.emitSelectToggle();

				return;
			}
			// Let the browser handle modifier keys, middle/right click natively
			if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
			{
				return;
			}
			event.preventDefault();
			this.$emit('open', this.item);
		},
		// Only this card's own subtree: nested cards are separate components and initialise their
		// own hints, so walking the whole node would bind them twice.
		refreshHints(): void
		{
			const card = this.$refs.card;
			if (card instanceof HTMLElement)
			{
				Hint.init(card);
			}
		},
		// Nested cards are the same component, so their intents travel up through the parent card.
		onOpen(item: Object): void
		{
			this.$emit('open', item);
		},
		onOpenCollection(payload: Object): void
		{
			this.$emit('open-collection', payload);
		},
		onPathSegment(segment: Object): void
		{
			this.$emit('open-path-segment', segment);
		},
		onToggleChildren(event: MouseEvent): void
		{
			// The card itself is a navigation; opening the level is not.
			const button = event?.currentTarget;
			event?.stopPropagation?.();
			this.tree?.toggle(this.node);

			// A mouse click leaves focus on the sole of the card, and focus anywhere inside the card
			// holds the hover checkbox open (:focus-within) long after the pointer has gone. Keyboard
			// focus stays where it is - that is how the level is operated (WCAG 2.4.3); `detail` is
			// zero only for the click a keyboard produced.
			if (event?.detail > 0 && button instanceof HTMLElement)
			{
				button.blur();
			}
		},
		// The level below the card continues by itself as the reader scrolls into it, the same way the
		// list around the card does. The observer lives on the card that owns the level: a card draws
		// the cards under it, so nobody above knows which of them is the one still reading.
		setupChildrenObserver(): void
		{
			this.destroyChildrenObserver();

			const sentinel = this.$refs.childrenSentinel;
			if (!(sentinel instanceof HTMLElement))
			{
				return;
			}

			this.childrenObserver = new IntersectionObserver((entries) => {
				const entry = entries[0];
				if (entry?.isIntersecting && this.childrenHasMore && !this.childrenLoading)
				{
					this.tree?.loadMore(this.node.collectionId, this.node.documentId);
				}
			}, {
				// The panel the list scrolls in, and a screen of it - see the same pair in the list
				// itself. The sentinel is rendered only for an open level, so nothing is asked for until
				// the level is actually open. That is right:
				// a level the reader is closing has no next page to want.
				root: findScrollRoot(sentinel),
				rootMargin: ONE_SCREEN_AHEAD,
			});

			this.childrenObserver.observe(sentinel);
		},
		destroyChildrenObserver(): void
		{
			if (this.childrenObserver)
			{
				this.childrenObserver.disconnect();
				this.childrenObserver = null;
			}
		},
		onActionsClick(event: MouseEvent): void
		{
			event?.stopPropagation?.();
		},
		onSelectClick(event: MouseEvent): void
		{
			// Keep the click off the card overlay so the document does not open
			event?.stopPropagation?.();
		},
		onSelectPointerDown(): void
		{
			// Mark that the imminent toggle is pointer-driven; keyboard toggles never reach here.
			this.pointerToggle = true;
		},
		onSelectKeyDown(): void
		{
			// Keyboard interaction (Space) fires keydown before change — clear any pointer flag left
			// stale by a cancelled pointer gesture (pointerdown without a following change), so the
			// keyboard toggle never wrongly triggers blur.
			this.pointerToggle = false;
		},
		onSelectChange(event: Event): void
		{
			// Stateless component: emit the intended toggle relative to the current prop; the page owns selection
			this.emitSelectToggle();

			// Drop focus only for pointer input: a deselect that exits selection mode collapses the
			// checkbox back to `width: 0` (see document-list.css), and a pointer click leaves no
			// `:focus-visible` to hold it open, so the focus would sit on an invisible element.
			// Keyboard users must keep focus so multi-select stays operable (WCAG 2.4.3).
			const pointerDriven = this.pointerToggle;
			this.pointerToggle = false;
			if (!pointerDriven)
			{
				return;
			}
			const input = event?.target;
			if (input instanceof HTMLElement)
			{
				input.blur();
			}
		},
		onCollectionClick(event: MouseEvent): void
		{
			// In selection mode the collection chip toggles the card too, never navigates.
			if (this.selectionEnabled)
			{
				event?.preventDefault?.();
				event?.stopPropagation?.();
				this.emitSelectToggle();

				return;
			}
			if (!this.hasCollectionLink)
			{
				return;
			}
			event?.stopPropagation?.();
			// Let the browser handle modifier keys, middle/right click natively
			if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
			{
				return;
			}
			event.preventDefault();
			this.$emit('open-collection', {
				collectionId: Number(this.item?.collectionId) || 0,
				collectionTitle: this.collectionTitle,
			});
		},
		toTimestampSec(value: ?string): ?number
		{
			if (typeof value !== 'string' || value === '')
			{
				return null;
			}
			const ms = Date.parse(value);
			if (Number.isNaN(ms))
			{
				return null;
			}

			return Math.floor(ms / 1000);
		},
		formatRelativeDate(value: ?string): string
		{
			const ts = this.toTimestampSec(value);

			return ts === null ? '' : DateTimeFormat.format('x', ts);
		},
		formatFullDate(value: ?string): string
		{
			const ts = this.toTimestampSec(value);
			if (ts === null)
			{
				return '';
			}
			const bitrixFormat = Loc.getMessage('FORMAT_DATETIME') || 'DD.MM.YYYY HH:MI:SS';
			const phpFormat = DateTimeFormat.convertBitrixFormat(bitrixFormat);

			return DateTimeFormat.format(phpFormat, ts);
		},
	},
	// The card is out of the tab order but focusable: DocumentList parks the focus here when the
	// paging retry unmounts the button it was pressed on, and a click on a child with nothing
	// focusable of its own lands here too - which is why the hover-select rule asks for
	// `:focus-visible` and not `:focus-within` (see document-list.css).
	// language=Vue
	template: `
		<div class="note-document-node">
			<div
				ref="card"
				:class="rootClass"
				:data-testid="'note-document-card-' + cardId"
				tabindex="-1"
				@click="onCardClick"
			>
				<DocumentPath
					v-if="pathSegments.length > 0"
					class="note-document-card__path"
					:segments="pathSegments"
					@open-segment="onPathSegment"
				/>
				<div class="note-document-card__header">
					<!-- The design-system checkbox hands every attribute and listener to its input, so the
					     card's own class and pointer handlers live on this wrapper. The page owns the
					     selection: the box only mirrors selectionShown and reports the native change. -->
					<span
						v-if="showSelectBox"
						class="note-document-card__select"
						@click.stop="onSelectClick"
						@pointerdown="onSelectPointerDown"
					>
						<Checkbox
							:model-value="selectionShown"
							:disabled="coveredByBase"
							:aria-label="selectAriaLabel"
							:data-testid="'note-document-card-select-' + cardId"
							@keydown="onSelectKeyDown"
							@change="onSelectChange"
						/>
					</span>
					<div class="note-document-card__title-cluster">
						<span
							v-if="emoji"
							class="note-document-card__emoji"
							aria-hidden="true"
						>{{ emoji }}</span>
						<a
							v-if="docHref"
							class="note-document-card__title note-document-card__title-link ui-headline --md"
							:href="docHref"
							:data-testid="'note-document-card-title-' + cardId"
							@click="onTitleClick"
						>{{ title }}</a>
						<span v-else class="note-document-card__title ui-headline --md">{{ title }}</span>
					</div>
					<span
						v-if="hasDisplayedDate"
						class="note-document-card__date"
						:data-hint="displayedDateFullLabel"
						data-hint-no-icon
						data-hint-interactivity
						data-hint-center
					>{{ displayedDateLabel }}</span>
					<div
						v-if="$slots.actions && isRoot"
						class="note-document-card__header-action"
						@click="onActionsClick"
					>
						<slot name="actions" :item="item" />
					</div>
				</div>
				<div v-if="hasMeta" class="note-document-card__content">
					<div v-if="showCollection" class="note-document-card__collection">
						<a
							v-if="hasCollectionLink"
							:href="collectionHref"
							class="note-document-card__collection-link"
							@click="onCollectionClick"
						>
							<span class="note-document-card__collection-icon" aria-hidden="true"></span>
							<span class="note-document-card__collection-name">{{ collectionTitle }}</span>
						</a>
						<span v-else class="note-document-card__collection-link">
							<span class="note-document-card__collection-icon" aria-hidden="true"></span>
							<span class="note-document-card__collection-name">{{ collectionTitle }}</span>
						</span>
					</div>
					<div v-if="hasAuthor" class="note-document-card__footer">
						<div v-if="author" class="note-document-card__author">
							<NoteAvatarStack
								class="note-document-card__avatar"
								:participants="authorParticipants"
								:inline="true"
								:show-hints="false"
							/>
							<span class="note-document-card__author-name">{{ author.name }}</span>
						</div>
					</div>
				</div>
				<!-- Sole of the card: the strip that opens the next level of nesting. It reaches the
					 very edges of the card, so the click zone is the width of the card and not the
					 length of the label. -->
				<button
					v-if="expandable"
					type="button"
					:class="nestedToggleClass"
					:aria-expanded="expanded ? 'true' : 'false'"
					:data-testid="'note-document-card-nested-' + cardId"
					@click="onToggleChildren"
				>
					<span class="note-document-card__nested-chevron" aria-hidden="true">
						<BIcon :name="chevronIcon" :size="16" />
					</span>
					<span class="note-document-card__nested-label">{{ nestedLabel }}</span>
					<Counter
						class="note-document-card__nested-counter"
						:value="childCount"
						:style="counterStyle"
						:size="counterSize"
					/>
				</button>
			</div>
			<!-- Nested documents are cards UNDER the parent, shifted right and held by a guide line -
				 the same way the sidebar shows a level, only the unit here is a card. The level below
				 is drawn by this very component: Vue resolves the name of the component inside its own
				 template. -->
			<div v-if="expandable && expanded" class="note-document-card__children">
				<NoteDocumentListItem
					v-for="child in children"
					:key="child.id"
					:item="child"
					:mode="mode"
					:tree="tree"
					:level="level + 1"
					:is-mobile="isMobile"
					:selection-enabled="selectionEnabled"
					:selectable="selectable"
					:covered-by-base="coveredByBase"
					:show-emoji="showEmoji"
					:selected-ids="selectedIds"
					:selected="isChildSelected(child)"
					@open="onOpen"
					@open-collection="onOpenCollection"
					@open-path-segment="onPathSegment"
					@select="onChildSelect"
				/>
				<div
					v-if="childrenHasMore && !childrenLoading"
					ref="childrenSentinel"
					class="note-document-cards__sentinel"
				></div>
			</div>
		</div>
	`,
};
