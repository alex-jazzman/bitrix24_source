import { Dom, Event, Type } from 'main.core';
import { mapGetters } from 'ui.vue3.vuex';

import { BusySlot as BusySlotType, Model } from 'booking.const';
import {
	formatUnavailableFrom,
	formatUnavailableUntil,
	resourceUnavailability,
} from 'booking.lib.resource-unavailability';
import { type ResourceModel } from 'booking.model.resources';

import { UiRestrictionPopup } from '../ui-restriction-popup/ui-restriction-popup';
import { BusyPopup } from './busy-popup/busy-popup';
import './ui-busy-slot.css';

const BookingBusySlotClassName = 'booking-booking-busy-slot';

// @vue/component
export const UiBusySlot = {
	name: 'UiBusySlot',
	components: {
		BusyPopup,
		UiRestrictionPopup,
	},
	props: {
		busySlot: {
			type: Object,
			required: true,
		},
		positionStyle: {
			type: Object,
			required: true,
		},
		isDisabled: {
			type: Boolean,
			default: false,
		},
		isVisible: {
			type: Boolean,
			default: true,
		},
	},
	emits: ['click'],
	setup(): { BookingBusySlotClassName: string, BusySlotType: BusySlotType }
	{
		return {
			BookingBusySlotClassName,
			BusySlotType,
		};
	},
	data(): { isPopupShown: boolean }
	{
		return {
			isPopupShown: false,
		};
	},
	computed: {
		...mapGetters({
			isDragMode: `${Model.Interface}/isDragMode`,
			timezone: `${Model.Interface}/timezone`,
		}),
		isUnavailable(): boolean
		{
			return this.busySlot.type === BusySlotType.Unavailable;
		},
		unavailableMessage(): string
		{
			if (this.isDragMode)
			{
				return this.loc('BOOKING_BOOKING_RESOURCE_UNAVAILABLE_DRAG_RESTRICTION');
			}

			const resource: ResourceModel = this.$store.getters[`${Model.Resources}/getById`](
				this.busySlot.resourceId,
			);

			if (resourceUnavailability.isUnavailabilityScheduled(resource, Date.now()))
			{
				return this.loc('BOOKING_BOOKING_RESOURCE_UNAVAILABLE_SCHEDULED', {
					'#DATE_FROM#': formatUnavailableFrom(resource, this.timezone),
					'#DATE_TO#': formatUnavailableUntil(resource, this.timezone),
				});
			}

			return this.loc('BOOKING_BOOKING_RESOURCE_UNAVAILABLE_RESTRICTION', {
				'#DATE_TIME#': formatUnavailableUntil(resource, this.timezone),
			});
		},
		unavailablePopupId(): string
		{
			return `booking-booking-unavailable-popup-${this.busySlot.resourceId}`;
		},
	},
	methods: {
		onClick(): void
		{
			this.$emit('click');
		},
		onMouseEnter(): void
		{
			clearTimeout(this.showTimeout);
			this.showTimeout = setTimeout(() => this.showPopup(), 300);
			Event.unbind(document, 'mousemove', this.onMouseMove);
			Event.bind(document, 'mousemove', this.onMouseMove);
		},
		onMouseMove(event: MouseEvent): void
		{
			if (this.cursorInsideContainer(event.target))
			{
				this.updatePopup(event);
			}
			else
			{
				Event.unbind(document, 'mousemove', this.onMouseMove);
				this.closePopup();
			}
		},
		onMouseLeave(event: MouseEvent): void
		{
			if (event.relatedTarget?.closest('.popup-window')?.querySelector('.booking-booking-busy-popup'))
			{
				return;
			}

			Event.unbind(document, 'mousemove', this.onMouseMove);
			this.closePopup();
		},
		cursorInsideContainer(eventTarget: EventTarget | null): boolean
		{
			return !Type.isNull(eventTarget) && Dom.hasClass(eventTarget, this.BookingBusySlotClassName);
		},
		updatePopup(event: MouseEvent): void
		{
			const rect = this.$refs.container?.getBoundingClientRect();
			if (
				(this.isDragMode && !this.isUnavailable)
				|| !rect
				|| event.clientY > rect.top + rect.height
				|| event.clientY < rect.top
				|| event.clientX < rect.left
				|| event.clientX > rect.left + rect.width
			)
			{
				this.closePopup();

				return;
			}

			this.showTimeout ??= setTimeout(() => this.showPopup(), 300);
		},
		showPopup(): void
		{
			this.isPopupShown = true;
		},
		closePopup(): void
		{
			clearTimeout(this.showTimeout);
			this.showTimeout = null;
			this.isPopupShown = false;
		},
	},
	template: `
		<div
			v-if="isVisible"
			:class="[BookingBusySlotClassName, {
				'--disabled': isDisabled,
			}]"
			:style="{
				...positionStyle,
				'z-index': busySlot.type === BusySlotType.IntersectionOverbooking ? 2 : 1,
			}"
			data-element="ui-booking-busy-slot"
			:data-testid="'booking-busy-slot-' + busySlot.type"
			:data-id="busySlot.resourceId"
			:data-from="busySlot.fromTs"
			:data-to="busySlot.toTs"
			ref="container"
			@click.stop="onClick"
			@mouseenter.stop="onMouseEnter"
			@mouseleave.stop="onMouseLeave"
		></div>
		<UiRestrictionPopup
			v-if="isPopupShown && isUnavailable"
			:message="unavailableMessage"
			:popupId="unavailablePopupId"
			@close="closePopup"
		/>
		<BusyPopup
			v-else-if="isPopupShown"
			:busySlot="busySlot"
			@close="closePopup"
		/>
	`,
};
