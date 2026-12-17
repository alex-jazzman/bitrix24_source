import { Dom, Loc, Type } from 'main.core';
import { type BaseEvent, EventEmitter } from 'main.core.events';
import { SidePanel } from 'main.sidepanel';
import { defineComponent, type PropType } from 'ui.vue3';
// The cells the server prints carry <visually-hidden> and the pictures of the outline set, and
// nothing in those cells can ask for the bundles the two live in: ui.a11y comes with this import.
import { LiveAnnouncer } from 'ui.a11y';
import 'ui.icon-set.outline';
import { Center as Notifications } from 'ui.notification';
import { AlertDesign } from 'ui.system.alert';
import { Alert } from 'ui.system.alert.vue';
import { AvatarRound } from 'ui.avatar';
import { Text } from 'ui.system.typography';
import { HeadlineXl, Text2Xs, TextXs } from 'ui.system.typography.vue';
import { AirButtonStyle, Button as UiButton, ButtonIcon, ButtonSize } from 'ui.vue3.components.button';

import {
	type QuotaEmployee,
	type QuotaRemovalFailure,
	type QuotaRemovalOutcome,
	removeQuota,
	removeQuotaBatch,
} from '../../feature/remove-quota/remove-quota';
import { ConfirmDialog } from '../../lib/confirm-dialog/confirm-dialog';
import { QuotaGrid } from '../../lib/quota-grid/quota-grid';
import { returnFocusIfLost } from '../../lib/return-focus/return-focus';
import { QuotaList } from '../../model/quota-list/quota-list';
import { type BatchOutcome, type QuotaRow } from '../../model/quota-list/types';
import { QuotaBulkBar } from '../quota-bulk-bar/quota-bulk-bar';
import { QuotaRemovalDialog } from '../quota-removal-dialog/quota-removal-dialog';
import { openQuotaWizard, type QuotaWizardMode } from '../quota-wizard/quota-wizard';
import { formatInteger } from '../../lib/format-number/format-number';

import './quota-section.css';
import './quota-grid.css';

// The size of a page of the grid, as the server sets it.
const GRID_PAGE_SIZE = 50;
// The avatar of a row: the size the server draws a photo at.
const AVATAR_SIZE = 36;

const ADD_BUTTON_TESTID = 'disk-restrictions-quota-add-btn';

// The class of the button of the toolbar, as the section itself writes it. The mark beside it is
// read by the tests, and a mark renamed for their sake would take the focus of the section with it.
const ADD_BUTTON_CLASS = 'disk-restrictions-settings-quota-section__add';

const REMOVE_CONFIRM_BOX_TESTID = 'disk-restrictions-quota-remove-confirm-box';

const FILTER_APPLY_EVENT = 'BX.Main.Filter:apply';
const ROW_ACTION_EVENT = 'BX.Disk.RestrictionsSettings:quotaRowAction';

const FILTER_RESET_SELECTOR = '[data-role="disk-quota-filter-reset"]';
const PROFILE_LINK_SELECTOR = '[data-quota-profile-link]';

// What a sort by a column of the grid is said out loud as: one whole phrase per column and order.
const SORT_ANNOUNCE: Readonly<Record<string, Readonly<Record<string, string>>>> = Object.freeze({
	QUOTA: Object.freeze({
		asc: 'DISK_RESTRICTIONS_SETTINGS_QUOTA_SORT_ASC_ANNOUNCE_LIMIT',
		desc: 'DISK_RESTRICTIONS_SETTINGS_QUOTA_SORT_DESC_ANNOUNCE_LIMIT',
	}),
	USED: Object.freeze({
		asc: 'DISK_RESTRICTIONS_SETTINGS_QUOTA_SORT_ASC_ANNOUNCE_USED',
		desc: 'DISK_RESTRICTIONS_SETTINGS_QUOTA_SORT_DESC_ANNOUNCE_USED',
	}),
	USAGE: Object.freeze({
		asc: 'DISK_RESTRICTIONS_SETTINGS_QUOTA_SORT_ASC_ANNOUNCE_FILL',
		desc: 'DISK_RESTRICTIONS_SETTINGS_QUOTA_SORT_DESC_ANNOUNCE_FILL',
	}),
});

/**
 * The filter of the list as the page hands it over. The page draws the standard filter hidden next
 * to the application, and the section moves that node into its own toolbar: the presets, the saved
 * conditions and the search of the filter stay those of main.ui.filter.
 *
 * Without the departments of the portal (no intranet) the fields of departments are hidden in the
 * filter by the page and in the wizard by the section.
 */
export type QuotaFilterOptions = {
	id: string,
	containerId: string,
	departmentsAvailable: boolean,
};

// The filter of main.ui.filter, as much of it as the section uses; it lives in the global namespace.
type MainFilter = {
	resetFilter: () => void,
};

type FilterManager = {
	getById: (id: string) => MainFilter | null,
};

/**
 * The grid of the list as the page hands it over: the page draws the standard grid hidden next to
 * the application, and the section moves that node into its own markup before the grid is built.
 */
export type QuotaGridOptions = {
	id: string,
	hostId: string,
};

// A row of the grid asked for something through its menu, and the button that menu was opened by.
export type QuotaRowAction = {
	userId: number,
	opener: HTMLElement | null,
};

// Where a node stood on the page, so it can be put back once the section is gone.
type NodeHome = {
	node: HTMLElement | null,
	parent: HTMLElement | null,
	next: HTMLElement | null,
};

// What a removal answered: a call that did not go through and took nothing away, or what it did.
type QuotaRemovalAnswer = [string | null, QuotaRemovalOutcome | null];

/**
 * Section of the personal limits. The list is the standard grid of the page: the section reads its
 * rows from the attributes of the rows and answers the events of the grid, never reading the list
 * itself.
 *
 * The conditions of the list belong to the standard filter of the page, which moves into the toolbar
 * and reloads the grid on its own. Limits are given and changed in the wizard of the top window,
 * for one employee and for many alike.
 */
export const QuotaSection = defineComponent({
	name: 'DiskRestrictionsSettingsQuotaSection',
	components: {
		Alert,
		HeadlineXl,
		QuotaBulkBar,
		QuotaRemovalDialog,
		Text2Xs,
		TextXs,
		UiButton,
	},
	props: {
		// The filter the page drew for the list; a page without it shows the list unfiltered.
		filter: {
			type: Object as PropType<QuotaFilterOptions | null>,
			default: null,
		},
		// The grid the page drew for the list.
		grid: {
			type: Object as PropType<QuotaGridOptions | null>,
			default: null,
		},
		// The section stays mounted while another one is open, and is told so.
		isOpen: {
			type: Boolean,
			default: true,
		},
	},

	// The asker of the question is kept out of the reactive state: a proxy over it would break the
	// private fields the dialog it builds reads through. So is the node of the filter.
	setup(props): {
		AirButtonStyle: typeof AirButtonStyle,
		AlertDesign: typeof AlertDesign,
		ButtonIcon: typeof ButtonIcon,
		ButtonSize: typeof ButtonSize,
		addButtonTestId: string,
		addButtonClass: string,
		confirmation: ConfirmDialog,
		filterHome: NodeHome,
		gridHome: NodeHome,
		quotaGrid: QuotaGrid | null,
	}
	{
		return {
			AirButtonStyle,
			AlertDesign,
			ButtonIcon,
			ButtonSize,
			addButtonTestId: ADD_BUTTON_TESTID,
			addButtonClass: ADD_BUTTON_CLASS,
			confirmation: new ConfirmDialog(),
			filterHome: { node: null, parent: null, next: null },
			gridHome: { node: null, parent: null, next: null },
			quotaGrid: props.grid === null ? null : new QuotaGrid(props.grid.id),
		};
	},
	data(): {
		list: QuotaList,
		selectedIds: number[],
		pendingFilterAnnounce: boolean,
		lastAnnouncedPage: number,
		isRemoving: boolean,
		removalError: string | null,
		removalOutcome: QuotaRemovalOutcome | null,
		removalOpener: HTMLElement | null,
		canRetryRemoval: boolean,
	}
	{
		return {
			list: new QuotaList(),
			selectedIds: [],
			// The filter was applied and the grid has not answered yet.
			pendingFilterAnnounce: false,
			lastAnnouncedPage: 1,
			isRemoving: false,
			removalError: null,
			// What a removal that left somebody out did; the dialog about it stands while it is here.
			removalOutcome: null,
			// The button the removal was asked from, kept for the keyboard to be given back to.
			// The bar of the marks hands its own over, and so does the menu of a row.
			removalOpener: null,
			canRetryRemoval: true,
		};
	},
	computed: {
		// The rows marked on the page, in the order of the page; the bulk actions are about them alone.
		markedRows(): QuotaRow[]
		{
			return this.list.items.filter((row: QuotaRow): boolean => this.selectedIds.includes(row.userId));
		},
		/**
		 * The marked rows as the removal wants them - the face, the name and the position travel
		 * with the identifier. What did not come off is shown as a row of its own, and by the time
		 * the answer arrives the page has been read anew: the row that was marked is the one place
		 * all of it is certainly at hand.
		 */
		markedEmployees(): QuotaEmployee[]
		{
			return this.markedRows.map((row: QuotaRow): QuotaEmployee => toEmployee(row));
		},
		// Departments are told only where the portal has them (decision Q4).
		departmentsAvailable(): boolean
		{
			return this.filter?.departmentsAvailable === true;
		},
		/**
		 * The counting of the sizes, told once for the whole page. Every row being counted says so
		 * in its own cell; what none of them says is how long that lasts, and the numbers arrive
		 * with the next reading of the list rather than by themselves.
		 */
		recalcHint(): string
		{
			const count = this.list.calculatingCount();

			return Loc.getMessagePlural('DISK_RESTRICTIONS_SETTINGS_QUOTA_RECALC_HINT', count, {
				'#COUNT#': formatInteger(count),
			}) ?? '';
		},
	},
	watch: {
		/**
		 * The section is hidden, not taken down, when another one is opened. The dialog and the
		 * question stand in the body rather than in the markup that asked for them, and left alone
		 * they would stand over the section opened in this one's place.
		 */
		isOpen(isOpen: boolean): void
		{
			if (!isOpen)
			{
				this.handleRemovalClose();
				this.confirmation.destroy();
			}
		},
	},
	mounted(): void
	{
		this.mountFilter();
		this.mountGrid();
		EventEmitter.subscribe(FILTER_APPLY_EVENT, this.handleFilterApply);
		EventEmitter.subscribe(ROW_ACTION_EVENT, this.handleRowAction);
		this.quotaGrid?.attach({
			onReady: this.handleGridReady,
			onUpdated: this.handleGridUpdated,
			onSelectionChange: this.handleGridSelectionChange,
			onSort: this.handleGridSort,
		});
	},
	/**
	 * The question is a window of its own and outlives the markup it was asked from. The nodes of the
	 * filter and the grid are put back where the page drew them, hidden: they belong to the page.
	 */
	beforeUnmount(): void
	{
		this.quotaGrid?.detach();
		EventEmitter.unsubscribe(FILTER_APPLY_EVENT, this.handleFilterApply);
		EventEmitter.unsubscribe(ROW_ACTION_EVENT, this.handleRowAction);
		this.unmountGrid();
		this.unmountFilter();
		this.confirmation.destroy();
	},
	methods: {
		// Rows, total and marks live in the grid; the section holds only their copy for what it draws.
		syncFromGrid(): void
		{
			if (this.quotaGrid === null)
			{
				return;
			}

			this.list.applyGridPage(this.quotaGrid.rows(), this.quotaGrid.total());
			this.selectedIds = this.quotaGrid.selectedIds();
			this.removalError = null;
			drawInitials(this.$refs.gridSlot);
		},
		handleGridReady(): void
		{
			this.syncFromGrid();
			this.lastAnnouncedPage = this.quotaGrid?.currentPage() ?? this.lastAnnouncedPage;
		},
		/**
		 * The rows change under the control that keeps the focus, so what came of it is said out
		 * loud: what was found after a filter, or the page after a number under the rows. A press
		 * that took its own button away - the reset of an empty answer - leaves the keyboard on the
		 * toolbar.
		 */
		handleGridUpdated(): void
		{
			this.syncFromGrid();

			const page = this.quotaGrid?.currentPage() ?? this.lastAnnouncedPage;
			const isPageChanged = page !== this.lastAnnouncedPage;
			this.lastAnnouncedPage = page;

			if (this.pendingFilterAnnounce)
			{
				this.pendingFilterAnnounce = false;
				LiveAnnouncer.announce(this.foundText());
				void this.$nextTick((): void => {
					returnFocusIfLost(this.addButton());
				});

				return;
			}

			if (isPageChanged && this.list.total > 0)
			{
				LiveAnnouncer.announce(this.pageText(page));
				// The link of the page that was pressed is drawn anew with the rows and takes the
				// keyboard with it: it is given back to the pages, or to the toolbar without them.
				void this.$nextTick((): void => {
					returnFocusIfLost(this.quotaGrid?.paginationLink() ?? this.addButton());
				});
			}
		},
		handleGridSelectionChange(): void
		{
			this.selectedIds = this.quotaGrid?.selectedIds() ?? [];
		},
		/**
		 * A sort also takes the list back to its first page, and the update that follows must not
		 * talk over the word about the order: the page is taken as already told.
		 */
		handleGridSort(columnId: string, order: string): void
		{
			this.lastAnnouncedPage = this.quotaGrid?.currentPage() ?? this.lastAnnouncedPage;

			const phrase = SORT_ANNOUNCE[columnId]?.[order];
			if (phrase === undefined)
			{
				return;
			}

			LiveAnnouncer.announce(Loc.getMessage(phrase) ?? '');
		},
		// The menu of a row is a script of the server: its word arrives here as an event.
		handleRowAction(event: BaseEvent): void
		{
			const { action, userId } = event.getData() as { action: string, userId: number };
			const rowAction: QuotaRowAction = { userId, opener: this.quotaGrid?.actionsButton(userId) ?? null };

			if (action === 'edit')
			{
				this.handleEditRow(rowAction);
			}
			else if (action === 'remove')
			{
				void this.handleRemoveRow(rowAction);
			}
		},
		// The markup of the grid is the server's and is replaced on every reload, so clicks are caught above it.
		handleGridClick(event: MouseEvent): void
		{
			const target = event.target;
			if (!Type.isElementNode(target))
			{
				return;
			}

			if (target.closest(FILTER_RESET_SELECTOR) !== null)
			{
				this.handleFilterReset();

				return;
			}

			const link = target.closest(PROFILE_LINK_SELECTOR);
			if (link !== null)
			{
				this.handleProfileClick(event, link);
			}
		},
		// The name opens the profile in a slider; a click meant for another window stays the browser's.
		handleProfileClick(event: MouseEvent, link: Element): void
		{
			const isForAnotherWindow = event.ctrlKey || event.metaKey || event.shiftKey || event.altKey;
			if (event.defaultPrevented || event.button !== 0 || isForAnotherWindow)
			{
				return;
			}

			event.preventDefault();
			SidePanel.Instance.open(link.getAttribute('href') ?? '');
		},
		/**
		 * Puts the node of the filter the page drew into the toolbar of the section and shows it.
		 * The place it came from is kept: the node belongs to the page, which may outlive the
		 * section.
		 */
		mountFilter(): void
		{
			const node = this.filter === null ? null : document.getElementById(this.filter.containerId);

			this.filterHome = takeNode(node, this.$refs.filterSlot);
		},
		unmountFilter(): void
		{
			putNodeBack(this.filterHome);
		},
		/**
		 * The node of the grid goes into the section before the grid is built: the grid cannot be
		 * moved once it has been initialized.
		 */
		mountGrid(): void
		{
			const node = this.grid === null ? null : document.getElementById(this.grid.hostId);

			this.gridHome = takeNode(node, this.$refs.gridSlot);
		},
		unmountGrid(): void
		{
			putNodeBack(this.gridHome);
		},
		/**
		 * The filter of the page was applied. It reloads the grid itself, so the list is not read
		 * here; what was found is told once the grid has answered. Filters of other lists on the
		 * same page are none of the section's business.
		 */
		handleFilterApply(event: BaseEvent): void
		{
			const data = event.getData();
			const filterId = Type.isArray(data) ? data[0] : null;
			if (this.filter === null || filterId !== this.filter.id)
			{
				return;
			}

			this.pendingFilterAnnounce = true;
		},
		// Clears the conditions of the filter; the filter is applied by that and the list follows.
		handleFilterReset(): void
		{
			if (this.filter !== null)
			{
				findFilter(this.filter.id)?.resetFilter();
			}
		},
		handleAssign(): void
		{
			this.openWizard('assign', []);
		},
		/**
		 * Opens the wizard on the limit of one row. The row is taken from the page rather than
		 * carried from the menu: the page could have been read anew while the menu stood open, and a
		 * row that is not on the screen any more is nothing to change the limit of.
		 */
		handleEditRow(action: QuotaRowAction): void
		{
			const row = this.list.items.find((item: QuotaRow): boolean => item.userId === action.userId);
			if (row === undefined)
			{
				return;
			}

			this.openWizard('edit', [row], row.userId);
		},
		// The wizard starts from exactly the rows marked on the page and from nobody else (AC-013).
		handleEditSelected(): void
		{
			const rows = this.markedRows;
			if (rows.length === 0)
			{
				return;
			}

			this.openWizard('edit', rows);
		},
		/**
		 * @param focusUserId The row the wizard was asked from, whose button takes the keyboard back
		 * once the list is redrawn; null for the toolbar and the bar of the marks.
		 */
		openWizard(mode: QuotaWizardMode, rows: QuotaRow[], focusUserId: number | null = null): void
		{
			openQuotaWizard({
				mode,
				rows: [...rows],
				departmentsAvailable: this.departmentsAvailable,
				onApplied: (outcome: BatchOutcome): void => {
					void this.handleWizardApplied(outcome, focusUserId);
				},
			});
		},
		/**
		 * The wizard assigned somebody: the page the administrator stands on is read anew, since
		 * the limits and the sizes of its rows changed and the filter can take a row in or out.
		 */
		async handleWizardApplied(outcome: BatchOutcome, focusUserId: number | null): Promise<void>
		{
			if (outcome.assigned.length === 0)
			{
				return;
			}

			await this.quotaGrid?.reload();

			// The reload replaces the button the wizard gave the keyboard back to: the button of the
			// same row is drawn anew, and the toolbar outlives the bar of the marks.
			await this.$nextTick();
			const rowButton = focusUserId === null
				? null
				: this.onScreen(this.quotaGrid?.actionsButton(focusUserId) ?? null)
			;
			returnFocusIfLost(rowButton ?? this.addButton());
		},
		/**
		 * The button the keyboard is left with when the one it came from is gone: it stands in the
		 * toolbar, which outlives every row and every bar of the section.
		 *
		 * A ref on the button itself would give the wrong node - the design system renders its own
		 * button beside the one the template holds and takes that one away - so it is looked up in
		 * the toolbar by the class the section writes on it.
		 */
		addButton(): HTMLElement | null
		{
			const toolbar = this.$refs.toolbar;

			return Type.isElementNode(toolbar) ? toolbar.querySelector(`.${ADD_BUTTON_CLASS}`) : null;
		},
		// A node handed over some time ago is a node that can be off the screen by now: the page is
		// read anew while windows stand over it, and the keyboard cannot be given back to a row that
		// left with its limit.
		onScreen(node: HTMLElement | null): HTMLElement | null
		{
			return node !== null && document.contains(node) ? node : null;
		},
		/**
		 * Takes the limits off the rows marked on the page.
		 *
		 * The employees are gathered from the rows on the screen rather than from the marks alone:
		 * that is where their names are, and the order of the rows becomes the order the failures
		 * come back in.
		 *
		 * The bar hands its own button over as it asks, and the button travels the whole way: what
		 * a removal that left somebody out did is shown in a dialog, and the keyboard goes back to
		 * the place the removal was asked from once that dialog is closed.
		 */
		async handleRemoveSelected(opener: HTMLElement | null): Promise<void>
		{
			const employees = this.markedEmployees;
			if (this.isRemoving || employees.length === 0)
			{
				return;
			}

			const isConfirmed = await this.askRemoval({
				title: Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVE_CONFIRM_TITLE') ?? '',
				message: Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVE_CONFIRM_TEXT', {
					'#COUNT#': formatInteger(employees.length),
				}) ?? '',
				/**
				 * A yes takes the marks with it, and the bar the question was asked from goes with
				 * the last of them: the keyboard is left with the toolbar instead. A no changes
				 * nothing, so the bar is still there and the question gives the keyboard back to it
				 * on its own.
				 */
				focusBack: (isAccepted: boolean): HTMLElement | null => {
					return isAccepted ? this.addButton() : null;
				},
			});

			if (!isConfirmed)
			{
				return;
			}

			await this.applyRemoval(
				(): Promise<QuotaRemovalAnswer> => removeQuotaBatch(employees),
				opener,
			);
		},
		/**
		 * Takes the limit off the one employee whose menu it was asked from. The name is taken from
		 * the row itself, the way the marked ones take theirs, and travels with the identifier: by
		 * the time the answer arrives the page has been read anew.
		 *
		 * A row that is not on the screen any more is nothing to ask about - the page could have
		 * been read again while the menu stood open.
		 */
		async handleRemoveRow(action: QuotaRowAction): Promise<void>
		{
			const row = this.list.items.find((item: QuotaRow): boolean => item.userId === action.userId);
			if (this.isRemoving || row === undefined)
			{
				return;
			}

			const employee = toEmployee(row);
			const isConfirmed = await this.askRemoval({
				title: Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVE_ROW_CONFIRM_TITLE') ?? '',
				message: Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVE_ROW_CONFIRM_TEXT', {
					'#NAME#': employee.userName,
				}) ?? '',
				/**
				 * The item that asked is taken down with its menu, so the keyboard is given the
				 * button that menu was opened by. A yes takes the row itself away right after, and
				 * a button about to leave is no place to stand on either: the toolbar takes it.
				 */
				focusBack: (isAccepted: boolean): HTMLElement | null => {
					if (isAccepted)
					{
						return this.addButton();
					}

					return this.onScreen(action.opener) ?? this.addButton();
				},
			});

			if (!isConfirmed)
			{
				return;
			}

			await this.applyRemoval(
				(): Promise<QuotaRemovalAnswer> => removeQuota(employee),
				action.opener,
			);
		},
		/**
		 * Asks before the limits come off. There is no taking that back, so the question says
		 * plainly what it does not touch: the files stay where they are and nobody leaves the
		 * portal. Who it is about - a page of marks or one row - is the caller's word.
		 *
		 * The answers are the same wherever it is asked from, and so are the marks they carry. Where
		 * the keyboard goes once it is answered is not: the two are asked from places that outlive
		 * the question differently.
		 *
		 * @return boolean Whether the administrator said yes.
		 */
		askRemoval(question: {
			title: string,
			message: string,
			focusBack: (isAccepted: boolean) => HTMLElement | null,
		}): Promise<boolean>
		{
			return this.confirmation.ask({
				...question,
				box: REMOVE_CONFIRM_BOX_TESTID,
				confirm: {
					text: Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVE_CONFIRM_OK') ?? '',
					testId: 'disk-restrictions-quota-remove-confirm-btn',
				},
				cancel: {
					text: Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVE_CONFIRM_CANCEL') ?? '',
					testId: 'disk-restrictions-quota-remove-cancel-btn',
				},
			});
		},
		/**
		 * Shows what a removal did, whichever of the two asked for it.
		 *
		 * The two ways this can go are shown in different places. A call that did not go through
		 * took nothing away and is one line beside the list, which is left exactly as it was. A
		 * call that went through took away what it could - and the list is reloaded, because the
		 * rows that lost their limit are not rows of it any more.
		 */
		async applyRemoval(
			removal: () => Promise<QuotaRemovalAnswer>,
			opener: HTMLElement | null,
		): Promise<void>
		{
			this.isRemoving = true;
			this.removalError = null;
			this.removalOpener = opener;
			// A removal of its own is worth asking again about, whatever the one before it answered.
			this.canRetryRemoval = true;

			const [errorMessage, outcome] = await removal();
			this.isRemoving = false;

			if (outcome === null)
			{
				this.removalError = errorMessage;

				return;
			}

			await this.finishRemoval(outcome);
		},
		/**
		 * The grid answers a reload only when it succeeded, so what is told about the removal is not
		 * held behind it: the limits are off whether the list managed to redraw or not. Only the
		 * keyboard waits, because the buttons it could go back to are replaced by the reload; with
		 * no answer it stays on the toolbar, where the question left it.
		 */
		async finishRemoval(outcome: QuotaRemovalOutcome): Promise<void>
		{
			const opener = this.removalOpener;
			const reloaded = this.quotaGrid?.reload() ?? Promise.resolve();

			this.showOutcome(outcome);
			if (outcome.failed.length > 0)
			{
				return;
			}

			await reloaded;
			await this.$nextTick();
			(this.onScreen(opener) ?? this.addButton())?.focus();
		},
		/**
		 * Tells what an attempt did, the first one and every one after it alike.
		 *
		 * A removal that worked for everybody is a word in the corner and nothing left to do. One
		 * that left somebody out is a dialog: they are named there with the reason the server gave
		 * and can be asked about again, which is more than a line beside the list can offer.
		 */
		showOutcome(outcome: QuotaRemovalOutcome): void
		{
			if (outcome.failed.length === 0)
			{
				this.closeRemoval();
				this.reportRemoved(outcome.removed.length);

				return;
			}

			this.removalOutcome = outcome;
		},
		/**
		 * What a second attempt did. The rows it took the limit off are not rows of this list any
		 * more, so the page is read anew; what it left is what the dialog stands on from now on.
		 *
		 * An attempt that took nothing off and named the same employees for the same reasons is a
		 * refusal that does not change: asking again would cost a request and a reading of the page
		 * for the answer already on the screen, so the dialog stops offering it.
		 */
		async handleRemovalRetried(outcome: QuotaRemovalOutcome): Promise<void>
		{
			this.canRetryRemoval = !isSameRefusal(this.removalOutcome, outcome);
			this.removalOutcome = outcome;

			await this.finishRemoval(outcome);
		},
		/**
		 * The dialog of what stayed is gone and the keyboard goes back to the place the removal was
		 * asked from: the button of a row whose limit stayed is still where it was. A bar that went
		 * with the marks, or a row that went with its limit, leaves the keyboard to the toolbar,
		 * which outlives both.
		 *
		 * A dialog already gone is not closed a second time: the word comes once from the press and
		 * once from the frame being taken down.
		 */
		handleRemovalClose(): void
		{
			if (this.removalOutcome === null)
			{
				return;
			}

			const opener = this.removalOpener;

			this.closeRemoval();
			void this.$nextTick((): void => {
				(this.onScreen(opener) ?? this.addButton())?.focus();
			});
		},
		closeRemoval(): void
		{
			this.removalOutcome = null;
			this.removalOpener = null;
		},
		/**
		 * Says that the limits are off. The rows are out of the list by then and the question that
		 * asked about them is long gone: without a word of its own such a removal would look
		 * exactly like one that never happened.
		 *
		 * One limit is told about in the singular - a sentence about the personal drives of one
		 * employee is a sentence nobody writes. The two lines are on the screen and only the short
		 * one is said out loud: a spoken sentence longer than that is cut short before it is heard.
		 */
		reportRemoved(count: number): void
		{
			const [title, text] = count === 1
				? [
					'DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVED_ONE_TITLE',
					'DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVED_ONE_TEXT',
				]
				: [
					'DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVED_TITLE',
					'DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVED_TEXT',
				]
			;

			Notifications.notify({ content: this.removedContent(title, text) });
			LiveAnnouncer.announce(Loc.getMessage(title) ?? '');
		},
		removedContent(titleCode: string, textCode: string): HTMLElement
		{
			return Dom.create('div', {
				props: { className: 'disk-restrictions-settings-quota-section__removed' },
				attrs: { 'data-testid': 'disk-restrictions-quota-removed-toast' },
				children: [
					Text.render(Loc.getMessage(titleCode) ?? '', { size: 'md' }),
					Text.render(Loc.getMessage(textCode) ?? '', {
						size: 'xs',
						className: 'disk-restrictions-settings-quota-section__removed-text',
					}),
				],
			});
		},
		foundText(): string
		{
			if (this.list.total === 0)
			{
				return Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_SEARCH_NOTHING_ANNOUNCE') ?? '';
			}

			return Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_SEARCH_FOUND_ANNOUNCE', {
				'#COUNT#': formatInteger(this.list.total),
			}) ?? '';
		},
		pageText(page: number): string
		{
			return Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_PAGE_ANNOUNCE', {
				'#PAGE#': formatInteger(page),
				'#COUNT#': formatInteger(Math.ceil(this.list.total / GRID_PAGE_SIZE)),
			}) ?? '';
		},
	},
	template: `
		<div
			class="disk-restrictions-settings-quota-section"
			data-testid="disk-restrictions-quota-section-box"
		>
			<div
				class="disk-restrictions-settings-quota-section__head"
				data-testid="disk-restrictions-quota-head-box"
			>
				<HeadlineXl tag="h1" data-testid="disk-restrictions-quota-title">
					{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_TITLE') }}
				</HeadlineXl>
				<TextXs
					class="disk-restrictions-settings-quota-section__subtitle"
					data-testid="disk-restrictions-quota-subtitle"
				>
					{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_SUBTITLE') }}
				</TextXs>
			</div>
			<div
				ref="toolbar"
				class="disk-restrictions-settings-quota-section__toolbar"
				data-testid="disk-restrictions-quota-toolbar-box"
			>
				<div
					ref="filterSlot"
					class="disk-restrictions-settings-quota-section__filter"
					data-testid="disk-restrictions-quota-filter"
				></div>
				<UiButton
					:class="addButtonClass"
					:text="loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_ADD')"
					:style="AirButtonStyle.FILLED"
					:size="ButtonSize.MEDIUM"
					:leftIcon="ButtonIcon.ADD_M"
					:dataset="{ testid: addButtonTestId }"
					@click="handleAssign"
				/>
			</div>
			<QuotaBulkBar
				v-if="selectedIds.length > 0"
				:count="selectedIds.length"
				:isRemoving="isRemoving"
				@editLimit="handleEditSelected"
				@removeLimit="handleRemoveSelected"
			/>
			<Alert
				v-if="removalError !== null"
				:design="AlertDesign.tintedAlert"
				role="alert"
				data-testid="disk-restrictions-quota-remove-error"
			>
				{{ removalError }}
			</Alert>
			<QuotaRemovalDialog
				v-if="removalOutcome !== null"
				:outcome="removalOutcome"
				:canRetry="canRetryRemoval"
				@update:outcome="handleRemovalRetried"
				@close="handleRemovalClose"
			/>
			<div
				ref="gridSlot"
				data-testid="disk-restrictions-quota-grid"
				@click="handleGridClick"
			></div>
			<Text2Xs
				v-if="list.calculatingCount() > 0"
				class="disk-restrictions-settings-quota-section__recalc"
				data-testid="disk-restrictions-quota-recalc-hint"
			>
				{{ recalcHint }}
			</Text2Xs>
		</div>
	`,
});

// The server prints an empty avatar for an employee without a photo; the initials are drawn into it
// by the avatar of the design system, the one the selector of employees shows for the same person.
function drawInitials(slot: unknown): void
{
	if (!Type.isElementNode(slot))
	{
		return;
	}

	slot.querySelectorAll<HTMLElement>('[data-quota-avatar-name]').forEach((node: HTMLElement): void => {
		if (node.childElementCount > 0)
		{
			return;
		}

		new AvatarRound({ size: AVATAR_SIZE, userName: node.dataset.quotaAvatarName ?? '' }).renderTo(node);
	});
}

// The filter of the page by its id. main.ui.filter is no extension of the core and lives in the
// global namespace only.
function findFilter(id: string): MainFilter | null
{
	const manager = (globalThis as { BX?: { Main?: { filterManager?: FilterManager } } }).BX?.Main?.filterManager;

	return manager?.getById(id) ?? null;
}

// Puts a node the page drew into the markup of the section and shows it, remembering where it stood.
function takeNode(node: HTMLElement | null, slot: unknown): NodeHome
{
	if (!Type.isElementNode(slot) || node === null)
	{
		return { node: null, parent: null, next: null };
	}

	const home: NodeHome = {
		node,
		parent: node.parentElement,
		next: Type.isElementNode(node.nextElementSibling) ? node.nextElementSibling : null,
	};

	Dom.append(node, slot);
	Dom.attr(node, 'hidden', null);

	return home;
}

function putNodeBack(home: NodeHome): void
{
	const { node, parent, next } = home;
	if (node === null)
	{
		return;
	}

	node.hidden = true;
	if (next !== null && next.parentElement === parent && document.contains(next))
	{
		Dom.insertBefore(node, next);
	}
	else if (parent !== null && document.contains(parent))
	{
		Dom.append(node, parent);
	}
}

// The employee a removal is asked about, as the row in front of the administrator names them.
function toEmployee(row: QuotaRow): QuotaEmployee
{
	return {
		userId: row.userId,
		userName: row.userName,
		userPosition: row.userPosition,
		userAvatar: row.userAvatar,
	};
}

/**
 * Whether a second attempt answered exactly as the one before it: no limit came off, and the same
 * employees are named for the same reasons. The employees travel in the order they were asked
 * about, so an order that changed is read as an answer that changed - one attempt too many rather
 * than one too few.
 */
function isSameRefusal(before: QuotaRemovalOutcome | null, after: QuotaRemovalOutcome): boolean
{
	if (before === null || after.removed.length > 0 || before.failed.length !== after.failed.length)
	{
		return false;
	}

	return after.failed.every((failure: QuotaRemovalFailure, index: number): boolean => {
		return failure.userId === before.failed[index].userId
			&& failure.message === before.failed[index].message;
	});
}
