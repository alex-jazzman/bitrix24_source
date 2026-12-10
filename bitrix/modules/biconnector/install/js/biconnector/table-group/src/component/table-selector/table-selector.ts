import type { BaseEvent } from 'main.core.events';
import { Dialog, type Item } from 'ui.entity-selector';
import type { BitrixVueComponentProps } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonIcon, ButtonSize } from 'ui.vue3.components.button';

// The tables of BI Builder come from the provider the row rules share.
const TABLE_ENTITY_ID = 'biconnector-table';
const DIALOG_HEIGHT = 370;
const ADD_BUTTON_ID = 'biconnector-table-group-add-table';
// The gap the dialog keeps under its button and above the bottom edge of the screen.
const SCREEN_MARGIN = 16;
const MIN_DIALOG_HEIGHT = 120;

/**
 * The dialog opens under its button and is never moved above it, so on a low or zoomed screen its height is
 * the room left below the button.
 */
export function fitDialogHeight(targetNode: HTMLElement, maxHeight: number): number
{
	const room = window.innerHeight - targetNode.getBoundingClientRect().bottom - SCREEN_MARGIN * 2;

	return Math.max(Math.min(maxHeight, Math.floor(room)), Math.min(maxHeight, MIN_DIALOG_HEIGHT));
}

export const TableSelector: BitrixVueComponentProps = {
	name: 'BIConnectorTableGroupTableSelector',
	components: {
		UiButton,
	},
	emits: [
		'onTablesChange',
		'onTableDeselect',
	],
	setup(): Object
	{
		return { AirButtonStyle, ButtonIcon, ButtonSize, addButtonId: ADD_BUTTON_ID };
	},
	data(): Object
	{
		return {
			bypassDeselectHandler: false,
		};
	},
	created(): void
	{
		// The dialog must stay out of the reactive state: its private fields break through Vue's proxy.
		this.dialog = null;
	},
	mounted(): void
	{
		this.initDialog();
	},
	beforeUnmount(): void
	{
		this.dialog?.destroy();
		this.dialog = null;
	},
	methods: {
		initDialog(): void
		{
			this.dialog = new Dialog({
				id: 'biconnector-table-group-selector',
				targetNode: this.$refs.addTableButton,
				width: 400,
				height: DIALOG_HEIGHT,
				dropdownMode: true,
				popupOptions: {
					ariaLabelledBy: ADD_BUTTON_ID,
					className: 'biconnector-table-group-selector-dialog',
					events: {
						// Read once the popup is hidden: till then a late focus of its search may still land in it.
						onAfterClose: (): void => this.returnFocusFromDialog(),
					},
				},
				enableSearch: true,
				entities: [
					{
						id: TABLE_ENTITY_ID,
						dynamicLoad: true,
						dynamicSearch: true,
					},
				],
				preselectedItems: this.$store.getters.groupTableCodes.map((code: string) => [TABLE_ENTITY_ID, code]),
				events: {
					'Item:onSelect': (event: BaseEvent): void => {
						const item: Item = event.getData().item;
						this.$store.commit('addTable', item.getId());
						this.$emit('onTablesChange');
					},
					'Item:onDeselect': (event: BaseEvent): void => {
						if (this.bypassDeselectHandler)
						{
							return;
						}

						const item: Item = event.getData().item;
						this.$store.commit('removeTable', item.getId());
						this.$emit('onTableDeselect', { code: item.getId() });
						this.$emit('onTablesChange');
					},
				},
			});
		},
		handleAddClick(): void
		{
			void this.dialog.setHeight(fitDialogHeight(this.$refs.addTableButton, DIALOG_HEIGHT));
			this.dialog.show();
		},
		isDialogOpen(): boolean
		{
			return this.dialog?.isOpen() ?? false;
		},
		/**
		 * The dialog has no trap of its own: closed by Esc, it leaves the focus in its hidden search, so the focus
		 * goes back to the button it was opened from. A click outside has put the focus where it landed already.
		 */
		returnFocusFromDialog(): void
		{
			if (this.dialog === null)
			{
				return;
			}

			const active: Element | null = document.activeElement;
			const container: HTMLElement = this.dialog.getPopup().getPopupContainer();
			if (active === null || active === document.body || container.contains(active))
			{
				this.focusAddButton();
			}
		},
		focusAddButton(): void
		{
			this.$refs.addButton?.button?.getContainer()?.focus({ preventScroll: true });
		},
		deselect(tableCode: string): void
		{
			// The row of the list has removed the table already: the dialog only drops its mark.
			this.bypassDeselectHandler = true;
			this.dialog?.getItem({ entityId: TABLE_ENTITY_ID, id: tableCode })?.deselect();
			this.bypassDeselectHandler = false;

			// Till its first load ends the dialog has no item to drop the mark from: it marks the preselected
			// items once the load answers, so the table leaves them as well.
			this.dialog?.setPreselectedItems(
				this.dialog.getPreselectedItems().filter(([entityId, id]: [string, string | number]): boolean => {
					return entityId !== TABLE_ENTITY_ID || String(id) !== tableCode;
				}),
			);
		},
	},
	// language=Vue
	template: `
		<div class="biconnector-table-group__add-table" ref="addTableButton">
			<UiButton
				:id="addButtonId"
				ref="addButton"
				:text="$Bitrix.Loc.getMessage('BI_TABLE_GROUP_ADD_TABLE')"
				:size="ButtonSize.MEDIUM"
				:style="AirButtonStyle.TINTED"
				:leftIcon="ButtonIcon.ADD"
				@click="handleAddClick"
			/>
		</div>
	`,
};
