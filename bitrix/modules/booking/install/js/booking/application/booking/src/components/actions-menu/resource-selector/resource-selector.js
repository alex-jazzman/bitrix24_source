import { ahaMoments } from 'booking.lib.aha-moments';
import { Dom, Event, Runtime, Type } from 'main.core';
import { mapGetters } from 'ui.vue3.vuex';
import { BIcon as Icon, Outline } from 'ui.icon-set.api.vue';
import { Dialog, type ItemOptions } from 'ui.entity-selector';

import { AhaMoment, EntitySelectorEntity, EntitySelectorTab, HelpDesk, Limit, Model } from 'booking.const';
import { resourceDialogFeature } from 'booking.feature.resource-dialog';
import { hideResources } from 'booking.lib.resources';
import {
	formatUnavailableFrom,
	formatUnavailableUntil,
	resourceUnavailability,
} from 'booking.lib.resource-unavailability';
import { resourcesDateCache } from 'booking.lib.resources-date-cache';
import type { ResourceModel } from 'booking.model.resources';
import type { ResourceTypeModel } from 'booking.model.resource-types';

import { ContentHeader } from './dialog-header/content-header';
import { DialogHeader } from './dialog-header/dialog-header';
import { ContentFooter } from './dialog-footer/content-footer';
import { DialogFooter } from './dialog-footer/dialog-footer';
import { ResourceWorkload } from '../../resource-panel/resource/resource-workload/resource-workload';

import './resource-selector.css';

// @vue/component
export const ResourceSelector = {
	name: 'ResourceSelector',
	components: {
		DialogHeader,
		DialogFooter,
		ResourceWorkload,
		Icon,
	},
	setup(): Object
	{
		return {
			Outline,
		};
	},
	data(): Object
	{
		return {
			dialogFilled: false,
			query: '',
			selectedTypes: {},
		};
	},
	created(): void
	{
		this.saveItemsDebounce = Runtime.debounce(this.saveItems, 10, this);
		this.workloadRefs = {};
	},
	computed: {
		...mapGetters({
			selectedDateTs: `${Model.Interface}/selectedDateTs`,
			timezone: `${Model.Interface}/timezone`,
			favoritesIds: `${Model.Favorites}/get`,
			resources: `${Model.Resources}/get`,
			isFilterMode: `${Model.Filter}/isFilterMode`,
			isEditingBookingMode: `${Model.Interface}/isEditingBookingMode`,
			isLoaded: `${Model.Interface}/isLoaded`,
			isWeekMode: `${Model.Interface}/isWeekMode`,
			mainResources: `${Model.MainResources}/resources`,
			resourceTypes: `${Model.ResourceTypes}/get`,
		}),
		mainResourceIds(): Set<number>
		{
			return new Set(this.mainResources);
		},
		isDefaultState(): boolean
		{
			return this.mainResourceIds.size === this.favoritesIds.length
				&& this.favoritesIds.every((id: number) => this.mainResourceIds.has(id));
		},
		visibleResourceTypes(): number[]
		{
			return this.resourceTypes
				.filter((item) => item.resourcesCnt > 0)
				.map(({ id }) => id);
		},
	},
	watch: {
		favoritesIds(): void
		{
			this.updateItems();
		},
		resources: {
			handler(resources: ResourceModel[]): void
			{
				setTimeout(() => this.addItems(resources));
				resourceDialogFeature.clearMainResourcesCache();
			},
			deep: true,
		},
		selectedTypes: {
			handler(): void
			{
				void this.updateItemsByType();
			},
			deep: true,
		},
		isLoaded(): void
		{
			this.tryShowAhaMoment();
		},
	},
	mounted(): void
	{
		this.dialog = new Dialog({
			context: 'BOOKING',
			targetNode: this.$refs.button,
			width: 340,
			height: Math.min(window.innerHeight - 280, 600),
			offsetLeft: 4,
			dropdownMode: true,
			preselectedItems: this.favoritesIds.map((resourceId) => [EntitySelectorEntity.Resource, resourceId]),
			items: this.resources.map((resource) => this.getItemOptions(resource)),
			entities: [
				{
					id: EntitySelectorEntity.Resource,
				},
			],
			events: {
				onShow: this.onShow,
				'Item:onSelect': this.saveItemsDebounce,
				'Item:onDeselect': this.saveItemsDebounce,
			},
			header: ContentHeader,
			headerOptions: {
				content: this.$refs.dialogHeader.$el,
			},
			footer: ContentFooter,
			footerOptions: {
				content: this.$refs.dialogFooter.$el,
			},
		});

		Event.bind(this.dialog.getRecentTab().getContainer(), 'scroll', this.loadOnScroll);
		Event.EventEmitter.subscribe('BX.Main.Popup:onAfterClose', this.tryShowAhaMoment);
		Event.EventEmitter.subscribe('BX.Main.Popup:onDestroy', this.tryShowAhaMoment);
	},
	methods: {
		showDialog(): void
		{
			this.updateItems();
			void this.loadMainResources();

			this.dialog.show();
		},
		async onShow(): Promise<void>
		{
			if (this.dialogFilled)
			{
				void this.loadOnScroll();

				return;
			}

			this.dialogFilled = true;

			await resourceDialogFeature.fillDialog(this.selectedDateTs / 1000);
		},
		async loadOnScroll(): Promise<void>
		{
			const container = this.dialog.getRecentTab().getContainer();
			const scrollTop = container.scrollTop;
			const maxScroll = container.scrollHeight - container.offsetHeight;

			if (scrollTop + 10 >= maxScroll)
			{
				const loadedResourcesIds = resourcesDateCache.getIdsByDateTs(this.selectedDateTs / 1000);
				const activeResources = this.resources.filter((resource: ResourceModel) => !resource.isDeleted);
				const resourcesIds = activeResources.map((resource: ResourceModel) => resource.id);
				const idsToLoad = resourcesIds
					.filter((id: number) => !loadedResourcesIds.includes(id))
					.slice(0, Limit.ResourcesDialog)
				;

				await resourceDialogFeature.loadByIds(idsToLoad, this.selectedDateTs / 1000);

				this.updateItems();
			}
		},
		async loadMainResources(): Promise<void>
		{
			await resourceDialogFeature.getMainResources();
		},
		updateItems(): void
		{
			this.dialog.getItems().forEach((item: Item) => {
				const id = item.getId();
				const workload = this.workloadRefs[id];
				const isHidden = this.isItemHidden(id);
				const isSelected = this.isItemSelected(id);

				item.getNodes().forEach((node) => {
					const avatarContainer = node.getAvatarContainer();
					Dom.style(avatarContainer, 'width', 'max-content');
					Dom.style(avatarContainer, 'height', 'max-content');
					Dom.append(workload, avatarContainer);
				});

				item.setHidden(isHidden);

				// silent: this only mirrors the store into the dialog, and Item:onSelect /
				// Item:onDeselect mean "the user has just picked", which saveItems answers by
				// sending the composition of the dialog to the server
				if (!item.isSelected() && isSelected)
				{
					item.select({ emitEvents: false });
				}

				if (item.isSelected() && !isSelected)
				{
					item.deselect({ emitEvents: false });
				}
			});
		},
		saveItems(): void
		{
			void hideResources(this.dialog.getSelectedItems().map((item) => item.id));
		},
		addItems(resources: ResourceModel[]): void
		{
			const itemsOptions: { [id: number]: ItemOptions } = resources.reduce((acc, resource: ResourceModel) => ({
				...acc,
				[resource.id]: this.getItemOptions(resource),
			}), {});

			Object.values(itemsOptions).forEach((itemOptions: ItemOptions) => this.dialog.addItem(itemOptions));

			const itemsIds = this.dialog.getItems().map((item: Item) => item.getId())
				.filter((id: number) => itemsOptions[id])
			;

			this.dialog.removeItems();
			itemsIds.forEach((id: number) => this.dialog.addItem(itemsOptions[id]));

			// I don't know why, but tab is being removed after this.dialog.removeItems();
			const tab = this.dialog.getActiveTab();
			if (tab)
			{
				tab.getContainer().append(tab.getRootNode().getChildrenContainer());
				tab.render();
			}

			this.updateItems();

			if (Type.isStringFilled(this.query))
			{
				void this.search(this.query);
			}
		},
		getItemOptions(resource: ResourceModel): ItemOptions
		{
			return {
				id: resource.id,
				entityId: EntitySelectorEntity.Resource,
				title: resource.name,
				subtitle: this.getResourceSubtitle(resource),
				avatarOptions: {
					bgImage: 'none',
					borderRadius: '0',
				},
				tabs: EntitySelectorTab.Recent,
				selected: this.isItemSelected(resource.id),
				hidden: this.isItemHidden(resource.id),
				nodeAttributes: {
					'data-id': resource.id,
					'data-element': 'booking-select-resources-dialog-item',
				},
			};
		},
		getResourceSubtitle(resource: ResourceModel): string
		{
			const nowTs = Date.now();

			if (resourceUnavailability.isUnavailableNow(resource, nowTs))
			{
				return this.loc('BOOKING_BOOKING_RESOURCE_UNAVAILABLE_UNTIL', {
					'#DATE_TIME#': formatUnavailableUntil(resource, this.timezone),
				});
			}

			if (resourceUnavailability.isUnavailabilityScheduled(resource, nowTs))
			{
				return this.loc('BOOKING_BOOKING_RESOURCE_UNAVAILABLE_FROM', {
					'#DATE_TIME#': formatUnavailableFrom(resource, this.timezone),
				});
			}

			return this.getResourceType(resource.typeId).name;
		},
		isItemSelected(id: number): boolean
		{
			return this.favoritesIds.includes(id);
		},
		isItemHidden(id: number): boolean
		{
			const loadedResourcesIds = resourcesDateCache.getIdsByDateTs(this.selectedDateTs / 1000);
			const resource = this.getResource(id);

			const visible = loadedResourcesIds.includes(id)
				&& resource
				&& !resource.isDeleted
				&& this.selectedTypes[resource.typeId]
			;

			return !visible;
		},
		getResource(id: number): ResourceModel
		{
			return this.$store.getters['resources/getById'](id);
		},
		getResourceType(id: number): ResourceTypeModel
		{
			return this.$store.getters['resourceTypes/getById'](id);
		},
		async search(query: string): Promise<void>
		{
			this.query = query;

			this.dialog.search(this.query);
			this.updateItems();
			this.dialog.getSearchTab().getStub().hide();
			this.dialog.getSearchTab().getSearchLoader().show();

			await resourceDialogFeature.doSearch(this.query, this.selectedDateTs / 1000, this.visibleResourceTypes);

			this.dialog.search(this.query);
			this.updateItems();
			this.dialog.getSearchTab().getSearchLoader().hide();
			if (this.dialog.getSearchTab().isEmptyResult())
			{
				this.dialog.getSearchTab().getStub().show();
			}
		},
		startResize(): void
		{
			this.dialog.freeze();
		},
		endResize(): void
		{
			setTimeout(() => this.dialog.unfreeze());
		},
		selectAll(): void
		{
			this.dialog.getItems().forEach((item: Item) => {
				if (!item.isHidden())
				{
					item.select();
				}
			});
		},
		deselectAll(): void
		{
			this.dialog.getItems().forEach((item: Item) => {
				if (!item.isHidden())
				{
					item.deselect();
				}
			});
		},
		setWorkloadRef(element: HTMLElement, id: number): void
		{
			this.workloadRefs[id] = element;
		},
		tryShowAhaMoment(): void
		{
			if (ahaMoments.shouldShow(AhaMoment.SelectResources))
			{
				Event.EventEmitter.unsubscribe('BX.Main.Popup:onAfterClose', this.tryShowAhaMoment);
				Event.EventEmitter.unsubscribe('BX.Main.Popup:onDestroy', this.tryShowAhaMoment);
				void this.showAhaMoment();
			}
		},
		async showAhaMoment(): Promise<void>
		{
			await ahaMoments.show({
				id: 'booking-select-resources',
				title: this.loc('BOOKING_AHA_SELECT_RESOURCES_TITLE_MSGVER_1'),
				text: this.loc('BOOKING_AHA_SELECT_RESOURCES_TEXT_MSGVER_1'),
				article: {
					...HelpDesk.AhaSelectResources,
					title: this.loc('BOOKING_AHA_ARTICLE_LINK_TITLE'),
				},
				target: this.$refs.button,
				isPulsarTransparent: true,
			});

			ahaMoments.setShown(AhaMoment.SelectResources);
		},
		reset(): void
		{
			const mainResourceIds: Set<number> = this.mainResourceIds;

			this.dialog.getItems().forEach((item: Item) => {
				if (mainResourceIds.has(item.id))
				{
					item.select();
				}
				else
				{
					item.deselect();
				}
			});
		},
		getSelectedTypes(): number[]
		{
			return this.visibleResourceTypes.filter((id) => this.selectedTypes[id]);
		},
		async updateItemsByType(): Promise<void>
		{
			if (
				this.query
				|| this.visibleResourceTypes.every((id) => this.selectedTypes[id])
				|| this.visibleResourceTypes.every((id) => !this.selectedTypes[id])
			)
			{
				this.updateItems();

				return;
			}

			await resourceDialogFeature.doSearch(this.query, this.selectedDateTs / 1000, this.getSelectedTypes());

			this.updateItems();
			this.dialog.getSearchTab().getSearchLoader().hide();
			if (this.dialog.getSearchTab().isEmptyResult())
			{
				this.dialog.getSearchTab().getStub().show();
			}
		},
	},
	template: `
		<div 
			class="booking-booking__resource-selector"
			:class="{'--disabled': isFilterMode}"
			data-element="booking-select-resources"
			ref="button"
			@click="showDialog"
		>
			<Icon :name="Outline.FILTER_FUNNEL"/>
			<template v-if="isWeekMode">
				<div class="booking-booking__resource-selector_divider"></div>
				<div class="booking-booking__resource-selector_title">
					{{ loc('BOOKING_RESOURCE_SELECTOR_BUTTON_LABEL') }}
				</div>
			</template>
		</div>
		<DialogHeader
			ref="dialogHeader"
			v-model="selectedTypes"
			@search="search"
			@startResize="startResize"
			@endResize="endResize"
			@selectAll="selectAll"
			@deselectAll="deselectAll"
		/>
		<DialogFooter
			v-show="dialogFilled && !isDefaultState"
			ref="dialogFooter"
			@reset="reset"
		/>
		<div class="booking-booking__resource-selector_workload-container">
			<template v-for="resource of resources">
				<span class="booking-booking__resource-selector_workload" :ref="(el) => setWorkloadRef(el, resource.id)">
					<ResourceWorkload :resourceId="resource.id"/>
				</span>
			</template>
		</div>
	`,
};
