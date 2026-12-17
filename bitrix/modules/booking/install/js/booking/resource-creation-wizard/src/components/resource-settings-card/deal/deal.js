import { Text } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { createNamespacedHelpers } from 'ui.vue3.vuex';
import { CRM } from 'ui.icon-set.api.vue';
import { Dialog, type ItemOptions } from 'ui.entity-selector';
import 'ui.icon-set.crm';

import { Model } from 'booking.const';
import { Switcher } from 'booking.component.switcher';
import { UiErrorMessage } from 'booking.component.ui-error-message';
import { dealCategoryFeature, type DealCategory } from 'booking.feature.deal-category';

import { TitleLayout } from '../title-layout/title-layout';

import './deal.css';

const { mapGetters: mapResourceGetters, mapActions } = createNamespacedHelpers(Model.ResourceCreationWizard);

// A local entity without a provider: the categories are already loaded, so the dialog asks the server for nothing.
const categoryEntityId = 'booking-deal-category';
// The dropdown mode hides the label of this tab, so the list is drawn without a column of tabs.
const categoryTabId = 'recents';

// @vue/component
export const Deal = {
	name: 'ResourceSettingsCardDeal',
	components: {
		Switcher,
		TitleLayout,
		UiErrorMessage,
	},
	setup(): Object
	{
		return {
			titleIconType: CRM.DEAL,
		};
	},
	data(): Object
	{
		return {
			isLoaded: false,
			crmAvailable: false,
			categories: [],
			defaultCategoryId: 0,
			currentCategoryMissing: false,
			isDialogShown: false,
			labelId: `booking-rcw-deal-category-label-${Text.getRandom(4)}`,
			valueId: `booking-rcw-deal-category-value-${Text.getRandom(4)}`,
		};
	},
	computed: {
		...mapResourceGetters({
			resource: 'getResource',
		}),
		title(): string
		{
			return this.loc('BRCW_SETTINGS_CARD_INTEGRATION_DEAL_TITLE');
		},
		isEnabled: {
			get(): boolean
			{
				return this.resource.isDealCreationEnabled ?? true;
			},
			set(isDealCreationEnabled: boolean): void
			{
				this.updateResource({ isDealCreationEnabled });
			},
		},
		categoryId(): number | null
		{
			return this.resource.dealCategoryId ?? null;
		},
		// A saved category stays on the list even when the user may not add deals to it,
		// otherwise opening the wizard would silently drop it (AC-004).
		availableCategories(): DealCategory[]
		{
			return this.categories.filter(
				(category: DealCategory) => category.canAdd || category.id === this.categoryId,
			);
		},
		selectedCategory(): DealCategory | null
		{
			const id = this.categoryId ?? this.defaultCategoryId;

			return this.categories.find((category: DealCategory) => category.id === id) ?? null;
		},
		categoryTitle(): string
		{
			if (!this.selectedCategory)
			{
				return '';
			}

			return this.selectedCategory.name ?? this.loc('BRCW_SETTINGS_CARD_INTEGRATION_DEAL_SETTING_CATEGORY_HIDDEN');
		},
		// Only a category the user may add deals to can be picked (AC-003); the saved one stays in
		// the field even without that right (AC-004), which is why the two lists differ.
		selectableCategories(): DealCategory[]
		{
			return this.categories.filter((category: DealCategory) => category.canAdd);
		},
		hasCategories(): boolean
		{
			return this.availableCategories.length > 0;
		},
		isVisible(): boolean
		{
			return this.isLoaded && this.crmAvailable;
		},
	},
	watch: {
		selectableCategories(): void
		{
			this.destroyDialog();
		},
	},
	async created(): Promise<void>
	{
		this.dialog = null;
		await this.loadCategories();
	},
	beforeUnmount(): void
	{
		this.destroyDialog();
	},
	methods: {
		...mapActions(['updateResource']),
		async loadCategories(): Promise<void>
		{
			const list = await dealCategoryFeature.getList(this.categoryId);

			this.crmAvailable = list.crmAvailable;
			this.categories = list.categories;
			this.defaultCategoryId = list.defaultCategoryId;
			this.currentCategoryMissing = list.currentCategoryMissing;
			this.isLoaded = true;
		},
		toggleEnabled(): void
		{
			this.isEnabled = !this.isEnabled;
		},
		updateCategoryId(dealCategoryId: number): void
		{
			this.updateResource({ dealCategoryId });
			this.currentCategoryMissing = false;
		},
		showDialog(): void
		{
			if (this.isDialogShown)
			{
				this.dialog?.hide();

				return;
			}

			if (this.selectableCategories.length === 0)
			{
				return;
			}

			this.dialog ??= this.createDialog();
			this.dialog.setTargetNode(this.$refs.categoryField);
			this.markSelectedCategory();
			this.dialog.show();
			this.isDialogShown = true;
		},
		createDialog(): Dialog
		{
			return new Dialog({
				targetNode: this.$refs.categoryField,
				width: 290,
				height: 340,
				multiple: false,
				dropdownMode: true,
				compactView: true,
				enableSearch: true,
				cacheable: true,
				showAvatars: false,
				ariaLabel: this.loc('BRCW_SETTINGS_CARD_INTEGRATION_DEAL_SETTING_CATEGORY_TITLE'),
				// A click on the field itself toggles the dialog instead of closing and reopening it at once.
				autoHideHandler: (event: MouseEvent): boolean => !this.$refs.categoryField?.contains(event.target),
				popupOptions: {
					targetContainer: this.$root.$el?.querySelector('.resource-creation-wizard__wrapper'),
				},
				entities: [{
					id: categoryEntityId,
					dynamicLoad: false,
					dynamicSearch: false,
				}],
				items: this.selectableCategories.map((category: DealCategory): ItemOptions => ({
					id: category.id,
					entityId: categoryEntityId,
					tabs: categoryTabId,
					title: category.name ?? this.loc('BRCW_SETTINGS_CARD_INTEGRATION_DEAL_SETTING_CATEGORY_HIDDEN'),
				})),
				events: {
					'Item:onSelect': (event: BaseEvent) => {
						this.updateCategoryId(event.getData().item.getId());
					},
					'Item:onBeforeDeselect': this.handleBeforeDeselect,
					onHide: () => {
						this.isDialogShown = false;
					},
				},
			});
		},
		// A click on the marked category confirms it instead of leaving the field without a choice:
		// a new resource shows the default category before anything is written into it.
		// The dialog deselects on its own too, while another item gets selected, and passes no node then.
		handleBeforeDeselect(event: BaseEvent): void
		{
			const { item, node } = event.getData();
			if (!node)
			{
				return;
			}

			event.preventDefault();
			this.updateCategoryId(item.getId());
			this.dialog.hide();
		},
		markSelectedCategory(): void
		{
			const item = this.dialog.getItem([categoryEntityId, this.selectedCategory?.id]);
			if (item)
			{
				item.select({ emitEvents: false });
			}
			else
			{
				this.dialog.deselectAll();
			}
		},
		destroyDialog(): void
		{
			this.dialog?.destroy();
			this.dialog = null;
			this.isDialogShown = false;
		},
	},
	template: `
		<div
			v-if="isVisible"
			class="ui-form resource-creation-wizard__form-settings booking--rcw--deal"
			data-id="brcw-resource-settings-deal"
		>
			<div class="resource-creation-wizard__form-settings-header-row">
				<TitleLayout
					:title="title"
					:iconType="titleIconType"
				/>
				<Switcher
					data-id="resource-creation-wizard__form-settings-switcher-deal"
					:hiddenText="true"
					:accessible="true"
					:ariaLabel="title"
					:model-value="isEnabled"
					@toggle="toggleEnabled"
				/>
			</div>
			<div class="resource-creation-wizard__form-settings-text">
				{{ loc('BRCW_SETTINGS_CARD_INTEGRATION_DEAL_TEXT') }}
			</div>
			<div v-if="isEnabled" class="booking--rcw--deal-category">
				<div class="ui-form-label">
					<div :id="labelId" class="ui-ctl-label-text">
						{{ loc('BRCW_SETTINGS_CARD_INTEGRATION_DEAL_SETTING_CATEGORY_TITLE') }}
					</div>
				</div>
				<div
					v-if="hasCategories"
					ref="categoryField"
					class="ui-ctl ui-ctl-after-icon ui-ctl-dropdown ui-ctl-w100"
					data-id="brcw-settings-deal-category-selector"
					role="button"
					tabindex="0"
					aria-haspopup="dialog"
					:aria-expanded="isDialogShown"
					:aria-labelledby="labelId + ' ' + valueId"
					@click="showDialog"
					@keydown.enter.prevent="showDialog"
					@keydown.space.prevent="showDialog"
				>
					<div :id="valueId" class="ui-ctl-element">{{ categoryTitle }}</div>
					<div class="ui-ctl-after ui-ctl-icon-angle"></div>
				</div>
				<div
					v-else
					class="booking--rcw--deal-empty"
					data-id="brcw-settings-deal-category-empty"
				>
					{{ loc('BRCW_SETTINGS_CARD_INTEGRATION_DEAL_SETTING_CATEGORY_EMPTY') }}
				</div>
				<div v-if="hasCategories" class="booking--rcw--deal-hint">
					{{ loc('BRCW_SETTINGS_CARD_INTEGRATION_DEAL_SETTING_CATEGORY_TEXT') }}
				</div>
				<UiErrorMessage
					v-if="currentCategoryMissing"
					:message="loc('BRCW_SETTINGS_CARD_INTEGRATION_DEAL_SETTING_CATEGORY_ERROR_MESSAGE')"
				/>
			</div>
		</div>
	`,
};
