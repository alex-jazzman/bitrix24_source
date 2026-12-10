import type { BitrixVueComponentProps } from 'ui.vue3';
import { Event } from 'main.core';
import { DashboardType, type Dashboard } from '../type';
import { BaseEvent, EventEmitter } from 'main.core.events';
import { Dialog, Item } from 'ui.entity-selector';
import { Store } from '../store';

const DIALOG_HEIGHT = 370;
const ADD_BUTTON_ID = 'biconnector-dashboard-group-add-dashboard';
// The gap the popup keeps under its button and above the bottom edge of the screen.
const SCREEN_MARGIN = 16;
const MIN_DIALOG_HEIGHT = 120;

/**
 * The selector opens under its button and is never moved above it, so on a low or zoomed screen
 * its height is the room left below the button.
 */
export function fitDialogHeight(targetNode: HTMLElement, maxHeight: number): number
{
	const room = window.innerHeight - targetNode.getBoundingClientRect().bottom - SCREEN_MARGIN * 2;

	return Math.max(Math.min(maxHeight, Math.floor(room)), Math.min(maxHeight, MIN_DIALOG_HEIGHT));
}

/**
 * A selector moves the focus into its search when it has opened and when its items have loaded, even while it is
 * being closed, and one closed before its focus trap is on does not give the focus back: the focus would die with
 * the hidden field, so while the selector closes it goes back to the element the selector was opened from.
 */
export function keepFocusOffClosingSelector(
	getDialog: () => ?Dialog,
	getOpener: () => ?HTMLElement,
): { onShow: Function, onClose: Function }
{
	let closing = false;
	let watchedContainer: ?HTMLElement = null;
	const returnFocus = (): void => {
		const container: ?HTMLElement = getDialog()?.getPopup().getPopupContainer();
		if (closing && container?.contains(document.activeElement))
		{
			getOpener()?.focus({ preventScroll: true });
		}
	};

	return {
		onShow: (): void => {
			closing = false;
		},
		onClose: (): void => {
			closing = true;
			const container: ?HTMLElement = getDialog()?.getPopup().getPopupContainer();
			if (container && container !== watchedContainer)
			{
				watchedContainer = container;
				Event.bind(container, 'focusin', returnFocus);
			}
			setTimeout(returnFocus);
		},
	};
}

export const DashboardSelector: BitrixVueComponentProps = {
	props: {
		dashboards: {
			/** @type Dashboard[] */
			type: Array,
			required: true,
		},
	},
	data()
	{
		return {
			initialDashboardIds: [],
			bypassDeselectHandler: false,
			addButtonId: ADD_BUTTON_ID,
		};
	},
	mounted()
	{
		this.initDialog();
	},
	methods: {
		onAddDashboardClick()
		{
			this.initialDashboardIds = this.dashboards.map((dashboard: Dashboard) => dashboard.id);
			void this.dialog.setHeight(fitDialogHeight(this.$refs.addDashboardButton, DIALOG_HEIGHT));
			this.dialog.show();
		},
		initDialog()
		{
			const preselectedItems = [];
			for (const dashboard: Dashboard of this.dashboards)
			{
				preselectedItems.push(['biconnector-superset-dashboard', dashboard.id]);
			}
			const focusGuard = keepFocusOffClosingSelector(() => this.dialog, () => this.$refs.addDashboardButton);
			this.dialog = new Dialog({
				id: 'group-dashboard-selector',
				targetNode: this.$refs.addDashboardButton,
				width: 400,
				height: DIALOG_HEIGHT,
				dropdownMode: true,
				popupOptions: {
					ariaLabelledBy: ADD_BUTTON_ID,
					className: 'biconnector-dashboard-group-selector-dialog',
					events: focusGuard,
				},
				enableSearch: true,
				preload: true,
				preselectedItems,
				entities: [
					{
						id: 'biconnector-superset-dashboard',
						dynamicLoad: true,
						dynamicSearch: true,
						options: {
							loadProxyData: false,
							checkAccessRights: this.$store.getters.isSaveEnabled,
						},
					},
				],
				tagSelectorOptions: {
					events: {
						onBeforeTagRemove: (event: BaseEvent) => {
							this.askBeforeRemoval(event, event.data.tag.getId(), 'tag');
						},
					},
				},
				events: {
					'Item:onSelect': (event: BaseEvent) => {
						const item: Item = event.data.item;
						const dashboard: Dashboard = {
							id: item.getId(),
							name: item.getTitle(),
							type: item.getCustomData().get('type') ?? DashboardType.system,
							createdById: item.getCustomData().get('createdById'),
							scopes: item.getCustomData().get('scopes') ?? [],
						};
						this.$store.commit('addDashboard', dashboard);
						this.$emit('onDashboardsChange');
					},
					'Item:onBeforeDeselect': (event: BaseEvent) => {
						this.askBeforeRemoval(event, event.data.item.getId(), 'item');
					},
					'Item:onDeselect': (event: BaseEvent) => {
						const item: Item = event.data.item;
						this.$store.commit('removeDashboard', item.getId());
						this.$emit('onDashboardsChange');
					},
					onHide: (event: BaseEvent): void => {
						const wasChanged: boolean = !Store.areSetsEqual(
							new Set(this.initialDashboardIds),
							new Set(this.dashboards.map((dashboard: Dashboard) => dashboard.id)),
						);

						EventEmitter.emit(
							'BIConnector.GroupPopup.DashboardSelector:onDialogHide',
							{
								isDashboardListEdited: wasChanged,
							},
						);
					},
				},
			});
		},
		askBeforeRemoval(event: BaseEvent, dashboardId: number, source: string): void
		{
			if (this.bypassDeselectHandler)
			{
				return;
			}

			if (
				this.$store.getters.isSaveEnabled
				&& this.$store.getters.shouldShowDeleteWarning(dashboardId)
			)
			{
				event.preventDefault();
				this.dialog.setAutoHide(false);
				this.$emit('onBeforeRemoveConfirmation', { dashboardId, source });
			}
		},
		deselect(dashboardId: number)
		{
			this.bypassDeselectHandler = true;
			this.dialog.getItem({ entityId: 'biconnector-superset-dashboard', id: dashboardId })?.deselect();
		},
		resetDialog()
		{
			this.dialog.setAutoHide(true);
			this.bypassDeselectHandler = false;
		},
	},
	emits: [
		'onBeforeRemoveConfirmation',
		'onDashboardsChange',
	],
	watch: {
		dashboards(newValue, oldValue)
		{
			const dialog: Dialog = this.dialog;
			for (const oldItem of oldValue)
			{
				if (!newValue.includes(oldItem))
				{
					dialog.getItem(['biconnector-superset-dashboard', oldItem.id])?.deselect();
				}
			}
		},
	},
	template: `
		<button
			type="button"
			class="ui-btn --air ui-btn-md ui-btn-icon-add ui-icon-set__scope --with-left-icon --style-tinted ui-btn-no-caps"
			:id="addButtonId"
			:aria-label="$Bitrix.Loc.getMessage('BI_GROUP_ADD_DASHBOARD')"
			@click="onAddDashboardClick"
			ref="addDashboardButton"
		>
			<span class="ui-btn-text">
				{{ $Bitrix.Loc.getMessage('BI_GROUP_ADD_DASHBOARD') }}
			</span>
		</button>
	`,
};
