import { Dom } from 'main.core';
import { TagSelector } from 'ui.entity-selector';
import type { TagSelectorOptions } from 'ui.entity-selector';

// @vue/component
export const SettingsSelector = {
	name: 'SettingsSelector',
	props: {
		values: {
			type: Array,
			required: true,
		},
		entitiesId: {
			type: String,
			required: true,
		},
		multiple: {
			type: Boolean,
			default: true,
		},
		disabled: {
			type: Boolean,
			default: false,
		},
		emptyTitle: {
			type: String,
			default: '',
		},
		emptySubtitle: {
			type: String,
			default: '',
		},
		describedBy: {
			type: String,
			default: null,
		},
		invalid: {
			type: Boolean,
			default: false,
		},
	},
	emits: [
		'change',
	],
	watch: {
		disabled: {
			handler(disabled: boolean): void
			{
				this.selector?.setLocked(disabled);
			},
			immediate: true,
		},
		describedBy(): void
		{
			this.updateValidityAttributes();
		},
		invalid(): void
		{
			this.updateValidityAttributes();
		},
	},
	created(): void
	{
		this.selector = this.createSelector();
	},
	mounted(): void
	{
		this.mountSelector();
		this.updateValidityAttributes();
	},
	beforeUnmount(): void
	{
		this.destroySelector();
	},
	methods: {
		createSelector(): TagSelector
		{
			const showEmptyState = this.emptyTitle && this.emptySubtitle;
			const emptyState = showEmptyState
				? {
					recentTabOptions: {
						visible: false,
					},
					searchTabOptions: {
						stub: true,
						stubOptions: {
							title: this.emptyTitle,
							subtitle: this.emptySubtitle,
						},
					},
					tabs: [{
						id: this.entitiesId,
						stub: true,
						stubOptions: {
							title: this.emptyTitle,
							subtitle: this.emptySubtitle,
						},
					}],
				}
				: {}
			;

			const tagSelectionOptions: TagSelectorOptions = {
				multiple: this.multiple,
				addButtonCaption: this.loc('BRCW_SETTINGS_CARD_INTEGRATION_SELECTOR_BTN'),
				showCreateButton: false,
				maxHeight: 40,
				dialogOptions: {
					context: 'bookingResourceIntersection',
					width: 290,
					height: 340,
					dropdownMode: true,
					compactView: true,
					enableSearch: true,
					cacheable: true,
					showAvatars: false,
					popupOptions: {
						targetContainer: this.$root.$el.querySelector('.resource-creation-wizard__wrapper'),
					},
					entities: [
						{
							id: this.entitiesId,
							dynamicLoad: true,
							dynamicSearch: true,
						},
					],
					preselectedItems: this.values.map((id) => ([this.entitiesId, id])),
					events: {
						'Item:onSelect': (event: BaseEvent) => {
							this.select(event.getData().item.id);
						},
						'Item:onDeselect': (event: BaseEvent) => {
							this.deselect(event.getData().item.id);
						},
						onLoad: () => {
							if (!showEmptyState)
							{
								return;
							}

							const tab = this.selector.dialog.tabs.get(this.entitiesId);
							if (tab?.dialog.items.size === 0)
							{
								tab.getStub()?.show();
							}
						},
					},
					...emptyState,
				},
			};

			return new TagSelector(tagSelectionOptions);
		},
		select(itemId: number): void
		{
			const itemsSet = new Set(this.values);
			itemsSet.add(itemId);

			this.$emit('change', [...itemsSet]);
		},
		deselect(itemId: number): void
		{
			this.$emit('change', this.values.filter((id) => id !== itemId));
		},
		mountSelector(): void
		{
			this.selector.renderTo(this.$refs.settingsSelector);

			if (this.disabled)
			{
				this.selector.setLocked(this.disabled);
			}
		},
		updateValidityAttributes(): void
		{
			// the wrapper is not focusable, so the attributes have to land on the selector's own controls
			const attributes = {
				'aria-describedby': this.describedBy,
				'aria-invalid': this.invalid ? 'true' : null,
			};

			Dom.attr(this.selector?.getTextBox(), attributes);
			Dom.attr(this.selector?.getAddButtonLink(), attributes);
		},
		destroySelector(): void
		{
			this.selector.getDialog().destroy();
			this.selector = null;
			this.$refs.settingsSelector.innerHTML = '';
		},
	},
	template: `
		<div
			ref="settingsSelector"
			class="resource-creation-wizard__integration-block-settings-selector"
		></div>
	`,
};
