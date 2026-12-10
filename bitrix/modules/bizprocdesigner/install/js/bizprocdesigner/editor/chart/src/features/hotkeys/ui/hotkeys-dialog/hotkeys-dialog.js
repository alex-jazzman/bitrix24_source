import { Dom, Event, Loc } from 'main.core';
import { type Popup } from 'main.popup';
import { formatComboCaption } from 'bizprocdesigner.block-diagram';
import { AirButtonStyle, Button } from 'ui.buttons';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { AlertDesign } from 'ui.system.alert';
import { Alert } from 'ui.system.alert.vue';
import { Dialog } from 'ui.system.dialog';
import { BInput, InputSize } from 'ui.system.input.vue';
import { HeadlineMd, HeadlineSm, TextMd } from 'ui.system.typography.vue';
import { markRaw } from 'ui.vue3';
import { mapActions, mapState } from 'ui.vue3.pinia';
import { normalizeSearchText } from 'bizprocdesigner.lib.search';

import {
	EDITOR_ACTION_GROUPS,
	EDITOR_ACTION_GROUP_ID,
	getEditorActionCatalog,
	useHotkeysStore,
} from '../../../../entities/hotkeys';
import { isInterceptableBrowserCombo } from '../../../../entities/hotkeys/model/combo-policy';
import { captureDialogOpener, findDialogPopup, holdDialogFocus } from '../../../../shared/utils';

import 'ui.icon-set.outline';
import { HotkeysActionRow } from '../hotkeys-action-row/hotkeys-action-row';
import { HotkeysComboCapture } from '../hotkeys-combo-capture/hotkeys-combo-capture';

import './style.css';

// A column holds the longest name of the catalog beside its key without breaking the line; less
// than this starts wrapping them. The window is sized to a whole number of such columns, and the
// grid of the list divides the same width by the same measure.
const COLUMN_MIN_WIDTH = 384;
const COLUMN_GAP = 32;
const CONTENT_PADDING = 48;
// The list keeps the gutter of its scrollbar reserved at all times, so those pixels are never
// available to a column and the width of the window has to carry them.
const SCROLLBAR_GUTTER = 16;
const MAX_COLUMNS = 3;

// ui.system.dialog fixes the width (it passes width as both minWidth and maxWidth) and the popup
// only shifts a box that does not fit, so the viewport cap has to be applied here: the window is
// never wider than the viewport less a margin on each side.
const DIALOG_VIEWPORT_GAP = 32;
const DIALOG_VIEWPORT_MARGIN = DIALOG_VIEWPORT_GAP / 2;

// A window narrowed in the middle of the work is followed, not left behind: the resize arrives in
// a burst of events, and the width is recomputed once it settles.
const RESIZE_SETTLE_DELAY = 150;

const POPUP_SELECTOR = '.popup-window';
const WINDOW_CLASS = 'bizprocdesigner-hotkeys-window';

// Which column a group stands in. The split is fixed rather than flowing: a row unfolds its
// recording inside itself, and in a flowing layout the group below would jump to another column
// under the hand of the person who opened it.
const GROUP_COLUMNS = Object.freeze([
	[EDITOR_ACTION_GROUP_ID.CANVAS],
	[EDITOR_ACTION_GROUP_ID.NAVIGATION, EDITOR_ACTION_GROUP_ID.HISTORY, EDITOR_ACTION_GROUP_ID.SEARCH],
	[EDITOR_ACTION_GROUP_ID.PANELS, EDITOR_ACTION_GROUP_ID.TEMPLATE],
]);

const GROUP_ICONS = Object.freeze({
	[EDITOR_ACTION_GROUP_ID.NAVIGATION]: Outline.COMPASS,
	[EDITOR_ACTION_GROUP_ID.CANVAS]: Outline.GRAPHS_DIAGRAM,
	[EDITOR_ACTION_GROUP_ID.HISTORY]: Outline.CLOCK_BACK,
	[EDITOR_ACTION_GROUP_ID.PANELS]: Outline.COLUMNS,
	[EDITOR_ACTION_GROUP_ID.TEMPLATE]: Outline.FILE,
	[EDITOR_ACTION_GROUP_ID.SEARCH]: Outline.SEARCH,
});

const GROUP_ICON_SIZE = 18;
const CLOSE_ICON_SIZE = 24;

// @vue/component
export const HotkeysDialog = {
	name: 'HotkeysDialog',
	components: {
		Alert,
		BIcon,
		BInput,
		HeadlineMd,
		HeadlineSm,
		HotkeysActionRow,
		HotkeysComboCapture,
		TextMd,
	},
	props: {
		// The button the focus goes back to when the element the window was opened from can no longer
		// take it: an item of a menu closed along with the opening, or nothing at all.
		openerFallbackSelector: {
			type: [String, null],
			default: null,
		},
	},
	emits: ['close'],
	setup(): Object
	{
		return {
			AlertDesign,
			CLOSE_ICON_SIZE,
			GROUP_ICON_SIZE,
			InputSize,
			Outline,
		};
	},
	data(): Object
	{
		return {
			instance: null,
			query: '',
			captureActionId: null,
			browserComboNotice: '',
			capturePreview: '',
			saveButton: null,
			resetAllButton: null,
			resizeTimer: null,
			columnCount: MAX_COLUMNS,
			isNarrow: false,
		};
	},
	computed: {
		...mapState(useHotkeysStore, [
			'isMac',
			'defaultCombos',
			'effectiveBindings',
			'errorMessage',
			'hasSaveError',
			'hasOverrides',
			'hasUnsavedChanges',
			'isSaving',
			'registry',
		]),
		canSave(): boolean
		{
			return this.hasUnsavedChanges && !this.isSaving;
		},
		/**
		 * The catalog with its names resolved. Depends on the platform alone, so the phrases are read
		 * and normalized once for the whole panel instead of on every keystroke of the search.
		 */
		actionRows(): Array<Object>
		{
			return getEditorActionCatalog(this.isMac).map((editorAction) => {
				const label = this.loc(editorAction.labelKey);

				return {
					id: editorAction.id,
					group: editorAction.group,
					label,
					searchKey: normalizeSearchText(label),
					isReassignable: editorAction.isReassignable,
					referenceCombos: editorAction.referenceCombos,
				};
			});
		},
		searchQuery(): string
		{
			return normalizeSearchText(this.query.trim());
		},
		/**
		 * The groups of every column, in the order of the catalog inside it. A column whose groups all
		 * filtered out stays in the layout as an empty cell: the ones that did match keep the place
		 * they hold when nothing is typed.
		 */
		columns(): Array<Array<Object>>
		{
			const shown = new Map(this.visibleGroups.map((group) => [group.id, group]));

			return GROUP_COLUMNS.map((ids) => {
				return ids.map((id) => shown.get(id)).filter((group) => group !== undefined);
			});
		},
		visibleGroups(): Array<Object>
		{
			const query = this.searchQuery;
			const matched = query === ''
				? this.actionRows
				: this.actionRows.filter((row) => row.searchKey.includes(query))
			;

			return EDITOR_ACTION_GROUPS
				.map((group) => ({
					id: group.id,
					label: this.loc(group.labelKey),
					icon: GROUP_ICONS[group.id],
					actions: matched
						.filter((row) => row.group === group.id)
						.map((row) => this.toActionView(row))
					,
				}))
				.filter((group) => group.actions.length > 0)
			;
		},
	},
	watch: {
		canSave(canSave: boolean): void
		{
			this.saveButton?.setDisabled(!canSave);
		},
		hasOverrides(hasAny: boolean): void
		{
			this.resetAllButton?.setDisabled(!hasAny);
		},
		// The panel owns the suspension, not the recording: moving to another row mounts the new
		// recording before the old one is unmounted, so their own hooks would resume too early.
		captureActionId: {
			handler(actionId: ?string): void
			{
				this.setRegistrySuspended(actionId !== null);
			},
			flush: 'sync',
		},
	},
	created(): void
	{
		this.isRegistrySuspended = false;
		// Taken before the window is shown: from then on the focus belongs to the window.
		this.returnFocusTo = captureDialogOpener(this.openerFallbackSelector);
	},
	mounted(): void
	{
		this.getDialog().setContent(this.$refs.content);
		this.getDialog().show();
		this.makeDialogDraggable();
		this.bindKeyboardBarrier();
		this.markDialogWindow();
		this.centerDialog(this.getDialogPopup());
		this.focusHold = holdDialogFocus(this.$refs.content, this.returnFocusTo);
		this.saveButton.setDisabled(!this.canSave);
		this.resetAllButton.setDisabled(!this.hasOverrides);
		Event.bind(window, 'resize', this.followViewportWidth);
	},
	unmounted(): void
	{
		this.stopCapture();
		// Watchers are already stopped here, so the reset of captureActionId above does not reach them.
		this.setRegistrySuspended(false);
		this.unbindKeyboardBarrier();
		Event.unbind(window, 'resize', this.followViewportWidth);
		clearTimeout(this.resizeTimer);
		this.instance?.hide();
		this.focusHold?.release();
	},
	methods: {
		...mapActions(useHotkeysStore, ['discardDraft', 'resetAllDraftCombos', 'save']),
		loc(phraseCode: string, replacements: ?Object = null): string
		{
			return Loc.getMessage(phraseCode, replacements) ?? '';
		},
		/**
		 * The recording unfolds inside the row, so it travels with it and covers nothing. What it does
		 * do is push the rows below down, and a row near the foot of the list would unfold out of
		 * sight - hence the scroll, once the block is there to be scrolled to.
		 */
		startCapture(actionId: string): void
		{
			this.browserComboNotice = '';
			this.captureActionId = actionId;
			this.capturePreview = '';

			void this.$nextTick(() => {
				this.$refs.list
					?.querySelector(`[data-action-id="${actionId}"]`)
					?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
				;
			});
		},
		/**
		 * Leaving for the search ends the recording: the press of the recording is taken in the capture
		 * phase, so a query typed into the field while it is open would be read as combinations instead
		 * of reaching the field at all.
		 */
		stopCapture(): void
		{
			this.captureActionId = null;
			this.capturePreview = '';
		},
		setRegistrySuspended(isSuspended: boolean): void
		{
			if (this.isRegistrySuspended === isSuspended)
			{
				return;
			}

			this.isRegistrySuspended = isSuspended;
			if (isSuspended)
			{
				this.registry?.suspend();
			}
			else
			{
				this.registry?.resume();
			}
		},
		handleComboSelected({ combo }): void
		{
			this.browserComboNotice = isInterceptableBrowserCombo(combo, this.isMac)
				? formatComboCaption(combo)
				: ''
			;
		},
		/**
		 * An action without a combo in the effective bindings has none at all - the merge of the store
		 * drops the entry when a user takes the combo away, and an action of the catalog may ship
		 * without one to begin with.
		 */
		toActionView(row: Object): Object
		{
			const combo = this.effectiveBindings.get(row.id) ?? '';

			return {
				id: row.id,
				label: row.label,
				combo,
				isCustom: combo !== (this.defaultCombos.get(row.id) ?? ''),
				isReassignable: row.isReassignable,
				referenceCombos: row.referenceCombos,
			};
		},
		/**
		 * How many columns the window holds: as many as the viewport allows, never more than three.
		 */
		getColumnCount(): number
		{
			const chrome = DIALOG_VIEWPORT_GAP + CONTENT_PADDING + SCROLLBAR_GUTTER;
			const available = window.innerWidth - chrome;
			const fitting = Math.floor((available + COLUMN_GAP) / (COLUMN_MIN_WIDTH + COLUMN_GAP));

			return Math.min(MAX_COLUMNS, Math.max(1, fitting));
		},
		/**
		 * The width is a whole number of columns rather than whatever is left over, so a column keeps
		 * the measure the names were laid out for instead of stretching over the free space. A viewport
		 * narrower than a single column caps it: the column then shrinks and its names wrap.
		 */
		getDialogWidth(): number
		{
			const columns = this.getColumnCount();

			this.columnCount = columns;

			const columnsWidth = (columns * COLUMN_MIN_WIDTH)
				+ ((columns - 1) * COLUMN_GAP)
				+ CONTENT_PADDING
				+ SCROLLBAR_GUTTER
			;

			const width = Math.min(columnsWidth, window.innerWidth - DIALOG_VIEWPORT_GAP);

			this.isNarrow = width < columnsWidth;

			return width;
		},
		followViewportWidth(): void
		{
			clearTimeout(this.resizeTimer);
			this.resizeTimer = setTimeout(this.applyDialogWidth, RESIZE_SETTLE_DELAY);
		},
		/**
		 * ui.system.dialog takes the width once, at construction, and passes it as both bounds of its
		 * popup - so a window that has to follow the viewport is re-bounded through the popup itself.
		 */
		applyDialogWidth(): void
		{
			const popup = this.getDialogPopup();
			if (!popup)
			{
				return;
			}

			const width = this.getDialogWidth();

			popup.setMinWidth(width);
			popup.setMaxWidth(width);
			this.markDialogWindow();
			this.centerDialog(popup);
		},
		/**
		 * The popup centers a window by its own rule only while the window fits, and pins it to the left
		 * edge otherwise; after a resize the window is placed here instead, in the middle of the viewport
		 * and never closer to its edges than the margin.
		 */
		centerDialog(popup: ?Popup): void
		{
			if (!popup)
			{
				return;
			}

			const container = popup.getPopupContainer();
			const left = Math.max(DIALOG_VIEWPORT_MARGIN, (window.innerWidth - container.offsetWidth) / 2);
			const top = Math.max(DIALOG_VIEWPORT_MARGIN, (window.innerHeight - container.offsetHeight) / 2);

			Dom.style(container, {
				left: `${Math.round(left + window.scrollX)}px`,
				top: `${Math.round(top + window.scrollY)}px`,
			});
			this.fitOverlay(popup);
		},
		/**
		 * The overlay is sized by the scroll width of the page, and the overlay is part of that page: once
		 * stretched over a wide viewport it keeps the page that wide after the viewport narrows, and the
		 * page scrolls sideways. It is collapsed before the page is measured again.
		 */
		fitOverlay(popup: Popup): void
		{
			const overlay = document.getElementById(`popup-window-overlay-${popup.getId()}`);
			if (!overlay)
			{
				return;
			}

			Dom.style(overlay, { width: '0px', height: '0px' });
			popup.resizeOverlay();
		},
		getDialogPopup(): ?Popup
		{
			return findDialogPopup(this.$refs.content ?? null);
		},
		/**
		 * The footer of ui.system.dialog lives outside the content of the panel, and in a window narrower
		 * than one column its buttons have to be allowed to wrap: the classes give the styles of the
		 * panel a hold on it.
		 */
		markDialogWindow(): void
		{
			const container = this.$refs.content?.closest(POPUP_SELECTOR);
			if (container)
			{
				Dom.addClass(container, WINDOW_CLASS);
				Dom.toggleClass(container, '--narrow', this.isNarrow);
			}
		},
		getDialog(): Dialog
		{
			if (!this.instance)
			{
				this.instance = markRaw(this.createDialog());
			}

			return this.instance;
		},
		createDialog(): Dialog
		{
			const close = new Button({
				text: this.loc('BIZPROCDESIGNER_EDITOR_HOTKEYS_BUTTON_CLOSE'),
				useAirDesign: true,
				style: AirButtonStyle.OUTLINE,
				dataset: { testid: 'bizprocdesigner-editor-hotkeys-close' },
			});
			const save = new Button({
				text: this.loc('BIZPROCDESIGNER_EDITOR_HOTKEYS_BUTTON_SAVE'),
				useAirDesign: true,
				style: AirButtonStyle.FILLED,
				dataset: { testid: 'bizprocdesigner-editor-hotkeys-save' },
			});
			const resetAll = new Button({
				text: this.loc('BIZPROCDESIGNER_EDITOR_HOTKEYS_BUTTON_RESET_ALL'),
				useAirDesign: true,
				style: AirButtonStyle.PLAIN,
				dataset: { testid: 'bizprocdesigner-editor-hotkeys-reset-all' },
			});

			this.saveButton = markRaw(save);
			this.resetAllButton = markRaw(resetAll);

			const dialog = new Dialog({
				// The title and the close button are drawn by the panel itself: the search field shares
				// their line, and the header of ui.system.dialog takes a title and nothing beside it.
				// Left without a title, that header renders nothing at all.
				hasCloseButton: false,
				// The panel takes the whole window while it is open: the overlay dims the editor behind
				// it and swallows every press aimed at what is under it.
				hasOverlay: true,
				leftButtons: [resetAll],
				rightButtons: [save, close],
				events: {
					onHide: this.closePopup,
				},
				width: this.getDialogWidth(),
				// Closing is left to the buttons of the panel and to its cross: a press on the dimmed
				// editor is the press the overlay is there to stop, not a way out of the panel.
				closeByClickOutside: false,
				// Unlike the other windows of the editor: inside this panel Escape cancels the recording
				// of a combination, so the same key must not take the whole window away with it.
				closeByEsc: false,
			});

			close.bindEvent('click', () => {
				dialog.hide();
			});
			// Saving answers for the whole panel, so the question one row is still asking is closed with
			// it: a recording left open would go on taking every press after the panel is saved.
			save.bindEvent('click', () => {
				this.stopCapture();
				void this.save();
			});
			resetAll.bindEvent('click', () => {
				this.stopCapture();
				this.resetAllDraftCombos();
				this.browserComboNotice = '';
			});

			return dialog;
		},
		/**
		 * The window stays open while a person edits the scheme, so it has to move off whatever it covers.
		 * ui.system.dialog keeps its popup private and takes no draggable option, and the popup is reached
		 * by the id its container carries. The handle is the title line of the panel: the list below it
		 * stays scrollable and selectable, and the search field sharing that line is left out of the
		 * handle - a drag has to start on the title, not on a field a person means to type in.
		 */
		makeDialogDraggable(): void
		{
			if (!this.$refs.handle)
			{
				return;
			}

			this.getDialogPopup()?.setDraggable({ element: this.$refs.handle, restrict: true });
		},
		/**
		 * The scheme listens to the keyboard on the window, in the bubbling phase, so a press made inside
		 * the panel would reach it on its way up: Delete on a button of the panel would delete the
		 * selected block under the overlay. The press is stopped at the window of the panel, and also at
		 * the document: the focus does not always stay inside the window - a recorded row swaps its button
		 * for a field, a press on the overlay leaves it on the body - and a press from there would pass the
		 * window by. The document is the last stop before the window in the bubbling phase, so the press
		 * still reaches its own target and every listener on the document. The recording of a combination
		 * listens on the document in the capture phase and is served before both.
		 */
		bindKeyboardBarrier(): void
		{
			const container = this.$refs.content?.closest(POPUP_SELECTOR);
			if (!container || this.keyboardBarrier === container)
			{
				return;
			}

			this.unbindKeyboardBarrier();
			this.keyboardBarrier = container;
			Event.bind(container, 'keydown', this.stopKeyboardLeak);
			Event.bind(document, 'keydown', this.stopKeyboardLeak);
		},
		unbindKeyboardBarrier(): void
		{
			if (!this.keyboardBarrier)
			{
				return;
			}

			Event.unbind(this.keyboardBarrier, 'keydown', this.stopKeyboardLeak);
			Event.unbind(document, 'keydown', this.stopKeyboardLeak);
			this.keyboardBarrier = null;
		},
		stopKeyboardLeak(event: KeyboardEvent): void
		{
			event.stopPropagation();
		},
		hideDialog(): void
		{
			this.getDialog().hide();
		},
		/**
		 * Closing the panel is the way out of the unsaved changes: the store outlives the window, and a
		 * draft left behind would meet the user again the next time the panel is opened, as if it had
		 * been saved.
		 */
		closePopup(): void
		{
			this.stopCapture();
			this.unbindKeyboardBarrier();
			this.discardDraft();
			this.$emit('close');
		},
	},
	template: `
		<div
			ref="content"
			class="bizprocdesigner-hotkeys"
			data-testid="bizprocdesigner-editor-hotkeys"
		>
			<div
				class="bizprocdesigner-hotkeys__head"
				:class="{ '--stacked': columnCount === 1 }"
			>
				<div ref="handle" class="bizprocdesigner-hotkeys__handle">
					<HeadlineMd
						tag="h2"
						class="bizprocdesigner-hotkeys__title"
						data-testid="bizprocdesigner-editor-hotkeys-title"
					>{{ loc('BIZPROCDESIGNER_EDITOR_HOTKEYS_TITLE') }}</HeadlineMd>
				</div>
				<div class="bizprocdesigner-hotkeys__search">
					<BInput
						v-model="query"
						:size="InputSize.Md"
						:placeholder="loc('BIZPROCDESIGNER_EDITOR_HOTKEYS_SEARCH_PLACEHOLDER')"
						:withSearch="query === ''"
						:withClear="query !== ''"
						stretched
						data-testid="bizprocdesigner-editor-hotkeys-search"
						@clear="query = ''"
						@focus="stopCapture"
					/>
				</div>
				<button
					type="button"
					class="bizprocdesigner-hotkeys__close"
					:aria-label="loc('BIZPROCDESIGNER_EDITOR_HOTKEYS_BUTTON_CLOSE')"
					data-testid="bizprocdesigner-editor-hotkeys-close-cross"
					@click="hideDialog"
				>
					<BIcon :name="Outline.CROSS_L" :size="CLOSE_ICON_SIZE"/>
				</button>
			</div>
			<div
				ref="list"
				class="bizprocdesigner-hotkeys__list"
				data-testid="bizprocdesigner-editor-hotkeys-list"
			>
				<div
					v-for="(column, columnIndex) in columns"
					:key="columnIndex"
					class="bizprocdesigner-hotkeys__column"
				>
					<section
						v-for="group in column"
						:key="group.id"
						class="bizprocdesigner-hotkeys__group"
						:data-group-id="group.id"
						data-testid="bizprocdesigner-editor-hotkeys-group"
					>
						<HeadlineSm
							tag="h3"
							class="bizprocdesigner-hotkeys__group-title"
							data-testid="bizprocdesigner-editor-hotkeys-group-title"
						>
							<BIcon
								class="bizprocdesigner-hotkeys__group-icon"
								:name="group.icon"
								:size="GROUP_ICON_SIZE"
							/>
							<span>{{ group.label }}</span>
						</HeadlineSm>
						<div
							v-for="action in group.actions"
							:key="action.id"
							class="bizprocdesigner-hotkeys__action"
							:class="{ '--capturing': action.id === captureActionId }"
							:data-action-id="action.id"
						>
							<HotkeysActionRow
								:label="action.label"
								:combo="action.combo"
								:isCustom="action.isCustom"
								:isReassignable="action.isReassignable"
								:referenceCombos="action.referenceCombos"
								:captureCaption="action.id === captureActionId ? capturePreview : null"
								@assign="startCapture(action.id)"
							/>
							<HotkeysComboCapture
								v-if="action.id === captureActionId"
								:actionId="action.id"
								@selected="handleComboSelected"
								@close="stopCapture"
								@preview="capturePreview = $event"
							/>
						</div>
					</section>
				</div>
				<TextMd
					v-if="visibleGroups.length === 0"
					class="bizprocdesigner-hotkeys__empty"
					data-testid="bizprocdesigner-editor-hotkeys-empty"
				>
					{{ loc('BIZPROCDESIGNER_EDITOR_NOT_FOUND') }}
				</TextMd>
			</div>
			<Alert
				v-if="browserComboNotice !== ''"
				:design="AlertDesign.tintedWarning"
				data-testid="bizprocdesigner-editor-hotkeys-browser-override-notice"
				role="status"
			>
				{{ loc('BIZPROCDESIGNER_EDITOR_HOTKEYS_BROWSER_OVERRIDE_NOTICE', {
					'#COMBO#': browserComboNotice,
				}) }}
			</Alert>
			<Alert
				v-if="hasSaveError"
				:design="AlertDesign.tintedWarning"
				data-testid="bizprocdesigner-editor-hotkeys-save-error"
			>{{ errorMessage }}</Alert>
		</div>
	`,
};
