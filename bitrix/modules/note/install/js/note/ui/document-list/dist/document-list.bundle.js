/* eslint-disable */
this.BX = this.BX || {};
this.BX.Note = this.BX.Note || {};
(function (exports, ui_system_typography, ui_system_checkbox, ui_iconSet_outline, ui_iconSet_actions, main_core, ui_vue3, note_ui_loader, main_date, ui_hint, ui_iconSet_api_vue, ui_cnt, ui_vue3_components_counter, ui_system_checkbox_vue, note_ui_avatarStack, ui_actionPanel, ui_iconSet_api_core, note_ui_themeContext) {
	'use strict';

	// A segment carries the state of what it points at: a trashed one is a trash can, an archived
	// one a box, a live one nothing at all.
	const STATE_ICON = {
		trashed: ui_iconSet_api_vue.Outline.TRASHCAN,
		archived: ui_iconSet_api_vue.Outline.BOX_WITH_LID
	};

	/**
	 * The path to a document - where it lies. Drawn where a list mixes parents: on the card of a
	 * node opened from the recycle bin or the archive.
	 *
	 * The first segment is the knowledge base itself. Segments hidden by access rights do not reach
	 * the client at all: the name of a document gives away the existence of an object one has no
	 * access to, so the path simply starts at the first segment one may see.
	 */
	const DocumentPath = {
		name: 'NoteDocumentPath',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			segments: {
				type: Array,
				default: () => []
			},
			// A path longer than two levels folds in the middle; the full one lives in the tooltip.
			// Inside a node the path is shown whole - see the screens of a deleted and archived node.
			collapse: {
				type: Boolean,
				default: true
			}
		},
		emits: ['open-segment'],
		computed: {
			visibleSegments() {
				return this.segments.filter(segment => String(segment?.title || '') !== '');
			},
			isCollapsed() {
				return this.collapse && this.visibleSegments.length > 2;
			},
			shownSegments() {
				if (!this.isCollapsed) {
					return this.visibleSegments.map((segment, index) => ({
						segment,
						index
					}));
				}
				const last = this.visibleSegments.length - 1;
				return [{
					segment: this.visibleSegments[0],
					index: 0
				}, {
					segment: this.visibleSegments[last],
					index: last
				}];
			},
			fullPath() {
				return this.visibleSegments.map(segment => segment.title).join(' / ');
			},
			expandLabel() {
				return main_core.Loc.getMessage('NOTE_DOCUMENT_LIST_PATH_FULL') || '';
			}
		},
		methods: {
			stateIcon(segment) {
				return STATE_ICON[segment?.state] || '';
			},
			// The state matters more than the kind: an archived knowledge base gets a box, not
			// a library glyph.
			showBaseIcon(segment) {
				return segment?.isBase === true && this.stateIcon(segment) === '';
			},
			onSegmentClick(entry) {
				this.$emit('open-segment', entry.segment);
			},
			// Identity for tests: the segments of a path differ only by their label, which is the title of
			// a document - so a test names them by what they point at.
			segmentTestId(segment) {
				return segment?.isBase === true ? `note-document-path-base-${Number(segment?.collectionId ?? 0)}` : `note-document-path-segment-${Number(segment?.documentId ?? 0)}`;
			}
		},
		// language=Vue
		template: `
		<div v-if="visibleSegments.length > 0" class="note-document-path">
			<template v-for="(entry, position) in shownSegments" :key="entry.index">
				<template v-if="position > 0">
					<span
						v-if="isCollapsed"
						class="note-document-path__separator"
						aria-hidden="true"
					>/</span>
					<span
						v-if="isCollapsed"
						class="note-document-path__ellipsis"
						:title="fullPath"
						role="img"
						:aria-label="expandLabel"
					>&hellip;</span>
					<span class="note-document-path__separator" aria-hidden="true">/</span>
				</template>
				<button
					type="button"
					class="note-document-path__segment"
					:title="entry.segment.title"
					:data-testid="segmentTestId(entry.segment)"
					@click.stop="onSegmentClick(entry)"
				>
					<BIcon
						v-if="stateIcon(entry.segment)"
						class="note-document-path__icon"
						:name="stateIcon(entry.segment)"
						:size="12"
					/>
					<span
						v-else-if="showBaseIcon(entry.segment)"
						class="note-document-path__base-icon"
						aria-hidden="true"
					></span>
					<span class="note-document-path__label">{{ entry.segment.title }}</span>
				</button>
			</template>
		</div>
	`
	};

	/**
	 * The box that actually clips the list, and the lookahead measured against it.
	 *
	 * A margin on an observer widens the rectangle of its root and nothing else: the boxes of the
	 * scroll containers in between are left as they are. So an observer left on the window gets no
	 * lookahead at all whenever the list lives in a scrolling panel - the target is reported the
	 * moment it physically enters the panel, however large the margin. Naming the panel as the root
	 * is what makes a margin mean anything.
	 */
	function findScrollRoot(element) {
		let node = element?.parentElement ?? null;
		while (node && node !== document.body && node !== document.documentElement) {
			const overflowY = getComputedStyle(node).overflowY;
			if (overflowY === 'auto' || overflowY === 'scroll') {
				return node;
			}
			node = node.parentElement;
		}

		// Nothing scrolls in between - the window clips the list itself, and a margin on it works.
		return null;
	}

	// One screen ahead of what the reader sees, and no more. Content has to be in place by the time
	// its place arrives, so the lead has to cover the round-trip of one request at the pace a wheel
	// moves the list; a screen covers it several times over at an ordinary pace and still asks for
	// nothing beyond the next screenful. Vertical only: the list does not scroll sideways.
	const ONE_SCREEN_AHEAD = '100% 0px';

	const DocumentListItem = {
		name: 'NoteDocumentListItem',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			Checkbox: ui_system_checkbox_vue.Checkbox,
			Counter: ui_vue3_components_counter.Counter,
			DocumentPath,
			NoteAvatarStack: note_ui_avatarStack.NoteAvatarStack
		},
		props: {
			item: {
				type: Object,
				required: true
			},
			mode: {
				type: String,
				default: 'cards',
				validator: value => value === 'cards' || value === 'detailed'
			},
			selectionEnabled: {
				type: Boolean,
				default: false
			},
			// The list supports multi-select: on desktop a checkbox appears on hover and its
			// click enters selection mode. Ignored on mobile (entered via a toolbar button).
			selectable: {
				type: Boolean,
				default: false
			},
			isMobile: {
				type: Boolean,
				default: false
			},
			selected: {
				type: Boolean,
				default: false
			},
			// The knowledge base this card lies in was picked whole. A base in the bin goes back whole
			// and by itself, so the card is not part of the selection and never travels in the request -
			// it is shown ticked because it IS going back, and the tick is not the reader's to undo
			// here: the base is.
			coveredByBase: {
				type: Boolean,
				default: false
			},
			// Record ids of the whole selection: a nested card is drawn by this component itself, so the
			// deeper levels look their own state up here instead of waiting for it from the list.
			// Typed loosely on purpose: `Set` in this file is the icon set, not the global one.
			selectedIds: {
				type: [Object, Array],
				default: () => []
			},
			// Without a level loader, the card has no chevron or nested list.
			tree: {
				type: Object,
				default: null
			},
			showEmoji: {
				type: Boolean,
				default: false
			},
			// Depth in the tree. A card below the top level carries no menu of its own - its actions are
			// the group ones, from the toolbar - but it is picked like any other: a document taken out of
			// the middle of a branch whose parent stays deleted comes back to the root of its base.
			level: {
				type: Number,
				default: 0
			}
		},
		emits: ['open', 'open-collection', 'open-path-segment', 'select'],
		emits: ['open', 'open-collection', 'select'],
		inject: {
			// The base of the addresses of the circuit the shell runs in; the combat one by
			// default, so nothing changes where no base is provided.
			noteRouterBase: {
				default: '/note/'
			},
			// The circuit the row belongs to. Combat by default, so a mount without the provide
			// is unchanged.
			isPublicMode: {
				default: false
			}
		},
		data() {
			return {
				// Set on pointerdown over the checkbox and consumed in onSelectChange, so blur() runs
				// only for pointer input. Keyboard (Space) toggles fire `change` without a preceding
				// pointerdown and must keep focus for multi-select (WCAG 2.4.3). Not used in render.
				pointerToggle: false
			};
		},
		computed: {
			title() {
				return String(this.item?.title ?? '');
			},
			// Identity for tests: a card is otherwise reachable only by its BEM class or its title, and a
			// list of cards is exactly the place where one of many has to be named.
			cardId() {
				return Number(this.item?.id ?? 0);
			},
			emoji() {
				return this.showEmoji && main_core.Type.isString(this.item?.emoji) ? this.item.emoji : '';
			},
			selectAriaLabel() {
				// The checkbox is visually labelled only by an aria-hidden box, so give screen
				// readers the document title as the accessible name.
				return main_core.Loc.getMessage('NOTE_DOCUMENT_LIST_SELECT_ITEM_ARIA', {
					'#TITLE#': this.title
				}) || '';
			},
			showAuthor() {
				const author = this.item?.author;
				if (!author) {
					return false;
				}
				return author.isSystem === true || Number(author.id) > 0;
			},
			author() {
				return this.showAuthor ? this.item.author : null;
			},
			showCollection() {
				return this.mode === 'detailed' && typeof this.item?.collectionTitle === 'string' && this.item.collectionTitle !== '';
			},
			collectionTitle() {
				return this.showCollection ? String(this.item.collectionTitle) : '';
			},
			hasCollectionLink() {
				return this.showCollection && Number(this.item?.collectionId) > 0;
			},
			// A card carries one date - the date of the operation - and says by the state what kind of
			// operation it was. The flat lists that predate the sections still send their own field.
			trashedAtValue() {
				return this.item?.trashedAt || (this.item?.state === 'trashed' ? this.item?.changedAt : null);
			},
			archivedAtValue() {
				return this.item?.archivedAt || (this.item?.state === 'archived' ? this.item?.changedAt : null);
			},
			// Every card has one meaningful time in the title row. Archive and recycle-bin cards use the
			// time of that operation; a live card uses the last change. This keeps dates in one column
			// without repeating them next to the author in the footer.
			displayedDateValue() {
				if (this.item?.state === 'trashed') {
					return this.trashedAtValue;
				}
				if (this.item?.state === 'archived') {
					return this.archivedAtValue;
				}
				return this.item?.changedAt || null;
			},
			hasDisplayedDate() {
				return Boolean(this.displayedDateValue);
			},
			displayedDateLabel() {
				return this.hasDisplayedDate ? this.formatRelativeDate(this.displayedDateValue) : '';
			},
			displayedDateFullLabel() {
				return this.hasDisplayedDate ? this.formatFullDate(this.displayedDateValue) : '';
			},
			hasAuthor() {
				return this.author !== null;
			},
			hasMeta() {
				return this.showCollection || this.hasAuthor;
			},
			isRoot() {
				return this.level === 0;
			},
			// The path is filled in by the screen inside a node; in the
			// recycle bin and the archive it is empty - there the base is named by the section header.
			// A nested card never carries one: its place in the structure is read from the shift.
			pathSegments() {
				return this.isRoot && Array.isArray(this.item?.path) ? this.item.path : [];
			},
			// {collectionId, documentId} - the identity of a node both in the level loader and in the
			// selection: a document id alone is not enough, the technical section has no base at all.
			node() {
				return {
					collectionId: Number(this.item?.collectionId) || null,
					documentId: Number(this.item?.documentId ?? this.item?.id) || 0
				};
			},
			// Drawn from `hasChildren`, not from a non-zero counter: the counter shows direct children
			// while nested ones may sit deeper.
			expandable() {
				return this.tree !== null && this.item?.hasChildren === true;
			},
			childCount() {
				return Number(this.item?.childCount) || 0;
			},
			childLevel() {
				return this.expandable ? this.tree.level(this.node.collectionId, this.node.documentId) : null;
			},
			expanded() {
				return this.childLevel?.expanded === true;
			},
			children() {
				return this.childLevel?.items || [];
			},
			childrenLoading() {
				return this.childLevel?.loading === true;
			},
			childrenHasMore() {
				return Boolean(this.childLevel?.cursor);
			},
			nestedLabel() {
				return main_core.Loc.getMessage('NOTE_DOCUMENT_LIST_NESTED_LABEL') || '';
			},
			nestedToggleClass() {
				return ['note-document-card__nested', this.expanded ? 'note-document-card__nested--open' : ''];
			},
			chevronIcon() {
				return ui_iconSet_api_vue.Set.CHEVRON_RIGHT;
			},
			counterStyle() {
				return ui_cnt.CounterStyle.TINTED_NO_ACCENT;
			},
			counterSize() {
				return ui_cnt.CounterSize.SMALL;
			},
			// A trashed card the surface can do nothing with takes no checkbox: neither restoring nor
			// deleting for good is offered to this reader.
			operable() {
				return this.item?.state !== 'trashed' || this.item?.canRestore === true || this.item?.canHardDelete === true;
			},
			// What the box shows. A card covered by its base is drawn ticked without being in the
			// selection - that is the whole point of picking a base: one unit, all of its content.
			selectionShown() {
				return this.coveredByBase || this.selected;
			},
			selectedSet() {
				const ids = this.selectedIds;
				return typeof ids?.has === 'function' ? ids : new globalThis.Set(Array.isArray(ids) ? ids : []);
			},
			// Desktop-only: render a checkbox that stays hidden until the card is hovered; clicking
			// it enters selection mode. Once mode is active the checkbox is shown unconditionally.
			showHoverSelect() {
				return this.selectable && this.operable && !this.isMobile && !this.selectionEnabled;
			},
			// Mobile: in management sections the checkbox is shown permanently, so entering
			// selection mode does not require a separate toolbar button. The first tap toggles
			// selection just like the desktop hover checkbox.
			showMobileSelect() {
				return this.selectable && this.operable && this.isMobile;
			},
			showSelectBox() {
				return this.selectionEnabled && (this.operable || this.coveredByBase) || this.showHoverSelect || this.showMobileSelect;
			},
			rootClass() {
				return ['note-document-card', this.mode === 'detailed' ? 'note-document-card--detailed' : '', this.showHoverSelect ? 'note-document-card--hover-select' : '', this.selectionEnabled ? 'note-document-card--selecting' : '', this.selectionEnabled && this.selectionShown ? 'note-document-card--picked' : ''];
			},
			// The card avatar is note.ui.avatar-stack in row mode (one participant), so an author looks
			// the same here as in the activity feed, the history tiles and the viewers list. `color` is
			// the server identity hue (see IdentityColor); the palette stays a defensive fallback for a
			// payload built before that field existed.
			authorParticipants() {
				const author = this.author;
				if (!author) {
					return [];
				}
				return [{
					id: Number(author.id) || 0,
					name: String(author.name || ''),
					avatar: author.photoUrl || null,
					color: author.color || note_ui_avatarStack.avatarFallbackColor(author.id)
				}];
			},
			docHref() {
				const raw = this.item?.documentId ?? this.item?.id;
				const id = Number(raw);
				return Number.isFinite(id) && id > 0 ? `${this.noteRouterBase}document/${id}/` : '';
			},
			collectionHref() {
				if (!this.hasCollectionLink) {
					return '';
				}
				const id = Number(this.item?.collectionId);
				return Number.isFinite(id) && id > 0 ? `${this.noteRouterBase}workspace/${id}/` : '';
			}
		},
		mounted() {
			this.childrenObserver = null;
			this.refreshHints();
			this.setupChildrenObserver();
		},
		updated() {
			this.refreshHints();
			this.setupChildrenObserver();
		},
		beforeUnmount() {
			this.destroyChildrenObserver();
		},
		methods: {
			emitSelectToggle() {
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
					activate: !this.selectionEnabled
				});
			},
			isChildSelected(child) {
				return this.selectedSet.has(Number(child?.id));
			},
			// A pick made deeper in the branch is the page's business all the same: the card only passes
			// it up, so the selection stays in one place however deep the click happened.
			onChildSelect(payload) {
				this.$emit('select', payload);
			},
			onCardClick(event) {
				// In selection mode a click anywhere on the card toggles it (fallback for cards
				// without a title-link overlay); interactive children stop propagation themselves.
				// A card covered by its base is not the reader's to untick here - the base is.
				if (!this.selectionEnabled || this.coveredByBase) {
					return;
				}
				event.preventDefault();
				this.emitSelectToggle();
			},
			onTitleClick(event) {
				// In selection mode the whole card (the stretched title-link overlay) toggles
				// selection instead of opening the document.
				if (this.selectionEnabled) {
					event.preventDefault();
					event.stopPropagation();
					this.emitSelectToggle();
					return;
				}
				// Let the browser handle modifier keys, middle/right click natively
				if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
					return;
				}
				event.preventDefault();
				this.$emit('open', this.item);
			},
			// Only this card's own subtree: nested cards are separate components and initialise their
			// own hints, so walking the whole node would bind them twice.
			refreshHints() {
				const card = this.$refs.card;
				if (card instanceof HTMLElement) {
					ui_hint.Hint.init(card);
				}
			},
			// Nested cards are the same component, so their intents travel up through the parent card.
			onOpen(item) {
				this.$emit('open', item);
			},
			onOpenCollection(payload) {
				this.$emit('open-collection', payload);
			},
			onPathSegment(segment) {
				this.$emit('open-path-segment', segment);
			},
			onToggleChildren(event) {
				// The card itself is a navigation; opening the level is not.
				const button = event?.currentTarget;
				event?.stopPropagation?.();
				this.tree?.toggle(this.node);

				// A mouse click leaves focus on the sole of the card, and focus anywhere inside the card
				// holds the hover checkbox open (:focus-within) long after the pointer has gone. Keyboard
				// focus stays where it is - that is how the level is operated (WCAG 2.4.3); `detail` is
				// zero only for the click a keyboard produced.
				if (event?.detail > 0 && button instanceof HTMLElement) {
					button.blur();
				}
			},
			// The level below the card continues by itself as the reader scrolls into it, the same way the
			// list around the card does. The observer lives on the card that owns the level: a card draws
			// the cards under it, so nobody above knows which of them is the one still reading.
			setupChildrenObserver() {
				this.destroyChildrenObserver();
				const sentinel = this.$refs.childrenSentinel;
				if (!(sentinel instanceof HTMLElement)) {
					return;
				}
				this.childrenObserver = new IntersectionObserver(entries => {
					const entry = entries[0];
					if (entry?.isIntersecting && this.childrenHasMore && !this.childrenLoading) {
						this.tree?.loadMore(this.node.collectionId, this.node.documentId);
					}
				}, {
					// The panel the list scrolls in, and a screen of it - see the same pair in the list
					// itself. The sentinel is rendered only for an open level, so nothing is asked for until
					// the level is actually open. That is right:
					// a level the reader is closing has no next page to want.
					root: findScrollRoot(sentinel),
					rootMargin: ONE_SCREEN_AHEAD
				});
				this.childrenObserver.observe(sentinel);
			},
			destroyChildrenObserver() {
				if (this.childrenObserver) {
					this.childrenObserver.disconnect();
					this.childrenObserver = null;
				}
			},
			onActionsClick(event) {
				event?.stopPropagation?.();
			},
			onSelectClick(event) {
				// Keep the click off the card overlay so the document does not open
				event?.stopPropagation?.();
			},
			onSelectPointerDown() {
				// Mark that the imminent toggle is pointer-driven; keyboard toggles never reach here.
				this.pointerToggle = true;
			},
			onSelectKeyDown() {
				// Keyboard interaction (Space) fires keydown before change — clear any pointer flag left
				// stale by a cancelled pointer gesture (pointerdown without a following change), so the
				// keyboard toggle never wrongly triggers blur.
				this.pointerToggle = false;
			},
			onSelectChange(event) {
				// Stateless component: emit the intended toggle relative to the current prop; the page owns selection
				this.emitSelectToggle();

				// Drop focus only for pointer input: a deselect that exits selection mode collapses the
				// checkbox back to `width: 0` (see document-list.css), and a pointer click leaves no
				// `:focus-visible` to hold it open, so the focus would sit on an invisible element.
				// Keyboard users must keep focus so multi-select stays operable (WCAG 2.4.3).
				const pointerDriven = this.pointerToggle;
				this.pointerToggle = false;
				if (!pointerDriven) {
					return;
				}
				const input = event?.target;
				if (input instanceof HTMLElement) {
					input.blur();
				}
			},
			onCollectionClick(event) {
				// In selection mode the collection chip toggles the card too, never navigates.
				if (this.selectionEnabled) {
					event?.preventDefault?.();
					event?.stopPropagation?.();
					this.emitSelectToggle();
					return;
				}
				if (!this.hasCollectionLink) {
					return;
				}
				event?.stopPropagation?.();
				// Let the browser handle modifier keys, middle/right click natively
				if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
					return;
				}
				event.preventDefault();
				this.$emit('open-collection', {
					collectionId: Number(this.item?.collectionId) || 0,
					collectionTitle: this.collectionTitle
				});
			},
			toTimestampSec(value) {
				if (typeof value !== 'string' || value === '') {
					return null;
				}
				const ms = Date.parse(value);
				if (Number.isNaN(ms)) {
					return null;
				}
				return Math.floor(ms / 1000);
			},
			formatRelativeDate(value) {
				const ts = this.toTimestampSec(value);
				return ts === null ? '' : main_date.DateTimeFormat.format('x', ts);
			},
			formatFullDate(value) {
				const ts = this.toTimestampSec(value);
				if (ts === null) {
					return '';
				}
				const bitrixFormat = main_core.Loc.getMessage('FORMAT_DATETIME') || 'DD.MM.YYYY HH:MI:SS';
				const phpFormat = main_date.DateTimeFormat.convertBitrixFormat(bitrixFormat);
				return main_date.DateTimeFormat.format(phpFormat, ts);
			}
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
	`
	};

	/**
	 * One shape of an answer for the recycle bin, the archive and live document lists.
	 */

	function normalizeCursor(raw) {
		return main_core.Type.isPlainObject(raw) ? raw : null;
	}

	// The section of the templates of the recycle bin. Like the technical section it names no base, so the
	// levels of its content are keyed by this instead of a collection id.
	const TEMPLATES_SECTION = 'templates';
	const SECTION_KINDS = new Set(['collection', 'withoutCollection', TEMPLATES_SECTION]);

	// a section of the list - one knowledge base.
	function normalizeSection(raw) {
		const source = main_core.Type.isPlainObject(raw) ? raw : {};
		const collectionId = Number(source.collectionId) || 0;
		const fallbackKind = collectionId > 0 ? 'collection' : 'withoutCollection';
		return {
			// null is the technical section: the knowledge base of these documents is gone - or the section
			// of the templates, told apart by its kind.
			collectionId: collectionId > 0 ? collectionId : null,
			kind: SECTION_KINDS.has(source.kind) ? source.kind : fallbackKind,
			title: String(source.title || ''),
			state: String(source.state || 'live'),
			count: Number(source.count) || 0,
			countOverflow: source.countOverflow === true,
			emoji: normalizeEmoji(source.emoji)
		};
	}

	// What the levels of a section are keyed by: its base, null for the technical section, the section of the
	// templates by its kind.
	function sectionLevelId(section) {
		return section?.kind === TEMPLATES_SECTION ? TEMPLATES_SECTION : section?.collectionId ?? null;
	}

	// a card of a node.
	function normalizeNode(raw) {
		const source = main_core.Type.isPlainObject(raw) ? raw : {};
		const documentId = Number(source.documentId) || 0;
		const collectionId = Number(source.collectionId) || 0;
		// The row of the bin the card stands for. Restoring and deleting for good address that row and
		// not the document, so on the surface of the recycle bin it is the identity of the card. Null
		// everywhere else.
		const recycleBinEntryId = Number(source.recycleBinEntryId) || 0;
		return {
			// `id` is what the lists key and select by: the row of the bin where there is one, the
			// document everywhere else.
			id: Number(source.id) || recycleBinEntryId || documentId,
			recycleBinEntryId: recycleBinEntryId > 0 ? recycleBinEntryId : null,
			documentId,
			collectionId: collectionId > 0 ? collectionId : null,
			collectionTitle: String(source.collectionTitle || ''),
			title: String(source.title || ''),
			author: normalizeActor(source.author),
			changedAt: source.changedAt ? String(source.changedAt) : null,
			state: String(source.state || 'live'),
			childCount: Number(source.childCount) || 0,
			hasChildren: source.hasChildren === true,
			path: Array.isArray(source.path) ? source.path.map(segment => normalizePathSegment(segment)) : null,
			canRestore: source.canRestore === true,
			canHardDelete: source.canHardDelete === true,
			emoji: normalizeEmoji(source.emoji)
		};
	}

	/**
	 * A segment of the path. The server tells what the segment points at by `kind` and carries one
	 * `id` - the base or the document, depending on the kind. Here that pair becomes the two named
	 * fields the pages navigate by, and `isBase` is the kind itself: a knowledge base is where a path
	 * starts, and it is drawn and opened differently from a document.
	 *
	 * The named fields are read from the answer too when they are there: the block inside a node builds
	 * its path out of the ancestors of the document, which have always spoken this way.
	 */
	function normalizePathSegment(raw) {
		const source = main_core.Type.isPlainObject(raw) ? raw : {};
		const kind = String(source.kind || '');
		const id = Number(source.id) || 0;
		const isBase = kind === 'collection' || source.isBase === true;
		return {
			documentId: isBase ? 0 : Number(source.documentId) || id,
			collectionId: isBase ? Number(source.collectionId) || id : Number(source.collectionId) || 0,
			title: String(source.title || ''),
			// live | trashed | archived - a segment carries the state of what it points at.
			state: String(source.state || 'live'),
			isBase
		};
	}

	// page of a level: {items, nextCursor}.
	function normalizeLevel(raw) {
		const source = main_core.Type.isPlainObject(raw) ? raw : {};
		return {
			items: (Array.isArray(source.items) ? source.items : []).map(item => normalizeNode(item)),
			nextCursor: normalizeCursor(source.nextCursor)
		};
	}

	/**
	 * First pages that arrived together with the section list, keyed by collection id as string
	 * ("none" for the technical section). What the server preloads is its business - the page seeds
	 * whatever came and asks for the rest as sections scroll into view.
	 */
	function normalizePreloadedLevels(raw) {
		if (!main_core.Type.isPlainObject(raw)) {
			return {};
		}
		const out = {};
		for (const key of Object.keys(raw)) {
			out[String(key)] = normalizeLevel(raw[key]);
		}
		return out;
	}
	function normalizeEmoji(raw) {
		return main_core.Type.isStringFilled(raw) ? raw : null;
	}
	function normalizeActor(raw) {
		if (!main_core.Type.isPlainObject(raw)) {
			return null;
		}
		return {
			id: Number(raw.id) || 0,
			name: String(raw.name || ''),
			photoUrl: raw.photoUrl ? String(raw.photoUrl) : null,
			color: raw.color ? String(raw.color) : null,
			isSystem: raw.isSystem === true
		};
	}

	// The counter draws "99+" itself once the value passes its own maxValue (99 by default), so an
	// overflowing section is handed a number just above that instead of a threshold of our own.
	const OVERFLOW_VALUE = 100;

	/**
	 * A section of a list - one knowledge base and the nodes lying in it.
	 *
	 * The strip collapses the list, and every part of it does that except the name: the name of a base that
	 * has a page leads into it, because that page is where everything the base as a whole can be told or
	 * asked - when it was deleted, how to bring it back - now lives. A base with no page of its own keeps
	 * the name as plain text. The header is drawn even when the list holds a single base, so the markup
	 * does not jump once a second one shows up.
	 */
	const ListSection = {
		name: 'NoteListSection',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			Counter: ui_vue3_components_counter.Counter
		},
		props: {
			title: {
				type: String,
				default: ''
			},
			// null is the technical section for documents whose knowledge base is gone.
			collectionId: {
				type: Number,
				default: null
			},
			// collection | withoutCollection | templates: the templates name no base either, and the
			// list is called after them.
			kind: {
				type: String,
				default: 'collection'
			},
			count: {
				type: Number,
				default: 0
			},
			countOverflow: {
				type: Boolean,
				default: false
			},
			open: {
				type: Boolean,
				default: true
			},
			// `base` - the knowledge-base glyph, `none` - no leading icon at all (the block of nested
			// documents inside a document is not a base). Any other value is read as an icon-set name.
			icon: {
				type: String,
				default: 'base'
			},
			// Emoji of the base, drawn in place of the book glyph. Null keeps the glyph.
			emoji: {
				type: String,
				default: null
			},
			// State of the base itself - not of the documents lying in it: a live base someone
			// deleted a few documents from must not look like a deleted base, or the action of bringing
			// a base back turns up where nobody deleted one.
			state: {
				type: String,
				default: 'live'
			},
			// The header offers a checkbox: "everything in this section". What one tick stands for is
			// the host's answer, not this component's - the cards of a live base, or the base itself
			// where the base is what lies in the bin.
			selectable: {
				type: Boolean,
				default: false
			},
			// `none`, `partial` or `all`. Partial is drawn as the dash of a half-picked group, so the
			// reader can tell "some of this" from "all of this" without counting.
			selectionState: {
				type: String,
				default: 'none',
				validator: value => value === 'none' || value === 'partial' || value === 'all'
			}
		},
		emits: ['toggle', 'visibility', 'select', 'open-collection'],
		computed: {
			isTemplatesSection() {
				return this.kind === TEMPLATES_SECTION;
			},
			isOrphanSection() {
				return this.collectionId === null && !this.isTemplatesSection;
			},
			sectionTitle() {
				if (this.isTemplatesSection) {
					return main_core.Loc.getMessage('NOTE_DOCUMENT_LIST_SECTION_TEMPLATES') || '';
				}

				// The server sends no title for the technical section: a base that is gone has no name.
				return this.isOrphanSection ? main_core.Loc.getMessage('NOTE_DOCUMENT_LIST_SECTION_ORPHAN') || '' : this.title;
			},
			// A base keeps the glyph of a knowledge base in any state: the archive and the recycle bin
			// say what happened to it in words, on the line under the header. A base that is gone keeps
			// no glyph at all - the technical section stands for no base.
			showBaseIcon() {
				return this.icon === 'base' && this.collectionId !== null;
			},
			showEmoji() {
				return this.showBaseIcon && Boolean(this.emoji);
			},
			glyphIcon() {
				return this.icon === 'base' || this.icon === 'none' ? '' : this.icon;
			},
			counterValue() {
				return this.countOverflow ? Math.max(this.count, OVERFLOW_VALUE) : this.count;
			},
			counterStyle() {
				return ui_cnt.CounterStyle.TINTED_NO_ACCENT;
			},
			counterSize() {
				return ui_cnt.CounterSize.SMALL;
			},
			chevronIcon() {
				return ui_iconSet_api_vue.Set.CHEVRON_RIGHT;
			},
			toggleTitle() {
				const code = this.open ? 'NOTE_DOCUMENT_LIST_SECTION_COLLAPSE' : 'NOTE_DOCUMENT_LIST_SECTION_EXPAND';
				return main_core.Loc.getMessage(code) || '';
			},
			// The page lists one section per knowledge base, and a bare "Collapse" says nothing about
			// which one is about to collapse. The title stays short for the pointer; the name carries
			// the base.
			toggleLabel() {
				const code = this.open ? 'NOTE_DOCUMENT_LIST_SECTION_COLLAPSE_ARIA' : 'NOTE_DOCUMENT_LIST_SECTION_EXPAND_ARIA';
				return main_core.Loc.getMessage(code, {
					'#TITLE#': this.sectionTitle
				}) || this.toggleTitle;
			},
			// The one thing the header does besides collapsing: it leads to the page of the base. A base in
			// the recycle bin is reached the same way - what may be done with it there is that page's answer.
			// An archived base has no page to lead to: /note/workspace/{id}/ sends the reader back to the
			// root for it, so the header offers no way in rather than a way into nothing.
			collectionUrl() {
				return this.collectionId === null || this.state === 'archived' ? '' : `/note/workspace/${this.collectionId}/`;
			},
			openTitle() {
				return main_core.Loc.getMessage('NOTE_DOCUMENT_LIST_SECTION_OPEN') || '';
			},
			openIcon() {
				return ui_iconSet_api_vue.Outline.ARROW_TO_THE_RIGHT;
			},
			chevronClass() {
				return ['note-nesting-strip__chevron', this.open ? '--open' : ''];
			},
			isSectionSelected() {
				return this.selectionState === 'all';
			},
			isSectionPartial() {
				return this.selectionState === 'partial';
			},
			selectAriaLabel() {
				// Every section has this box, so the name of the section tells them apart.
				return main_core.Loc.getMessage('NOTE_DOCUMENT_LIST_SECTION_SELECT_ARIA', {
					'#TITLE#': this.sectionTitle
				}) || main_core.Loc.getMessage('NOTE_DOCUMENT_LIST_SECTION_SELECT') || '';
			},
			// Identity for tests: a list holds several sections at once, so the knowledge base names them.
			// The technical section stands for no base and gets a name of its own.
			sectionKey() {
				if (this.isTemplatesSection) {
					return TEMPLATES_SECTION;
				}
				return this.isOrphanSection ? 'orphan' : String(this.collectionId);
			}
		},
		mounted() {
			this.setupVisibilityObserver();
		},
		beforeUnmount() {
			this.destroyVisibilityObserver();
		},
		methods: {
			// The address is real so the link can be copied or opened in a new tab, but a plain click
			// stays inside the application: a full page load here would throw away the list the reader
			// came from. Same handling as the card of a document.
			onOpenCollection(event) {
				event?.stopPropagation?.();
				if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
					return;
				}
				event.preventDefault();
				this.$emit('open-collection', {
					collectionId: Number(this.collectionId) || 0
				});
			},
			onToggle() {
				this.$emit('toggle');
			},
			// The tick says what the reader wants the section to become, not what it is: the host owns
			// the selection and decides what one section amounts to there.
			onSelect() {
				this.$emit('select', {
					selected: !this.isSectionSelected
				});
			},
			/**
			 * Says whether the section is being approached. Content of the sections past the first screen
			 * does not travel with the list, so it is asked for per act of reading rather than per
			 * knowledge base the reader happens to have. Approached and not looked at: the section is
			 * called on a screen early, so its cards have time to arrive before its place does. The
			 * observer stays alive on purpose: a section emptied by a re-read has to be filled again
			 * while it is still on screen.
			 */
			setupVisibilityObserver() {
				this.destroyVisibilityObserver();
				const root = this.$refs.root;
				if (!(root instanceof HTMLElement)) {
					return;
				}
				this.visibilityObserver = new IntersectionObserver(entries => {
					const entry = entries[entries.length - 1];
					if (entry) {
						this.$emit('visibility', entry.isIntersecting);
					}
				}, {
					root: findScrollRoot(root),
					rootMargin: ONE_SCREEN_AHEAD
				});
				this.visibilityObserver.observe(root);
			},
			destroyVisibilityObserver() {
				this.visibilityObserver?.disconnect();
				this.visibilityObserver = null;
			}
		},
		// language=Vue
		template: `
		<section class="note-section" ref="root" :data-testid="'note-section-' + sectionKey">
			<div class="note-section__header">
				<div class="note-section__strip note-nesting-strip">
					<label
						v-if="selectable"
						class="ui-checkbox --size-md note-section__select"
						:class="{ '--checked': isSectionSelected }"
						@click.stop
					>
						<input
							type="checkbox"
							class="ui-checkbox__input"
							:checked="isSectionSelected"
							:indeterminate.prop="isSectionPartial"
							:aria-label="selectAriaLabel"
							:data-testid="'note-section-select-' + sectionKey"
							@change="onSelect"
						/>
						<span class="ui-checkbox__box" aria-hidden="true">
							<span v-if="isSectionSelected" class="ui-checkbox__icon">
								<span class="ui-icon-set --check-m"></span>
							</span>
							<span v-else-if="isSectionPartial" class="ui-checkbox__icon">
								<span class="ui-icon-set --minus-m"></span>
							</span>
						</span>
					</label>
					<button
						type="button"
						class="note-section__toggle note-nesting-strip__toggle"
						:aria-expanded="open ? 'true' : 'false'"
						:aria-label="toggleLabel"
						:title="toggleTitle"
						:data-testid="'note-section-toggle-' + sectionKey"
						@click="onToggle"
					>
						<span :class="chevronClass" aria-hidden="true">
							<BIcon :name="chevronIcon" :size="16" />
						</span>
						<span
							v-if="showEmoji"
							class="note-section__emoji"
							aria-hidden="true"
						>{{ emoji }}</span>
						<span
							v-else-if="showBaseIcon"
							class="note-section__icon"
							aria-hidden="true"
						></span>
						<span
							v-else-if="glyphIcon"
							class="note-section__glyph"
							aria-hidden="true"
						>
							<BIcon :name="glyphIcon" :size="16" />
						</span>
					</button>
					<a
						v-if="collectionUrl"
						class="note-section__title note-section__title--link note-nesting-strip__title"
						:href="collectionUrl"
						:data-testid="'note-section-title-' + sectionKey"
						@click="onOpenCollection"
					>{{ sectionTitle }}</a>
					<span
						v-else
						class="note-section__title note-nesting-strip__title"
						:data-testid="'note-section-title-' + sectionKey"
					>{{ sectionTitle }}</span>
					<span class="note-nesting-strip__counter">
						<Counter
							:value="counterValue"
							:style="counterStyle"
							:size="counterSize"
						/>
					</span>
					<span class="note-nesting-strip__filler" aria-hidden="true"></span>
					<a
						v-if="collectionUrl"
						class="note-section__open"
						:href="collectionUrl"
						:title="openTitle"
						:aria-label="openTitle"
						:data-testid="'note-section-open-' + sectionKey"
						@click="onOpenCollection"
					>
						<BIcon :name="openIcon" :size="16" />
					</a>
				</div>
			</div>
			<div v-show="open" class="note-section__body">
				<slot />
			</div>
		</section>
	`
	};

	const DocumentList = {
		name: 'NoteDocumentList',
		components: {
			DocumentListItem,
			ListSection,
			Loader: note_ui_loader.Loader
		},
		props: {
			items: {
				type: Array,
				default: () => []
			},
			// Grouped mode: an array of sections. The nodes of a section are not passed with
			// it - they live in the level loader, because the top level of a section is a level like
			// any other. A page that has no sections keeps handing over a flat `items` array.
			sections: {
				type: Array,
				default: null
			},
			// Level loader. Required in grouped mode: the top level of a section is a level
			// like any other.
			tree: {
				type: Object,
				default: null
			},
			// Whether a card may open its own level.
			expandNodes: {
				type: Boolean,
				default: true
			},
			hasMore: {
				type: Boolean,
				default: false
			},
			// Whether the list of bases continues past what arrived. The bases are paged exactly like the
			// content of a section: a page of them arrives, the next one is asked for. Telling the reader
			// "there are more, deal with these first" instead of loading them was a list that ended where
			// the server stopped counting.
			hasMoreSections: {
				type: Boolean,
				default: false
			},
			sectionsLoading: {
				type: Boolean,
				default: false
			},
			loading: {
				type: Boolean,
				default: false
			},
			mode: {
				type: String,
				default: 'cards',
				validator: value => value === 'cards' || value === 'detailed'
			},
			// Draws the emoji of bases and documents; without it the markup stays as it was.
			showEmoji: {
				type: Boolean,
				default: false
			},
			selectionEnabled: {
				type: Boolean,
				default: false
			},
			// List supports multi-select: enables the desktop hover checkbox on each card.
			selectable: {
				type: Boolean,
				default: false
			},
			isMobile: {
				type: Boolean,
				default: false
			},
			// Lookup of the picked cards by record id - anything that answers `has(id)`. The page hands
			// over the map of its own selection, whose identity holds while cards are picked one by one;
			// a set built per read would give the cards a new prop on every tick and redraw all of them.
			// Typed loosely on purpose: `Set` in this file is the global one, but a `Map` is what arrives.
			selectedIds: {
				type: [Object, Array],
				default: () => []
			},
			// The last "load more" came back with a failure. Automatic paging stops until the user asks
			// again: the sentinel of a list that did not grow stays in view, and every re-render builds a
			// new IntersectionObserver whose starting callback reports it as intersecting - left alone
			// that walks the host into the same failing request over and over. Announcing the failure is
			// the host's job (its live region outlives the list), so the block below keeps aria-live off.
			loadMoreFailed: {
				type: Boolean,
				default: false
			},
			// The same stop for the page of sections: its sentinel sits at the end of a list that did not
			// grow either, and the host would be walked into the same failing request by every re-render.
			sectionsLoadFailed: {
				type: Boolean,
				default: false
			},
			// The header of a section offers "everything in this section". What one tick amounts to is
			// the host's answer - see `sectionState` below - so the list only draws it and passes it on.
			sectionSelectable: {
				type: Boolean,
				default: false
			},
			// Reads one section and answers `none`, `partial` or `all`. A method of the host, so its
			// identity holds across renders; a function built per render would redraw every section.
			sectionState: {
				type: Function,
				default: null
			},
			// Bases picked whole: anything answering `has(collectionId)`. Their cards are drawn ticked
			// without being in the selection - a base in the bin goes back whole, by one unit.
			coveredCollectionIds: {
				type: [Object, Array],
				default: null
			}
		},
		emits: ['open', 'open-collection', 'open-path-segment', 'load-more', 'load-more-sections', 'retry-load-more', 'retry-load-more-sections', 'select', 'section-select'],
		data() {
			return {
				// Sections currently on screen, keyed the way the level loader keys them. Content is asked
				// for by this and not by "the section exists", so a portal with sixty bases costs no more
				// requests than the reader actually scrolls through.
				visibleSectionKeys: {}
			};
		},
		computed: {
			grouped() {
				return Array.isArray(this.sections);
			},
			// The sections keep their loader either way; the cards get one only where the tree opens.
			itemTree() {
				return this.expandNodes ? this.tree : null;
			},
			// Whatever answers `has` is passed through untouched - wrapping it would build a new object
			// per render and undo the point of a stable lookup. Only a plain array is turned into one.
			selectedSet() {
				return typeof this.selectedIds?.has === 'function' ? this.selectedIds : new Set(Array.isArray(this.selectedIds) ? this.selectedIds : []);
			},
			coveredSet() {
				const ids = this.coveredCollectionIds;
				if (typeof ids?.has === 'function') {
					return ids;
				}
				return new Set(Array.isArray(ids) ? ids : []);
			},
			isEmpty() {
				if (this.loading) {
					return false;
				}
				return this.grouped ? this.sections.length === 0 : this.items.length === 0;
			},
			emptyMessage() {
				return main_core.Loc.getMessage('NOTE_DOCUMENT_LIST_EMPTY') || '';
			},
			loadMoreErrorMessage() {
				return main_core.Loc.getMessage('NOTE_DOCUMENT_LIST_LOAD_MORE_ERROR') || '';
			},
			loadMoreRetryLabel() {
				return main_core.Loc.getMessage('NOTE_DOCUMENT_LIST_LOAD_MORE_RETRY') || '';
			},
			rootClass() {
				return ['note-document-cards', this.grouped ? 'note-document-cards--sections' : '',
				// Reserve room at the bottom while the floating bulk-actions pill is up (shown once
				// something is selected), so the last card can scroll clear of it and stay reachable.
				this.selectedSet.size > 0 ? 'note-document-cards--bulk-active' : ''];
			}
		},
		watch: {
			// A watcher and not a line inside the fill effect below: the effect reads these marks, and an
			// effect that writes what it reads runs itself in circles.
			sections() {
				this.pruneVisibleSections();
			}
		},
		mounted() {
			this.observer = null;
			this.setupObserver();
			// An effect and not a watcher: it re-runs both when a section comes into view and when a
			// re-read empties a level that is already on screen.
			this.stopSectionFill = ui_vue3.watchEffect(() => this.fillVisibleSections());
		},
		updated() {
			this.setupObserver();
		},
		beforeUnmount() {
			this.destroyObserver();
			this.stopSectionFill?.();
			this.stopSectionFill = null;
		},
		methods: {
			onOpen(item) {
				this.$emit('open', item);
			},
			onOpenCollection(payload) {
				this.$emit('open-collection', payload);
			},
			onPathSegment(segment) {
				this.$emit('open-path-segment', segment);
			},
			onSelect(payload) {
				this.$emit('select', payload);
			},
			// A deliberate request for the page that failed. It travels as its own event so the host can
			// keep refusing the automatic one while still serving this one.
			// The button sits in the branch that the paging loader takes over as soon as the host starts
			// the request, so the focus has to leave it first or it ends up in <body> (WCAG 2.4.3). It
			// goes to the last card. The list root and the grid survive the swap just as well, but the
			// root sends the next Tab back to the top of the list and drags the viewport there, while
			// the card keeps the user where they were: tabbing on walks its own controls and then goes
			// straight into whatever arrived, because new cards are appended right after it. The card
			// also outlives the last page, which takes the sentinel away with hasMore.
			// preventScroll, because a card is 100-200px tall and the button the user just pressed sits
			// right below it: on a short window the default focus would scroll the card into view and
			// take the answer the user is waiting for out of it. The card is where it is by being next
			// to that button, and a Tab from it scrolls on its own if it did end up out of sight.
			onRetryLoadMore() {
				// The last card, not the last element of the grid: a card is wrapped in a node together
				// with the level it opens, so the grid's own last child is that wrapper.
				const lastCard = this.$refs.grid?.lastElementChild?.querySelector('.note-document-card');
				if (lastCard instanceof HTMLElement) {
					lastCard.focus({
						preventScroll: true
					});
				}
				this.$emit('retry-load-more');
			},
			isSelected(item) {
				return this.selectedSet.has(Number(item?.id));
			},
			sectionKey(section) {
				return String(sectionLevelId(section) ?? 'none');
			},
			sectionNode(section) {
				return {
					collectionId: sectionLevelId(section),
					documentId: null
				};
			},
			sectionLevel(section) {
				return this.tree ? this.tree.level(sectionLevelId(section), null) : {
					expanded: true,
					loading: false,
					cursor: null,
					items: []
				};
			},
			sectionItems(section) {
				return this.sectionLevel(section).items;
			},
			onSectionVisibility(section, visible) {
				const key = this.sectionKey(section);
				if (visible) {
					this.visibleSectionKeys[key] = true;
					return;
				}
				delete this.visibleSectionKeys[key];
			},
			// A section that leaves the list takes its mark with it. Its observer is disconnected before
			// the node goes, so no "gone from the screen" ever arrives for it, and the mark it left behind
			// would answer for the next base of the same id that turns up here - a base put back on screen
			// by another query, off screen this time, and asked for a level nobody was looking at.
			pruneVisibleSections() {
				const alive = new Set((this.sections || []).map(section => this.sectionKey(section)));
				for (const key of Object.keys(this.visibleSectionKeys)) {
					if (!alive.has(key)) {
						delete this.visibleSectionKeys[key];
					}
				}
			},
			// Content for the sections on screen. What the server shipped with the list is already seeded,
			// so the first screen costs no request; the rest are asked for as they are scrolled to.
			fillVisibleSections() {
				if (!this.grouped || this.tree === null) {
					return;
				}
				for (const section of this.sections) {
					if (this.visibleSectionKeys[this.sectionKey(section)] !== true) {
						continue;
					}
					const collectionId = sectionLevelId(section);
					const level = this.tree.level(collectionId, null);
					// `ensure` says the last word - a section the reader collapsed asks for nothing.
					if (!level.loaded && !level.loading) {
						this.tree.ensure(collectionId, null);
					}
				}
			},
			onSectionToggle(section) {
				this.tree?.toggle(this.sectionNode(section));
			},
			sectionSelectionState(section) {
				return this.sectionState === null ? 'none' : String(this.sectionState(section) || 'none');
			},
			isCoveredSection(section) {
				const collectionId = section?.collectionId ?? null;
				return collectionId !== null && this.coveredSet.has(Number(collectionId));
			},
			onSectionSelect(section, payload) {
				this.$emit('section-select', {
					collectionId: sectionLevelId(section),
					state: section?.state ?? 'live',
					selected: payload?.selected === true
				});
			},
			onSectionLoadMore(section) {
				this.tree?.loadMore(sectionLevelId(section), null);
			},
			// Every page of the list is asked for by scrolling to it: the flat run of cards, the content of
			// a section and the list of sections itself. One observer serves them all - a sentinel says
			// which page it stands for, and the answer comes back into the same place the reader is
			// already looking at.
			setupObserver() {
				this.destroyObserver();
				const root = this.$refs.root;
				if (!(root instanceof HTMLElement)) {
					return;
				}
				const sentinels = root.querySelectorAll('[data-sentinel]');
				if (sentinels.length === 0) {
					return;
				}
				this.observer = new IntersectionObserver(entries => {
					for (const entry of entries) {
						if (entry.isIntersecting) {
							this.reachSentinel(entry.target);
						}
					}
				}, {
					// The panel the list scrolls in, and a screen of it: a margin is widened against the
					// observer's own root and never against the boxes that clip on the way, so on the
					// window this asked for the next page at the moment the reader reached the end of
					// the loaded one.
					root: findScrollRoot(root),
					rootMargin: ONE_SCREEN_AHEAD
				});
				for (const sentinel of sentinels) {
					this.observer.observe(sentinel);
				}
			},
			// The guards are re-read here and not remembered from the render: the page that arrived while
			// the sentinel stayed on screen must not be asked for twice.
			reachSentinel(sentinel) {
				const kind = sentinel.dataset?.sentinel;
				if (kind === 'items') {
					// A page that came back with a failure is not asked for again on its own: the sentinel
					// of a list that did not grow stays in view, and the retry button is the way back.
					if (this.hasMore && !this.loading && !this.loadMoreFailed) {
						this.$emit('load-more');
					}
					return;
				}
				if (kind === 'sections') {
					if (this.hasMoreSections && !this.sectionsLoading && !this.sectionsLoadFailed) {
						this.$emit('load-more-sections');
					}
					return;
				}
				const section = (this.sections || []).find(item => this.sectionKey(item) === sentinel.dataset?.sentinelKey);
				if (section === undefined) {
					return;
				}
				const level = this.sectionLevel(section);
				if (level.cursor && !level.loading) {
					this.onSectionLoadMore(section);
				}
			},
			destroyObserver() {
				if (this.observer) {
					this.observer.disconnect();
					this.observer = null;
				}
			},
			// Move focus to the list root. Called by the host page when the floating bulk-actions bar
			// collapses (exit / select-all off / after an action): the bar is teleported to <body>, so
			// once it hides the focus that sat on its buttons would be lost, breaking keyboard/AT flow
			// (WCAG 2.4.3). Landing on the (programmatically focusable, tabindex=-1) list root keeps the
			// next Tab anchored to the content instead of jumping to the end of the document.
			focusRoot() {
				const root = this.$refs.root;
				if (root instanceof HTMLElement) {
					root.focus();
				}
			}
		},
		// language=Vue
		template: `
		<div :class="rootClass" ref="root" tabindex="-1">
			<div v-if="loading && !grouped && items.length === 0" class="note-document-cards__loader">
				<Loader />
			</div>
			<div v-else-if="isEmpty" class="note-document-cards__empty">{{ emptyMessage }}</div>
			<template v-else-if="grouped">
				<ListSection
					v-for="section in sections"
					:key="sectionKey(section)"
					:title="section.title"
					:collection-id="section.collectionId"
					:kind="section.kind"
					:count="section.count"
					:count-overflow="section.countOverflow"
					:state="section.state"
					:emoji="showEmoji ? section.emoji : null"
					:selectable="sectionSelectable"
					:selection-state="sectionSelectionState(section)"
					:open="sectionLevel(section).expanded"
					@toggle="onSectionToggle(section)"
					@open-collection="onOpenCollection"
					@select="(payload) => onSectionSelect(section, payload)"
					@visibility="(visible) => onSectionVisibility(section, visible)"
				>
					<div class="note-document-cards__grid">
					<div class="note-document-cards__pan">
						<!-- A card is handed no slot on purpose. Slot content written inside a v-for is
								 dynamic by definition - the compiler cannot know it does not use the loop
								 variable - so the card is marked as one that has to be re-rendered whenever
								 this list re-renders, whatever its props say. That turned every collapse of a
								 section and every tick of a checkbox into a redraw of every card on the page.
								 A host that needs per-card actions has to get them into the card itself, not
								 through a slot forwarded from here. -->
						<DocumentListItem
							v-for="item in sectionItems(section)"
							:key="item.id"
							:item="item"
							:mode="mode"
							:tree="itemTree"
							:selection-enabled="selectionEnabled"
							:selectable="selectable"
							:is-mobile="isMobile"
							:selected="isSelected(item)"
							:covered-by-base="isCoveredSection(section)"
							:show-emoji="showEmoji"
							:selected-ids="selectedSet"
							@open="onOpen"
							@open-collection="onOpenCollection"
							@open-path-segment="onPathSegment"
							@select="onSelect"
						/>
						<div v-if="sectionLevel(section).loading" class="note-document-cards__loader">
							<Loader />
						</div>
						<div
							v-else-if="sectionLevel(section).cursor"
							class="note-document-cards__sentinel"
							data-sentinel="level"
							:data-sentinel-key="sectionKey(section)"
						></div>
					</div>
					</div>
				</ListSection>
				<div
					v-if="hasMoreSections"
					class="note-document-cards__sentinel"
					data-sentinel="sections"
					data-testid="note-sections-sentinel"
				>
					<div v-if="sectionsLoading" class="note-document-cards__loader">
						<Loader />
					</div>
					<div
						v-else-if="sectionsLoadFailed"
						class="note-document-cards__load-more-error"
						role="status"
						aria-live="off"
						data-testid="note-document-list-sections-load-more-error"
					>
						<span class="note-document-cards__load-more-error-text">{{ loadMoreErrorMessage }}</span>
						<button
							type="button"
							class="ui-btn --air ui-btn-md --style-tinted ui-btn-no-caps"
							data-testid="note-document-list-sections-load-more-retry"
							@click="$emit('retry-load-more-sections')"
						>
							{{ loadMoreRetryLabel }}
						</button>
					</div>
				</div>
			</template>
			<template v-else>
				<div class="note-document-cards__grid">
				<div class="note-document-cards__pan" ref="grid">
					<DocumentListItem
						v-for="item in items"
						:key="item.id"
						:item="item"
						:mode="mode"
						:tree="itemTree"
						:selection-enabled="selectionEnabled"
						:selectable="selectable"
						:is-mobile="isMobile"
						:selected="isSelected(item)"
						:show-emoji="showEmoji"
						:selected-ids="selectedSet"
						@open="onOpen"
						@open-collection="onOpenCollection"
						@open-path-segment="onPathSegment"
						@select="onSelect"
					/>
				</div>
				</div>
				<div v-if="hasMore" class="note-document-cards__sentinel" data-sentinel="items">
					<div v-if="loading" class="note-document-cards__loader">
						<Loader />
					</div>
					<div
						v-else-if="loadMoreFailed"
						class="note-document-cards__load-more-error"
						role="status"
						aria-live="off"
						data-testid="note-document-list-load-more-error"
					>
						<span class="note-document-cards__load-more-error-text">{{ loadMoreErrorMessage }}</span>
						<button
							type="button"
							class="ui-btn --air ui-btn-md --style-tinted ui-btn-no-caps"
							data-testid="note-document-list-load-more-retry"
							@click="onRetryLoadMore"
						>
							{{ loadMoreRetryLabel }}
						</button>
					</div>
				</div>
			</template>
		</div>
	`
	};

	// Presentational only: owns the collapsed flag and nothing else. The label, the count, the content
	// and the decision to render the section at all belong to the host.
	//
	// Opening and closing go through the same motion the levels inside the list use
	// (see expand-transition.js), and for that reason: a section and the levels under it are the same
	// seam to the reader, and the section used to open in one frame while its levels eased open.
	//
	// The header is the plaque of the design system - the same control the header of a section of a
	// list is (see nesting-strip.css): a solid tint, the chevron on the left, the count as a badge and
	// the whole width of the column as one click zone.
	const DocumentSection = {
		name: 'NoteDocumentSection',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			Counter: ui_vue3_components_counter.Counter
		},
		props: {
			label: {
				type: String,
				default: ''
			},
			testId: {
				type: String,
				default: ''
			},
			// Heading level of the label. The outline belongs to the page and the two hosts sit at
			// different depths, so the level is theirs to name; 0 leaves the label a plain span.
			headingLevel: {
				type: Number,
				default: 0
			},
			// Which state the section opens in. Expanded by default: a section on a page that is about
			// the list has nothing to hide. A host that puts a list under something else to read - the
			// nested documents under the text of a document - starts it closed and says how many lie
			// inside with `count`, so the reading is not pushed off the screen by a long branch.
			initialCollapsed: {
				type: Boolean,
				default: false
			},
			// How many entries the section holds in full, not on the loaded page. Drawn beside the label
			// so a closed section still answers "how many"; 0 draws no counter at all.
			count: {
				type: Number,
				default: 0
			},
			// Kept for host compatibility. A section may receive its content after the first click.
			loading: {
				type: Boolean,
				default: false
			}
		},
		emits: ['toggle'],
		data() {
			return {
				collapsed: this.initialCollapsed
			};
		},
		computed: {
			// One shape for both states: the chevron turns instead of being swapped for another glyph,
			// the way the header of a section of a list does it.
			chevronIcon() {
				return ui_iconSet_api_vue.Set.CHEVRON_RIGHT;
			},
			chevronClass() {
				return ['note-nesting-strip__chevron', this.collapsed ? '' : '--open'];
			},
			showCount() {
				return this.count > 0;
			},
			// A badge of the design system and not a pale digit: how many documents lie inside has to
			// read while the section is closed. The tinted family is the one of the plaque around it.
			counterStyle() {
				return ui_cnt.CounterStyle.TINTED_NO_ACCENT;
			},
			counterSize() {
				return ui_cnt.CounterSize.SMALL;
			},
			// Derived from the host's id so an e2e locator for the section reads as its own family:
			// note-workspace-about-documents / note-workspace-about-documents-toggle.
			toggleTestId() {
				return this.testId ? `${this.testId}-toggle` : null;
			},
			labelTag() {
				const level = Math.trunc(this.headingLevel);
				return level >= 1 && level <= 6 ? `h${level}` : 'span';
			},
			// Names the action and stays the same in both states: the state is what aria-expanded
			// carries, and a name that flips with it would be announced twice.
			toggleLabel() {
				return main_core.Loc.getMessage('NOTE_DOCUMENT_LIST_SECTION_TOGGLE_ARIA') || '';
			},
			// The tooltip does name the state - it is read by a pointer that is about to click, not by
			// a screen reader that has aria-expanded anyway.
			toggleTitle() {
				const code = this.collapsed ? 'NOTE_DOCUMENT_LIST_SECTION_EXPAND' : 'NOTE_DOCUMENT_LIST_SECTION_COLLAPSE';
				return main_core.Loc.getMessage(code) || '';
			}
		},
		methods: {
			toggle() {
				this.collapsed = !this.collapsed;
				this.$emit('toggle', this.collapsed);
			}
		},
		// language=Vue
		template: `
		<div class="note-document-section" :data-testid="testId || null">
			<div class="note-document-section__header note-nesting-strip" @click="toggle">
				<button
					class="note-document-section__toggle note-nesting-strip__toggle"
					type="button"
					:data-testid="toggleTestId"
					:aria-label="toggleLabel"
					:title="toggleTitle"
					:aria-expanded="!collapsed"
					@click.stop="toggle"
				>
					<span :class="chevronClass" aria-hidden="true">
						<BIcon :name="chevronIcon" :size="16" />
					</span>
				</button>
				<component
					:is="labelTag"
					class="note-document-section__label note-nesting-strip__title"
				>{{ label }}</component>
				<span
					v-if="showCount"
					class="note-document-section__count note-nesting-strip__counter"
				>
					<Counter
						:value="count"
						:style="counterStyle"
						:size="counterSize"
					/>
				</span>
				<span class="note-nesting-strip__filler" aria-hidden="true"></span>
			</div>
			<div v-if="!collapsed" class="note-document-section__body">
				<slot/>
			</div>
		</div>
	`
	};

	const PLACEHOLDER = /(#COUNT#|#BASES#)/;

	/**
	 * The phrase of the bulk actions counter, cut into pieces: the numbers stand out the way the counter
	 * of the design-system panel prints them. That counter knows only a bare number, and a number is the
	 * wrong answer twice over. Under the "select all" latch the action takes the whole section, the pages
	 * not loaded yet included, so the number of loaded cards is not the volume of the action and moves
	 * while the same selection pages in - the counter says "all selected" instead. A base is one unit of
	 * the operation however many cards lie under it, so the phrase says what part of the units is bases,
	 * or the reader counts the ticks in the list and the counter argues with them.
	 */
	function resolveBulkCounter({
		count,
		bases = 0,
		allSelected = false
	}) {
		if (allSelected) {
			return split(main_core.Loc.getMessage('NOTE_DOCUMENT_LIST_BULK_SELECTED_ALL') || '', {});
		}
		const units = Number(count) || 0;
		const picked = Number(bases) || 0;
		if (picked > 0) {
			return picked === units ? split(main_core.Loc.getMessage('NOTE_DOCUMENT_LIST_BULK_SELECTED_BASES') || '', {
				'#COUNT#': picked
			}) : split(main_core.Loc.getMessage('NOTE_DOCUMENT_LIST_BULK_SELECTED_MIXED') || '', {
				'#COUNT#': units,
				'#BASES#': picked
			});
		}
		return split(main_core.Loc.getMessage('NOTE_DOCUMENT_LIST_BULK_SELECTED') || '', {
			'#COUNT#': units
		});
	}
	function split(template, values) {
		return template.split(PLACEHOLDER).filter(piece => piece !== '').map(piece => Object.prototype.hasOwnProperty.call(values, piece) ? {
			text: String(values[piece]),
			value: true
		} : {
			text: piece,
			value: false
		});
	}

	// Section-dependent action sets: only actions valid for the section are offered.
	const SECTION_ACTIONS = {
		active: [{
			type: 'move',
			icon: ui_iconSet_api_core.Outline.MOVE_TO,
			labelId: 'NOTE_DOCUMENT_LIST_BULK_MOVE',
			danger: false
		}, {
			type: 'archive',
			icon: ui_iconSet_api_core.Outline.BOX_WITH_LID,
			labelId: 'NOTE_DOCUMENT_LIST_BULK_ARCHIVE',
			danger: false
		}, {
			type: 'delete',
			icon: ui_iconSet_api_core.Outline.TRASHCAN,
			labelId: 'NOTE_DOCUMENT_LIST_BULK_DELETE',
			danger: true
		}],
		archive: [{
			type: 'restore',
			icon: ui_iconSet_api_core.Outline.UNDO,
			labelId: 'NOTE_DOCUMENT_LIST_BULK_RESTORE',
			danger: false
		}, {
			type: 'delete',
			icon: ui_iconSet_api_core.Outline.TRASHCAN,
			labelId: 'NOTE_DOCUMENT_LIST_BULK_DELETE',
			danger: true
		}],
		recycle: [{
			type: 'restore',
			icon: ui_iconSet_api_core.Outline.UNDO,
			labelId: 'NOTE_DOCUMENT_LIST_BULK_RESTORE',
			danger: false
		}, {
			type: 'hardDelete',
			icon: ui_iconSet_api_core.Outline.TRASHCAN,
			labelId: 'NOTE_DOCUMENT_LIST_BULK_HARD_DELETE',
			danger: true
		}]
	};
	const SELECT_ALL_ID = 'selectAll';

	// Destructive actions start red, the way the knowledge base menus do (see air-bulk-actions-panel.css).
	const DANGER_CLASS = 'note-bulk-action--danger';

	// The page header the panel pins over once the list is scrolled, the way Disk covers its toolbar.
	// Pinned, the panel spans the slot of the header above the content; on mobile the slot may be hidden
	// and the whole header is spanned.
	const HEADER_SELECTOR = '.note-page-header';
	const HEADER_SLOT_SELECTOR = '#note-page-header-slot';

	// The look of the panel: an outlined card like the article cards at rest, a twin of the header once
	// pinned over it (see air-bulk-actions-panel.css).
	const PANEL_CLASS = 'note-bulk-panel';
	const PINNED_CLASS = '--pinned';

	// The layout of the mobile app: there the burger stands in the header beside the slot, and the pinned
	// panel spans the whole header so as not to leave it peeking out.
	const MOBILE_LAYOUT_CLASS = 'note-mobile';

	/**
	 * The design-system bulk actions panel (ui.action-panel) for the knowledge base lists.
	 * Presentational only: emits intents, never touches the backend or owns selection state.
	 *
	 * The panel lives in the document body and follows the anchor this component renders. The anchor is
	 * placed right before the row the panel stands in for (the tab row above the list): it takes no room
	 * of its own and centres the panel on that row, so at rest the panel replaces the row without moving
	 * the list. The anchor is sticky inside the scrolling content with a negative offset equal to the
	 * header above it: once the list is scrolled the anchor stops level with the page header and the
	 * panel pins over it. At rest the panel keeps a height of its own (44px, see air-bulk-actions-panel.css);
	 * pinned, it takes the height of the header so that nothing of the header shows under it. The panel
	 * tracks the scrolling ancestors of the anchor itself.
	 */
	const AirBulkActionsPanel = {
		name: 'NoteAirBulkActionsPanel',
		props: {
			section: {
				type: String,
				required: true,
				validator: value => ['active', 'archive', 'recycle'].includes(value)
			},
			selectedCount: {
				type: Number,
				required: true
			},
			// Every unit of the section is picked: "select all" has nothing left to do and is disabled.
			allSelected: {
				type: Boolean,
				default: false
			},
			isMobile: {
				type: Boolean,
				default: false
			},
			// Whole knowledge bases among the picked units: the counter names them.
			collectionCount: {
				type: Number,
				default: 0
			}
		},
		emits: ['action', 'select-all', 'clear'],
		watch: {
			section() {
				this.buildPanel();
			},
			isMobile() {
				// The actions change their look with the layout, the header its height.
				this.buildPanel();
				this.alignAnchor();
			},
			selectedCount() {
				this.sync();
			},
			allSelected() {
				this.sync();
			},
			collectionCount() {
				this.sync();
			}
		},
		created() {
			// Not reactive on purpose: Vue must not proxy the panel instance.
			this.panel = null;
			this.counterNode = null;
			this.counterText = '';
			this.counterFrame = 0;
			// The anchor styles last written: compared with these, not with the computed style, so a pass of
			// geometry neither reads styles back nor forces a layout.
			this.anchorStyles = {};
			this.panelHeight = '';
			this.restHeight = 0;
			this.themeUnsubscribe = null;
		},
		mounted() {
			this.alignAnchor();
			this.buildPanel();
			this.themeUnsubscribe = note_ui_themeContext.NoteThemeContext.subscribe(({
				data
			}) => {
				this.applyTheme(data?.theme);
			});
		},
		beforeUnmount() {
			this.themeUnsubscribe?.();
			this.themeUnsubscribe = null;
			this.cancelCounterFrame();
			this.panel?.destroy();
			this.panel = null;
		},
		methods: {
			buildPanel() {
				this.cancelCounterFrame();
				this.panel?.destroy();
				this.panelHeight = '';
				this.restHeight = 0;
				this.panel = new ui_actionPanel.AirActionPanel({
					renderTo: () => this.$refs.anchor ?? null,
					ariaLabel: main_core.Loc.getMessage('NOTE_DOCUMENT_LIST_BULK_TOOLBAR_ARIA') || '',
					className: PANEL_CLASS,
					// The stock counter prints a bare number; the panel carries a counter of its own instead
					// (see bulk-counter.js).
					showTotalSelected: false,
					// On the phone the actions are icons, named by their text, so that the counter, every action
					// and the cross fit one line without "More".
					onResetAll: () => this.$emit('clear'),
					onGeometryChange: () => this.onGeometryChange(),
					items: [{
						id: SELECT_ALL_ID,
						text: main_core.Loc.getMessage('NOTE_DOCUMENT_LIST_BULK_SELECT_ALL') || '',
						icon: ui_iconSet_api_core.Outline.DOUBLE_CHECK,
						iconOnly: this.isMobile,
						dataset: {
							testid: 'note-bulk-select-all'
						},
						onclick: () => this.$emit('select-all')
					}, ...(SECTION_ACTIONS[this.section] || []).map(action => ({
						id: action.type,
						text: main_core.Loc.getMessage(action.labelId) || '',
						icon: action.icon,
						iconOnly: this.isMobile,
						className: action.danger ? DANGER_CLASS : '',
						dataset: {
							testid: `note-bulk-${action.type}`
						},
						onclick: () => this.$emit('action', {
							type: action.type
						})
					}))]
				});
				this.counterNode = this.renderCounter();
				this.counterText = '';
				main_core.Dom.prepend(this.counterNode, this.panel.getContainer());
				this.applyTheme(note_ui_themeContext.NoteThemeContext.get());
				this.sync();
			},
			// Dressed as the counter of the design-system panel, so the panel looks the same; a live region
			// of its own, since the announcement of the stock counter goes with it.
			renderCounter() {
				return main_core.Tag.render`
				<div
					class="ui-air-action-panel__total"
					data-testid="note-bulk-counter"
					role="status"
					aria-live="polite"
					aria-atomic="true"
				></div>
			`;
			},
			updateCounter() {
				const parts = resolveBulkCounter({
					count: this.selectedCount,
					// The phone row has no room for the bases among the selection.
					bases: this.isMobile ? 0 : this.collectionCount,
					allSelected: this.allSelected
				});
				const text = parts.map(part => part.text).join('');
				// Rewritten on a real change only: every rewrite of a live region is read out again.
				if (!this.counterNode || text === this.counterText) {
					return;
				}
				this.counterText = text;
				main_core.Dom.clean(this.counterNode);
				main_core.Dom.append(this.renderPhrase(parts), this.counterNode);

				// The counter shares the row with the actions, and the panel recalculates its overflow only when
				// its own width changes: a longer phrase would clip an action without moving it into "More".
				this.panel?.refreshOverflow();
			},
			// One phrase in one line: the stock block lays its children out with a gap, which would split the
			// phrase at every number ("Selected: 5 , including...").
			renderPhrase(parts) {
				const phrase = main_core.Tag.render`<span></span>`;
				parts.forEach(part => {
					const node = main_core.Tag.render`<span></span>`;
					const role = part.value ? 'value' : 'label';
					main_core.Dom.addClass(node, `ui-air-action-panel__total-${role}`);
					node.textContent = part.text;
					main_core.Dom.append(node, phrase);
				});
				return phrase;
			},
			// A live region is announced only on a change of its text while it is in the accessibility tree,
			// so the counter is emptied while the panel is hidden and written once the panel is on screen:
			// written before, the first count of every entry to the selection mode would go unannounced.
			clearCounter() {
				this.cancelCounterFrame();
				this.counterText = '';
				if (this.counterNode) {
					main_core.Dom.clean(this.counterNode);
				}
			},
			cancelCounterFrame() {
				if (this.counterFrame) {
					cancelAnimationFrame(this.counterFrame);
					this.counterFrame = 0;
				}
			},
			sync() {
				if (!this.panel) {
					return;
				}
				const selectAll = this.panel.getItemById(SELECT_ALL_ID);
				if (this.allSelected) {
					selectAll?.disable();
				} else {
					selectAll?.enable();
				}
				if (this.selectedCount <= 0) {
					this.panel.hide();
					this.clearCounter();
					return;
				}
				if (this.panel.isShown()) {
					if (!this.counterFrame) {
						this.updateCounter();
					}
					return;
				}
				this.panel.show();
				this.cancelCounterFrame();
				this.counterFrame = requestAnimationFrame(() => {
					this.counterFrame = 0;
					if (this.panel?.isShown()) {
						this.updateCounter();
					}
				});
			},
			// In the application the lists hide the web header for the native one: a hidden header is no header,
			// and the panel sticks to the top of the content in its own look and height.
			resolveHeader() {
				const header = document.querySelector(HEADER_SELECTOR);
				return header?.offsetHeight > 0 ? header : null;
			},
			// Two things keep the anchor in place. Its margins cancel the gap of the column it stands in and
			// lift it by half the difference between the panel at rest and the row it replaces, so the panel
			// is centred on that row and nothing on the page moves. Its sticky offset stops it level with the
			// top of the page header: the header stands above the scrolling content, so that one is negative.
			alignAnchor() {
				const anchor = this.$refs.anchor;
				if (!anchor) {
					return;
				}
				const header = this.resolveHeader();
				// Every read goes before the first write, so the pass lays the page out once.
				const row = anchor.nextElementSibling;
				const gap = parseFloat(getComputedStyle(anchor.parentElement).rowGap) || 0;
				const lift = Math.max(0, Math.round((this.measureRestHeight() - (row?.offsetHeight ?? 0)) / 2));
				const scrollRoot = findScrollRoot(anchor);
				let offset = null;
				if (scrollRoot) {
					offset = header ? header.getBoundingClientRect().top - scrollRoot.getBoundingClientRect().top : 0;
				}
				this.setAnchorStyle('margin-top', `${-lift}px`);
				this.setAnchorStyle('margin-bottom', `${lift - gap}px`);
				if (offset !== null) {
					this.setAnchorStyle('top', `${Math.min(0, Math.round(offset))}px`);
				}
			},
			// The height of the panel at rest is its own: read while no height is forced on it, kept while
			// pinned, when it takes the height of the header.
			measureRestHeight() {
				const container = this.panel?.getContainer();
				if (container && this.panelHeight === '') {
					this.restHeight = container.offsetHeight;
				}
				return this.restHeight;
			},
			// Pinned over the header the panel stands in for its whole row, so the anchor reaches out to the
			// edges of the header slot: the content column is narrower than the header, and the breadcrumbs
			// would show past the ends of the panel. At rest the anchor keeps the width of the column, so the
			// panel lines up with the cards.
			applyPinned(header) {
				const anchor = this.$refs.anchor;
				const container = this.panel?.getContainer();
				if (!anchor || !container) {
					return false;
				}
				const anchorRect = anchor.getBoundingClientRect();
				const pinned = header !== null && anchorRect.top <= header.getBoundingClientRect().top + 1;
				let left = 0;
				let right = 0;
				if (pinned) {
					const slot = document.querySelector(HEADER_SLOT_SELECTOR);
					const mobile = main_core.Dom.hasClass(document.documentElement, MOBILE_LAYOUT_CLASS);
					const target = !mobile && slot?.offsetWidth > 0 ? slot : header;
					const targetRect = target.getBoundingClientRect();
					// Measured from where the anchor stands without the margins it already carries: the column
					// it stands in has gutters of its own, so the edges of its parent are not the reference.
					const naturalLeft = anchorRect.left - (parseFloat(this.anchorStyles['margin-left']) || 0);
					const naturalRight = anchorRect.right + (parseFloat(this.anchorStyles['margin-right']) || 0);
					left = Math.round(targetRect.left - naturalLeft);
					right = Math.round(naturalRight - targetRect.right);
				}
				main_core.Dom[pinned ? 'addClass' : 'removeClass'](container, PINNED_CLASS);
				this.setAnchorStyle('margin-left', `${Math.min(0, left)}px`);
				this.setAnchorStyle('margin-right', `${Math.min(0, right)}px`);
				return pinned;
			},
			setAnchorStyle(property, value) {
				const anchor = this.$refs.anchor;
				if (anchor && this.anchorStyles[property] !== value) {
					this.anchorStyles[property] = value;
					main_core.Dom.style(anchor, property, value);
				}
			},
			// At rest the panel stands in for a row and keeps its own height; pinned, it stands in for the
			// header and takes the height of the header, so nothing of the header shows under it.
			onGeometryChange() {
				if (!this.panel?.isShown()) {
					return;
				}
				const header = this.resolveHeader();
				const headerHeight = header?.offsetHeight ?? 0;
				// The mobile header turns compact on scroll: the pinned panel follows its height, and the anchor
				// follows its place through the sticky offset.
				this.alignAnchor();
				const height = this.applyPinned(header) ? `${headerHeight}px` : '';
				if (this.panelHeight !== height) {
					this.panelHeight = height;
					main_core.Dom.style(this.panel.getContainer(), 'height', height);
				}
			},
			// The panel lives in the document body, outside the app root that carries the design-system
			// context class, so it carries the current theme context itself.
			applyTheme(theme) {
				const container = this.panel?.getContainer();
				if (!container) {
					return;
				}
				Object.values(note_ui_themeContext.NoteTheme).forEach(value => {
					main_core.Dom.removeClass(container, note_ui_themeContext.NoteThemeContext.resolveDesignSystemContext(value));
				});
				main_core.Dom.addClass(container, note_ui_themeContext.NoteThemeContext.resolveDesignSystemContext(theme));
			}
		},
		template: `
		<div ref="anchor" class="note-bulk-panel-anchor" aria-hidden="true"></div>
	`
	};

	// The record id, and nothing composite. One surface never mixes two kinds of record - the row of
	// the bin in the recycle bin, the document everywhere else - so the id alone identifies a card
	// there, and the branch a card belongs to is kept in the entry rather than in the key.
	//
	// One key form is what lets a card ask the selection about itself by the same key the page put it
	// under: the composite key told a card picked as {base, document} apart from the same card
	// paginated in as a plain id, so the two stood in the map twice and only the derived set of ids
	// hid it.
	// A whole knowledge base is a unit of selection of its own, and it is not a record of the bin: the
	// base is marked on the collection row, so its id belongs to a key space of its own. Documents keep
	// the bare numeric key they always had - the surfaces that read `entries` by a record id find them
	// exactly where they used to be.
	const KIND_DOCUMENT = 'document';
	const KIND_COLLECTION = 'collection';
	function entryKey(entry) {
		return entry.kind === KIND_COLLECTION ? `c${entry.id}` : entry.id;
	}

	// The section of the templates names no base and is known by its kind; any other branch by its base.
	function toLevelId(collectionId) {
		if (collectionId === TEMPLATES_SECTION) {
			return TEMPLATES_SECTION;
		}
		return collectionId === null || collectionId === undefined ? null : Number(collectionId) || null;
	}
	function toEntry(value) {
		if (value !== null && typeof value === 'object') {
			if (value.kind === KIND_COLLECTION) {
				const collectionId = Number(value.collectionId ?? value.id) || 0;
				return collectionId > 0 ? {
					kind: KIND_COLLECTION,
					id: collectionId,
					collectionId,
					documentId: null,
					hasChildren: false
				} : null;
			}
			const documentId = Number(value.documentId ?? value.id) || 0;
			const id = Number(value.id ?? value.documentId) || 0;
			if (documentId <= 0 || id <= 0) {
				return null;
			}
			return {
				kind: KIND_DOCUMENT,
				id,
				documentId,
				collectionId: toLevelId(value.collectionId),
				// Whether anything lies inside this node. Read by the page to decide whether the
				// operation has anything to ask about: a selection of leaves has no nested question.
				hasChildren: value.hasChildren === true
			};
		}
		const id = Number(value) || 0;

		// One record shape whichever way the pick arrived: a bare id says nothing about a branch, and
		// the reader of the flag must not have to tell an absent field from a false one.
		return id > 0 ? {
			kind: KIND_DOCUMENT,
			id,
			documentId: null,
			collectionId: null,
			hasChildren: false
		} : null;
	}

	/**
	 * Page-level multiple-selection state for the document list.
	 *
	 * Lives on the page (data()), NOT in the sidebar store. Returned as a single reactive object so
	 * Options-API pages can hold it in data() without ref-unwrap surprises. "Select all" is not
	 * enumerated here — pages route it to over-section endpoints.
	 *
	 * The unit of selection is a document - exactly the card that was ticked, at any depth. What
	 * happens to the documents inside it is a separate question, asked once by the operation itself
	 * ("together with the nested ones"), not decided by the selection behind the reader's back.
	 */
	function createSelection() {
		return ui_vue3.reactive({
			mode: false,
			entries: new Map(),
			get count() {
				return this.entries.size;
			},
			// Flat view of the selection, for the operations that address plain record ids. A new set on
			// every read, so it belongs in a handler and never in a template: read from a render it
			// handed the list a new identity on every tick, and every card in the list was redrawn
			// because of it. What the list is given is `entries` itself - keyed by the record id, so
			// `has` on it answers the same question, its identity holds while cards are picked one by
			// one, and Vue tracks that lookup per key.
			get ids() {
				const ids = new Set();
				for (const entry of this.entries.values()) {
					if (entry.kind !== KIND_COLLECTION) {
						ids.add(entry.id);
					}
				}
				return ids;
			},
			// The bases picked whole. They travel apart from the record ids because the operation
			// addresses them apart: a base goes back by its own command, with the tree it had.
			get collectionIds() {
				const ids = [];
				for (const entry of this.entries.values()) {
					if (entry.kind === KIND_COLLECTION) {
						ids.push(entry.id);
					}
				}
				return ids;
			},
			get list() {
				return [...this.entries.values()];
			},
			has(value) {
				const entry = toEntry(value);
				return entry !== null && this.entries.has(entryKey(entry));
			},
			add(value) {
				const entry = toEntry(value);
				if (entry === null) {
					return;
				}
				this.entries.set(entryKey(entry), entry);
			},
			remove(value) {
				const entry = toEntry(value);
				if (entry !== null) {
					this.entries.delete(entryKey(entry));
				}
			},
			toggle(value) {
				if (this.has(value)) {
					this.remove(value);
				} else {
					this.add(value);
				}
			},
			set(values) {
				this.entries = new Map();
				const source = Array.isArray(values) ? values : [...values];
				for (const value of source) {
					this.add(value);
				}
			},
			clear() {
				this.entries = new Map();
			},
			enter() {
				this.mode = true;
			},
			// Leaving selection mode always drops the current selection
			exit() {
				this.mode = false;
				this.entries = new Map();
			}
		});
	}

	const ROOT_KEY = 'root';
	const DEFAULT_LIMIT = 50;
	// How many sections one batch asks about by default. A page of sections is the most a list holds at
	// once, so past it the request would be asking about sections nobody can have on screen; the server
	// answers for no more than this either. A surface whose answer costs more per section named says so
	// with `maxBatch`.
	const MAX_BATCH_SECTIONS = 50;
	// How long the queue of sections stays open before it goes out as a request. A microtask would close
	// it within one run of the list's effect, and the reader does not reveal sections that way: scrolling
	// brings them into view one or two per frame, so a queue closed that early is a request per section.
	// The window is a fraction of a scroll gesture, so what it buys is the batch actually being a batch.
	const BATCH_WINDOW_MS = 120;

	// Shared placeholder for a level nobody has touched yet: reads are frequent (every card asks
	// whether it is expanded), and creating an entry on read would mutate state during render.
	const EMPTY_LEVEL = Object.freeze({
		expanded: false,
		loaded: false,
		loading: false,
		// Asked for, and nothing came back. Kept apart from "not loaded yet" because the two lead to
		// opposite behaviour: one has to be asked for, the other must not be asked again on its own.
		unanswered: false,
		cursor: null,
		items: []
	});
	function levelKey(collectionId, parentId) {
		return `${collectionId ?? 'none'}:${parentId ?? ROOT_KEY}`;
	}
	function nodeKey$1(collectionId, documentId) {
		return `${collectionId ?? 'none'}:${documentId ?? ROOT_KEY}`;
	}

	/**
	 * one level of the tree at a time.
	 *
	 * A node is expanded on demand and its children are pulled page by page through the cursor of
	 * the level API; there is no recursive prefetch. The top level of a section is a level too - the one
	 * whose parent is null - so a section and a node share the same state and the same loading path.
	 *
	 * `load` is the surface-specific fetch ({collectionId, parentId, cursor, limit, signal}) so that the
	 * recycle bin, the archive and the live tree can all reuse this loader.
	 *
	 * `loadMany` is the same for a screenful of sections at once ({collectionIds, limit, signal} -> a map of
	 * top levels keyed by collection id). Sections come up open and only the first few travel with the
	 * list, so without it a list of fifty bases costs a request per base as it is scrolled through.
	 * Surfaces that have no sections at all (the tree of a live base) leave it out.
	 *
	 * `maxBatch` limits how many sections one request may name. Longer queues are split into batches.
	 */
	function createLevelLoader({
		load,
		loadMany = null,
		limit = DEFAULT_LIMIT,
		maxBatch = MAX_BATCH_SECTIONS,
		batchWindowMs = BATCH_WINDOW_MS,
		onError = null
	}) {
		const state = ui_vue3.reactive({
			levels: {},
			// documentId -> parent documentId, remembered as levels arrive. The branch a card belongs to
			// is only knowable for what has been loaded, which is exactly what the selection needs.
			parents: {}
		});
		let requestSeq = 0;
		// A full reset starts a new generation: whatever the old one still has on the wire is aborted,
		// and an answer or an error that comes back anyway is not written anywhere.
		let generation = 0;
		let abortController = new AbortController();
		const entryOf = (collectionId, parentId) => {
			const key = levelKey(collectionId, parentId);
			if (!state.levels[key]) {
				state.levels[key] = {
					expanded: parentId === null,
					loaded: false,
					loading: false,
					unanswered: false,
					cursor: null,
					items: [],
					requestId: 0
				};
			}
			return state.levels[key];
		};

		// The answer of a level does not repeat the base on every card - the recycle bin does not send it
		// at all. The level knows which base it belongs to, so it writes it onto the cards it holds: from
		// here down a node is the pair (base, document) everywhere, in the level keys and in the tick of
		// a checkbox alike.
		const stampCollection = (collectionId, items) => {
			if (collectionId === null || collectionId === undefined) {
				return items;
			}
			return items.map(item => (item?.collectionId ?? null) === null ? {
				...item,
				collectionId
			} : item);
		};
		const rememberParents = (collectionId, parentId, items) => {
			for (const item of items) {
				const documentId = Number(item?.documentId ?? item?.id) || 0;
				if (documentId > 0) {
					state.parents[nodeKey$1(collectionId, documentId)] = parentId ?? null;
				}
			}
		};

		// The one place a page that arrived is written down, whether it was asked for, came with the
		// list, or came in a batch with other sections.
		const writePage = (collectionId, parentId, page, append) => {
			const entry = entryOf(collectionId, parentId);
			const items = stampCollection(collectionId, Array.isArray(page?.items) ? page.items : []);
			entry.items = append ? [...entry.items, ...items] : items;
			entry.cursor = page?.nextCursor || null;
			entry.loaded = true;
			entry.unanswered = false;
			rememberParents(collectionId, parentId, items);
		};

		// Sections asked for within one tick go out as one request: the list marks a screenful of them
		// in a single run of its effect, and a request per section is what the batch exists to remove.
		// The queue carries the generation of each entry, so an answer for a section the reader has
		// meanwhile collapsed or re-read is dropped exactly the way a single page is.
		let queuedSections = null;
		let queuedTimer = null;
		const fetchSections = async batch => {
			// Sections the answer did not name, collected rather than read on the spot: read on the spot
			// they go out together, and a batch that named few of its sections becomes the very storm of
			// requests the batch exists to remove.
			const unnamed = [];
			const batchGeneration = generation;
			const settle = (page, collectionId, requestId, answered) => {
				// Read and not created: a section the list has meanwhile dropped altogether - a new
				// query, a re-read - is not brought back to life by an answer about it.
				const entry = state.levels[levelKey(collectionId, null)];
				if (!entry || entry.requestId !== requestId) {
					return;
				}
				entry.loading = false;
				if (!entry.expanded) {
					return;
				}
				if (page) {
					writePage(collectionId, null, page, false);
					return;
				}

				// A section missing from the batch response is requested on its own so it does not stay empty.
				if (answered) {
					unnamed.push(collectionId);
					return;
				}

				// The batch itself failed. Asking every section of it one by one would turn one failed
				// request into a request per section, so the level waits for something deliberate -
				// the reader opening it again, an operation re-reading it, or the list being read anew.
				entry.unanswered = true;
			};
			try {
				const levels = await loadMany({
					collectionIds: batch.map(([collectionId]) => collectionId),
					limit,
					signal: abortController.signal
				});
				if (batchGeneration !== generation) {
					return;
				}
				for (const [collectionId, requestId] of batch) {
					settle(levels?.[String(collectionId)], collectionId, requestId, true);
				}
			} catch (error) {
				if (batchGeneration !== generation) {
					return;
				}
				for (const [collectionId, requestId] of batch) {
					settle(null, collectionId, requestId, false);
				}
				onError?.(error);
			}

			// One at a time: each of these is a read of its own, and the point of holding them back is
			// that the server never sees them arrive together.
			for (const collectionId of unnamed) {
				if (batchGeneration !== generation) {
					return;
				}

				// eslint-disable-next-line no-await-in-loop
				await fetchPage(collectionId, null, false);
			}
		};
		const queueSection = collectionId => {
			const entry = entryOf(collectionId, null);
			const requestId = ++requestSeq;
			entry.requestId = requestId;
			entry.loading = true;
			if (queuedSections === null) {
				queuedSections = new Map();
				const flush = () => {
					const batch = [...(queuedSections ?? [])];
					queuedSections = null;
					queuedTimer = null;
					const size = Math.max(1, Math.min(maxBatch, MAX_BATCH_SECTIONS));
					for (let from = 0; from < batch.length; from += size) {
						void fetchSections(batch.slice(from, from + size));
					}
				};
				if (batchWindowMs > 0) {
					queuedTimer = setTimeout(flush, batchWindowMs);
				} else {
					void Promise.resolve().then(flush);
				}
			}
			queuedSections.set(collectionId, requestId);
		};
		const fetchPage = async (collectionId, parentId, append) => {
			const entry = entryOf(collectionId, parentId);
			if (entry.loading) {
				return;
			}
			const requestId = ++requestSeq;
			entry.requestId = requestId;
			entry.loading = true;
			const pageGeneration = generation;
			const key = levelKey(collectionId, parentId);
			// The level may have been thrown away meanwhile - by a full reset or a reset of its section -
			// and then nothing that comes back belongs to what is on screen now.
			const isCurrent = () => pageGeneration === generation && state.levels[key] === entry && entry.requestId === requestId;
			try {
				const page = await load({
					collectionId,
					parentId,
					cursor: append ? entry.cursor : null,
					limit,
					signal: abortController.signal
				});

				// A page that arrives after the node was collapsed is dropped: the user closed the node,
				// and merging children in would silently reopen a level nobody asked for. `loaded` stays
				// false, so expanding again asks the server anew.
				if (!isCurrent() || !entry.expanded) {
					return;
				}
				writePage(collectionId, parentId, page, append);
			} catch (error) {
				if (isCurrent()) {
					// Marked as asked and unanswered, and that is what stops the asking. The page keeps
					// its own effect on "which sections are on screen", and that effect reads `loaded`
					// and `loading`: letting a failure put both back to false re-runs the effect, which
					// asks again, which fails again - a level that cannot be read turned into a stream
					// of requests as fast as the browser would send them.
					entry.unanswered = true;
					onError?.(error);
				}
			} finally {
				if (isCurrent()) {
					entry.loading = false;
				}
			}
		};
		return ui_vue3.markRaw({
			level(collectionId, parentId) {
				return state.levels[levelKey(collectionId, parentId)] || EMPTY_LEVEL;
			},
			children(node) {
				return this.level(node?.collectionId ?? null, node?.documentId ?? null).items;
			},
			isExpanded(node) {
				return this.level(node?.collectionId ?? null, node?.documentId ?? null).expanded;
			},
			// The second expansion of a loaded node makes no request.
			toggle(node) {
				const collectionId = node?.collectionId ?? null;
				const parentId = node?.documentId ?? null;
				const entry = entryOf(collectionId, parentId);
				entry.expanded = !entry.expanded;

				// Opening a node is a deliberate act, so it asks again for what went unanswered.
				if (entry.expanded) {
					entry.unanswered = false;
				}
				if (entry.expanded && !entry.loaded && !entry.loading) {
					void fetchPage(collectionId, parentId, false);
				}
			},
			/**
			 * Takes a page the server already sent. Sections arrive open, and the first of them comes
			 * with its content, so seeding is what keeps opening the list at one request: without it the
			 * section would ask for what it was just handed.
			 */
			seed(collectionId, parentId, page) {
				if (!page) {
					return;
				}
				if (entryOf(collectionId, parentId).loading) {
					return;
				}
				writePage(collectionId, parentId, page, false);
			},
			// Top levels shipped with the section list, keyed by collection id ('none' for the section
			// of documents outside any base, 'templates' for the one of the templates).
			seedSections(levels) {
				if (!levels) {
					return;
				}
				for (const key of Object.keys(levels)) {
					const collectionId = key === TEMPLATES_SECTION ? key : Number(key);
					this.seed(key === 'none' ? null : collectionId, null, levels[key]);
				}
			},
			// A section whose content did not travel with the list asks for it - once, when it is looked
			// at. Once and not once per look: this is called from an effect that re-runs on the state of
			// the level itself, so a level that answered nothing is left alone until something
			// deliberate happens to it - the reader opens it again, an operation re-reads it, or the
			// list is read anew.
			ensure(collectionId, parentId = null) {
				const entry = entryOf(collectionId, parentId);
				if (!entry.expanded || entry.loaded || entry.loading || entry.unanswered) {
					return;
				}

				// The children of a node are one level and one request. The technical section has no id
				// to name in a batch - the request asks by ids of bases - and there is only ever one of
				// it, so it goes on its own too.
				if (loadMany === null || parentId !== null || collectionId === null || collectionId === TEMPLATES_SECTION) {
					void fetchPage(collectionId, parentId, false);
					return;
				}
				queueSection(Number(collectionId));
			},
			loadMore(collectionId, parentId = null) {
				const entry = entryOf(collectionId, parentId);
				if (entry.cursor && !entry.loading && !entry.unanswered) {
					void fetchPage(collectionId, parentId, true);
				}
			},
			// Of the picked cards, the ones nobody picked a branch above: with the nested ones going along,
			// a card picked inside another picked branch is already done by that branch, and naming it
			// again makes the server do the same work twice and report the second pass back as skipped.
			//
			// Every card walks up its own chain once and looks for a picked ancestor there, instead of
			// being compared against every other card in the pick: a hundred cards asked that question of
			// each other is ten thousand walks up the tree, and the whole point of "select all" is that
			// the pick is large.
			pickOutermost(entries) {
				const picked = new Set();
				for (const entry of entries) {
					const documentId = entry?.documentId ?? null;
					if (documentId !== null) {
						picked.add(nodeKey$1(entry?.collectionId ?? null, documentId));
					}
				}
				return entries.filter(entry => {
					const collectionId = entry?.collectionId ?? null;
					let current = state.parents[nodeKey$1(collectionId, entry?.documentId)] ?? null;
					while (current !== null && current !== undefined) {
						if (picked.has(nodeKey$1(collectionId, current))) {
							return false;
						}
						current = state.parents[nodeKey$1(collectionId, current)] ?? null;
					}
					return true;
				});
			},
			// Where a loaded card sits: its parent, or null at the top of a section. A card nobody has
			// loaded has no place in the tree yet, and answers null too.
			parentOf(collectionId, documentId) {
				const parent = state.parents[nodeKey$1(collectionId, documentId)];
				return parent === null || parent === undefined ? null : Number(parent);
			},
			// The card is gone from the list and everything that was open inside it went with it. Its own
			// level goes as well, so the same id opened again asks the server instead of showing what it
			// had before.
			dropBranch(collectionId, documentId) {
				const rootId = Number(documentId) || 0;
				if (rootId <= 0) {
					return;
				}

				// Levels are keyed by the parent, so the whole subtree has to be named before anything is
				// deleted - `parents` is the only way from a card down to what lies under it.
				const prefix = `${collectionId ?? 'none'}:`;
				const doomed = new Set([rootId]);
				let grew = true;
				while (grew) {
					grew = false;
					for (const [key, parent] of Object.entries(state.parents)) {
						if (!key.startsWith(prefix) || parent === null || parent === undefined) {
							continue;
						}
						const id = Number(key.slice(prefix.length)) || 0;
						if (id > 0 && !doomed.has(id) && doomed.has(Number(parent))) {
							doomed.add(id);
							grew = true;
						}
					}
				}
				for (const id of doomed) {
					delete state.levels[levelKey(collectionId, id)];
					delete state.parents[nodeKey$1(collectionId, id)];
				}
			},
			// The card left the list and the page knows it for certain - it goes out of the level it sat
			// in, and everything open inside it goes with it. Nothing is asked for: this is the answer
			// itself, not a reason to re-read.
			remove(collectionId, documentId) {
				const id = Number(documentId) || 0;
				if (id <= 0) {
					return;
				}

				// Read the parent before the branch is forgotten - that map is where it is written down.
				const entry = state.levels[levelKey(collectionId, this.parentOf(collectionId, id))];
				if (entry) {
					entry.items = entry.items.filter(item => (Number(item?.documentId ?? item?.id) || 0) !== id);
				}
				this.dropBranch(collectionId, id);
			},
			// Re-read one level an operation has touched. Everything else on the page stays as it is:
			// dropping the whole tree would close the branches the reader opened and cost one request
			// per section to draw the same thing again.
			refresh(collectionId, parentId = null) {
				const entry = entryOf(collectionId, parentId);
				entry.unanswered = false;
				if (!entry.expanded) {
					// Nobody is looking at it: forget it and let the next expansion ask.
					entry.loaded = false;
					entry.items = [];
					entry.cursor = null;
					return Promise.resolve();
				}
				return fetchPage(collectionId, parentId, false);
			},
			// A server event only says "this section moved" - the level is thrown away and re-read.
			reset(collectionId = undefined) {
				if (collectionId === undefined) {
					// The queue goes with the levels it was collected for: a new query is a new list, and
					// sections gathered for the old one would go out asking about it.
					if (queuedTimer !== null) {
						clearTimeout(queuedTimer);
						queuedTimer = null;
					}
					queuedSections = null;
					generation++;
					abortController.abort();
					abortController = new AbortController();
					state.levels = {};
					state.parents = {};
					return;
				}
				const prefix = `${collectionId ?? 'none'}:`;
				for (const key of Object.keys(state.levels)) {
					if (key.startsWith(prefix)) {
						delete state.levels[key];
					}
				}
				for (const key of Object.keys(state.parents)) {
					if (key.startsWith(prefix)) {
						delete state.parents[key];
					}
				}
			}
		});
	}

	// The level under a card, read by the same pair DocumentListItem opens it with.
	function levelUnder(tree, node) {
		return tree.level(Number(node?.collectionId) || null, Number(node?.documentId ?? node?.id) || 0);
	}
	function nodeKey(node) {
		return `${Number(node?.collectionId) || 'none'}:${Number(node?.documentId ?? node?.id) || 0}`;
	}

	/**
	 * The cards a reader has in front of them under the given top-level ones: every card of an open
	 * level, as deep as the levels are open. What a closed branch once loaded stays out - nobody can
	 * see it, and a set built from this answer has to be the set that is drawn ticked.
	 *
	 * `tree` is either loader of levels (the archive and the bin, or the sidebar branch of a live base);
	 * null draws no levels at all, and then the answer is the top-level cards themselves.
	 */
	function collectVisibleNodes(tree, roots) {
		const nodes = [];
		const seen = new Set();
		const walk = level => {
			for (const node of level) {
				const key = nodeKey(node);
				if (seen.has(key)) {
					continue;
				}
				seen.add(key);
				nodes.push(node);
				if (tree && node?.hasChildren === true) {
					const children = levelUnder(tree, node);
					if (children.expanded) {
						walk(children.items || []);
					}
				}
			}
		};
		walk(roots || []);
		return nodes;
	}

	/**
	 * Whether the open levels show all there is under the given top-level ones: every card holding
	 * documents is open and its level is read to the end, all the way down. Only then does "every card
	 * on screen is ticked" mean "everything is ticked". A level that is still loading, has a page left
	 * or came back empty for a card that says it has children is a part nobody has seen yet.
	 */
	function isWhollyShown(tree, roots) {
		return collectVisibleNodes(tree, roots).every(node => {
			if (node?.hasChildren !== true) {
				return true;
			}
			if (!tree) {
				return false;
			}
			const level = levelUnder(tree, node);
			return level.expanded === true && level.loading !== true && level.unanswered !== true && !level.cursor && (level.items || []).length > 0;
		});
	}

	exports.AirBulkActionsPanel = AirBulkActionsPanel;
	exports.DocumentList = DocumentList;
	exports.DocumentListItem = DocumentListItem;
	exports.DocumentPath = DocumentPath;
	exports.DocumentSection = DocumentSection;
	exports.KIND_COLLECTION = KIND_COLLECTION;
	exports.KIND_DOCUMENT = KIND_DOCUMENT;
	exports.TEMPLATES_SECTION = TEMPLATES_SECTION;
	exports.collectVisibleNodes = collectVisibleNodes;
	exports.createLevelLoader = createLevelLoader;
	exports.createSelection = createSelection;
	exports.isWhollyShown = isWhollyShown;
	exports.normalizeLevel = normalizeLevel;
	exports.normalizeNode = normalizeNode;
	exports.normalizePathSegment = normalizePathSegment;
	exports.normalizePreloadedLevels = normalizePreloadedLevels;
	exports.normalizeSection = normalizeSection;
	exports.sectionLevelId = sectionLevelId;

})(this.BX.Note.Ui = this.BX.Note.Ui || {}, BX.UI.System.Typography, BX.UI.System.Checkbox, window, window, BX, BX.Vue3, BX.Note.Ui, BX.Main, BX.UI, BX.UI.IconSet, BX.UI, BX.UI.Vue3.Components, BX.UI.System.Checkbox.Vue, BX.Note.Ui, BX.UI, BX.UI.IconSet, BX.Note.Ui);
//# sourceMappingURL=document-list.bundle.js.map
