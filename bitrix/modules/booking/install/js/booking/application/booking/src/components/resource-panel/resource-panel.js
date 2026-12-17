import { EventEmitter, type BaseEvent } from 'main.core.events';
import { mapGetters } from 'ui.vue3.vuex';

import { EventName, Model, ScrollDirection } from 'booking.const';

import { scrollFellShort } from '../../lib/scroll-sync/scroll-sync';

import { ResourceOrderDrag } from '../../lib/resource-order-drag/resource-order-drag';

import { Resource } from './resource/resource';
import { AddResourceButton } from './add-resource-button/add-resource-button';

import './resource-panel.css';

// --booking-animation-duration of the row transition (base-component.css) plus a frame
const resourceEnterTimeout = 250;

// @vue/component
export const ResourcePanel = {
	components: {
		Resource,
		AddResourceButton,
	},
	data(): Object
	{
		return {
			highlightedResourceId: null,
			announcement: '',
		};
	},
	computed: {
		...mapGetters({
			scroll: `${Model.Interface}/scroll`,
			resourcesIds: `${Model.Interface}/resourcesIds`,
			isEditingBookingMode: `${Model.Interface}/isEditingBookingMode`,
			gridMode: `${Model.Interface}/gridMode`,
			isWeekMode: `${Model.Interface}/isWeekMode`,
			isResourceDragging: `${Model.Interface}/isResourceDragging`,
			isFilterMode: `${Model.Filter}/isFilterMode`,
			isDeletingResourceFilterMode: `${Model.Filter}/isDeletingResourceFilterMode`,
		}),
		scrollProperty(): string
		{
			return this.isWeekMode ? ScrollDirection.Vertical : ScrollDirection.Horizontal;
		},
		inactiveScrollProperty(): string
		{
			return this.isWeekMode ? ScrollDirection.Horizontal : ScrollDirection.Vertical;
		},
		// a filtered or edit-mode list holds only a part of the resources, reordering it would drop
		// the personal order of everything left out
		isResourceOrderDraggable(): boolean
		{
			return !this.isEditingBookingMode && !this.isFilterMode && !this.isDeletingResourceFilterMode;
		},
	},
	watch: {
		scroll(value): void
		{
			const container = this.$refs.container;

			container[this.inactiveScrollProperty] = 0;
			container[this.scrollProperty] = value;

			if (scrollFellShort(container[this.scrollProperty], value))
			{
				this.handleScroll();
			}
		},
		resourcesIds(ids: number[]): void
		{
			if (this.highlightedResourceId !== null && !ids.includes(this.highlightedResourceId))
			{
				this.clearHighlight();
			}
		},
		isResourceOrderDraggable(): void
		{
			this.setupResourceOrderDrag();
		},
	},
	created(): void
	{
		this.resourceOrderDrag = null;
		this.enteringResources = new Map();
		this.enterTimers = new Set();
		this.isUnmounted = false;
	},
	mounted(): void
	{
		this.setupResourceOrderDrag();
		EventEmitter.subscribe(EventName.ResourceCreated, this.handleResourceCreated);
	},
	beforeUnmount(): void
	{
		this.destroyResourceOrderDrag();
		EventEmitter.unsubscribe(EventName.ResourceCreated, this.handleResourceCreated);

		this.isUnmounted = true;

		void this.$store.dispatch(`${Model.Interface}/stopScrollRide`);

		this.releaseEnteringResources();
	},
	methods: {
		handleScroll(): void
		{
			const scrollValue = this.$refs.container[this.scrollProperty];
			this.$store.dispatch('interface/setScroll', scrollValue);
		},
		async handleResourceCreated(event: BaseEvent): Promise<void>
		{
			const { id } = event.getData();

			void this.announceResource(id);

			if (!this.resourcesIds.includes(id) && !(await this.pinCreatedResource(id)))
			{
				return;
			}

			void this.revealResource(id);
		},
		async pinCreatedResource(resourceId: number): Promise<boolean>
		{
			const resource = this.$store.getters[`${Model.Resources}/getById`](resourceId);
			if (!this.isFilterMode || !resource?.isMain)
			{
				return false;
			}

			const pinned = this.$store.state[Model.Interface].pinnedResourceIds ?? [];

			await this.$store.dispatch(`${Model.Interface}/setPinnedResourceIds`, [...pinned, resourceId]);

			return true;
		},
		handleResourceEnter(element: HTMLElement): void
		{
			this.enteringResources.set(this.resourceIdOf(element), []);
		},
		handleResourceEntered(element: HTMLElement): void
		{
			this.releaseEnteringResource(this.resourceIdOf(element));
		},
		releaseEnteringResource(resourceId: number): void
		{
			const waiting = this.enteringResources.get(resourceId) ?? [];

			this.enteringResources.delete(resourceId);
			waiting.forEach((resolve) => resolve());
		},
		releaseEnteringResources(): void
		{
			[...this.enteringResources.keys()].forEach((resourceId: number) => {
				this.releaseEnteringResource(resourceId);
			});
		},
		resourceIdOf(element: HTMLElement): number
		{
			return Number(element.dataset.id);
		},
		whenResourceEntered(resourceId: number): Promise<void>
		{
			const waiting = this.enteringResources.get(resourceId);
			if (!waiting)
			{
				return Promise.resolve();
			}

			return new Promise((resolve) => {
				const timer = setTimeout(() => this.releaseEnteringResource(resourceId), resourceEnterTimeout);

				this.enterTimers.add(timer);

				waiting.push(() => {
					this.enterTimers.delete(timer);
					clearTimeout(timer);
					resolve();
				});
			});
		},
		async revealResource(resourceId: number): Promise<void>
		{
			await this.$nextTick();

			await this.whenResourceEntered(resourceId);

			if (this.isUnmounted)
			{
				return;
			}

			await this.$store.dispatch(`${Model.Interface}/scrollToResource`, resourceId);

			this.highlightedResourceId = resourceId;
		},
		clearHighlight(): void
		{
			this.highlightedResourceId = null;
		},
		async announceResource(resourceId: number): Promise<void>
		{
			const resource = this.$store.getters[`${Model.Resources}/getById`](resourceId);

			this.announcement = '';
			await this.$nextTick();

			this.announcement = this.loc('BOOKING_BOOKING_RESOURCE_CREATED_ANNOUNCEMENT', {
				'#NAME#': resource?.name ?? '',
			});
		},
		setupResourceOrderDrag(): void
		{
			this.destroyResourceOrderDrag();

			if (!this.isResourceOrderDraggable)
			{
				return;
			}

			this.resourceOrderDrag = new ResourceOrderDrag({
				store: this.$store,
				container: this.$refs.resources,
				scrollContainer: this.$refs.container,
			});
		},
		destroyResourceOrderDrag(): void
		{
			this.resourceOrderDrag?.destroy();
			this.resourceOrderDrag = null;
		},
	},
	template: `
		<div
			class="booking-booking__resource-panel"
			:class="{ '--dragging': isResourceDragging }"
			data-element="booking-resource-panel"
			data-testid="booking-resource-panel"
			ref="container"
			@scroll="handleScroll"
		>
			<div
				class="booking-booking__resource-panel_resources"
				data-element="booking-resource-panel-resources"
				ref="resources"
			>
				<TransitionGroup
					name="booking-transition-resource"
					type="transition"
					@before-enter="handleResourceEnter"
					@after-enter="handleResourceEntered"
					@enter-cancelled="handleResourceEntered"
				>
					<template v-for="resourceId of resourcesIds" :key="resourceId">
						<Resource
							:resourceId="resourceId"
							:withScale="!isWeekMode"
							:isOrderDraggable="isResourceOrderDraggable"
							:highlighted="resourceId === highlightedResourceId"
							@highlightEnd="clearHighlight"
						/>
					</template>
				</TransitionGroup>
			</div>
			<AddResourceButton v-if="!isEditingBookingMode"/>
			<div
				class="booking-booking__resource-panel_announcer"
				data-testid="booking-resource-panel-announcer"
				role="status"
				aria-live="polite"
				aria-atomic="true"
			>{{ announcement }}</div>
		</div>
	`,
};
