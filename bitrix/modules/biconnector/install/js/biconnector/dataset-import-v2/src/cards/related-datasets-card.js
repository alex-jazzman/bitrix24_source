import { Loc } from 'main.core';
import { Menu } from 'main.popup';
import { mapGetters } from 'ui.vue3.vuex';
import { CollapsibleCard } from '../card/collapsible-card';
import { isFocusTarget, makeRestoreFocus } from '../lib/focus-return';

export const RelatedDatasetsCard = {
	components: { CollapsibleCard },
	inject: ['appParams'],
	data()
	{
		return {
			titleMessage: Loc.getMessage('DATASET_IMPORT_V2_CARD_RELATED_TITLE'),
			createLabel: Loc.getMessage('DATASET_IMPORT_V2_CARD_RELATED_CREATE'),
			emptyMessage: Loc.getMessage('DATASET_IMPORT_V2_CARD_RELATED_EMPTY'),
			isCreateMenuOpen: false,
		};
	},
	computed:
	{
		...mapGetters(['datasetProperties', 'connectionProperties', 'hasPreview']),
		isSupersetReady()
		{
			return Boolean(this.appParams?.isSupersetReady);
		},
		items()
		{
			return this.datasetProperties?.externalDatasets ?? [];
		},
		hasItems()
		{
			return this.items.length > 0;
		},
		createPhysicalDatasetUrl()
		{
			return this.connectionProperties?.createPhysicalDatasetUrl
				?? this.datasetProperties?.createPhysicalDatasetUrl
				?? '';
		},
		createVirtualDatasetUrl()
		{
			return this.connectionProperties?.createVirtualDatasetUrl
				?? this.datasetProperties?.createVirtualDatasetUrl
				?? '';
		},
		canCreate()
		{
			return this.isSupersetReady && Boolean(this.createPhysicalDatasetUrl || this.createVirtualDatasetUrl);
		},
		isVisible()
		{
			return this.hasItems || this.canCreate;
		},
	},
	beforeUnmount()
	{
		this.createMenu?.destroy?.();
	},
	methods:
	{
		datasetLabel(item)
		{
			return item.table_name ?? item.name ?? '';
		},
		datasetUrl(item)
		{
			return item.url ?? '';
		},
		onCreateClick(event)
		{
			if (this.createMenu)
			{
				this.createMenu.toggle();

				return;
			}

			const items = [];
			if (this.createPhysicalDatasetUrl)
			{
				items.push({
					text: Loc.getMessage('DATASET_IMPORT_V2_CARD_RELATED_CREATE_PHYSICAL'),
					onclick: () => {
						window.open(this.createPhysicalDatasetUrl, '_blank')?.focus();
						this.createMenu.close();
					},
				});
			}
			if (this.createVirtualDatasetUrl)
			{
				items.push({
					text: Loc.getMessage('DATASET_IMPORT_V2_CARD_RELATED_CREATE_VIRTUAL'),
					onclick: () => {
						window.open(this.createVirtualDatasetUrl, '_blank')?.focus();
						this.createMenu.close();
					},
				});
			}

			const opener = this.$refs.createButton ?? event.currentTarget;
			const getMenuContainer = () => this.createMenu?.getPopupWindow().getPopupContainer() ?? null;
			const restoreToOpener = makeRestoreFocus(opener, () => opener, getMenuContainer);
			this.createMenu = new Menu({
				bindElement: event.currentTarget,
				items,
				focusTrap: {
					initialFocus: () => this.createMenu?.getNavigation().focusFirst()?.getContainer() ?? null,
					restoreFocus: () => {
						// A mouse click outside the menu keeps the focus where it landed.
						const active = document.activeElement;
						const container = getMenuContainer();
						if (isFocusTarget(active) && container !== null && !container.contains(active))
						{
							return active;
						}

						return restoreToOpener();
					},
				},
				events: {
					onShow: () => {
						this.isCreateMenuOpen = true;
					},
					onClose: () => {
						this.isCreateMenuOpen = false;
						this.returnFocusFromOpeningMenu(getMenuContainer(), restoreToOpener);
					},
				},
			});
			this.createMenu.show();
		},
		/**
		 * The menu turns its focus trap on only when the opening animation ends: closed before that
		 * (Esc or a chosen item right after Enter), it gives the focus back to nobody.
		 */
		returnFocusFromOpeningMenu(container, restoreToOpener)
		{
			if (this.createMenu?.getFocusTrap()?.isActive() || container === null)
			{
				return;
			}

			if (container.contains(document.activeElement))
			{
				restoreToOpener()?.focus();
			}
		},
	},
	// language=Vue
	template: `
		<CollapsibleCard
			v-if="isVisible"
			id="related-datasets"
			:title="titleMessage"
			icon-class="--o-links-list"
			:disabled="!hasPreview"
		>
			<template #header-extra>
				<button
					v-if="canCreate"
					ref="createButton"
					type="button"
					class="biconnector-dataset-import-v2-card__header-link ui-typography-text-sm"
					aria-haspopup="menu"
					:aria-expanded="isCreateMenuOpen ? 'true' : 'false'"
					@click="onCreateClick"
				>
					<span
						class="biconnector-dataset-import-v2-card__header-link-icon ui-icon-set --plus-20"
						aria-hidden="true"
					></span>
					<span class="biconnector-dataset-import-v2-card__header-link-text">{{ createLabel }}</span>
				</button>
			</template>
			<div v-if="hasItems" class="biconnector-dataset-import-v2-related__list">
				<a
					v-for="(item, index) in items"
					:key="item.id || index"
					class="biconnector-dataset-import-v2-related__chip"
					:href="datasetUrl(item) || null"
					:target="datasetUrl(item) ? '_blank' : null"
				>{{ datasetLabel(item) }}</a>
			</div>
			<div v-else class="biconnector-dataset-import-v2-related__empty">
				{{ emptyMessage }}
			</div>
		</CollapsibleCard>
	`,
};
