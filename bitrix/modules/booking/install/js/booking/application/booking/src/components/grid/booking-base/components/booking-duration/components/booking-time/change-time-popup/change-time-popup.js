import { mapGetters } from 'ui.vue3.vuex';

import { Event } from 'main.core';
import { type PopupOptions } from 'main.popup';

import { EventName, LimitFeatureId, Model } from 'booking.const';
import { Popup } from 'booking.component.popup';
import { TimeSelector } from 'booking.component.time-selector';
import { Button as UiButton, ButtonSize, ButtonColor, ButtonIcon } from 'booking.component.button';
import { bookingFeature } from 'booking.feature.booking';
import { type BookingModel, type OverbookingMapItem } from 'booking.model.bookings';

import './change-time-popup.css';

// @vue/component
export const ChangeTimePopup = {
	name: 'ChangeTimePopup',
	components: {
		Popup,
		TimeSelector,
		UiButton,
	},
	inject: {
		autoHideContext: {
			default: null,
		},
	},
	props: {
		bookingId: {
			type: [Number, String],
			required: true,
		},
		resourceId: {
			type: Number,
			required: true,
		},
		targetNode: {
			type: HTMLElement,
			required: true,
		},
	},
	emits: ['close'],
	setup(): Object
	{
		return {
			ButtonSize,
			ButtonColor,
			ButtonIcon,
		};
	},
	data(): Object
	{
		return {
			fromTs: 0,
			toTs: 0,
			duration: 0,
		};
	},
	computed: {
		...mapGetters({
			selectedDateTs: `${Model.Interface}/selectedDateTs`,
			getBookingById: `${Model.Bookings}/getById`,
			overbookingMap: `${Model.Bookings}/overbookingMap`,
			isOverbookingAllowed: `${Model.Resources}/isOverbookingAllowed`,
		}),
		popupId(): string
		{
			return `booking-change-time-popup-${this.bookingId}-${this.resourceId}`;
		},
		config(): PopupOptions
		{
			return {
				className: 'booking-booking-change-time-popup',
				bindElement: this.targetNode,
				offsetTop: -10,
				bindOptions: {
					forceBindPosition: true,
					position: 'top',
				},
				angle: {
					offset: this.targetNode.offsetWidth / 2,
				},
			};
		},
		featureOverbookingEnabled(): boolean
		{
			return this.$store.state[Model.Interface].enabledFeature.bookingOverbooking;
		},
		resourceOverbookingAllowed(): boolean
		{
			return this.isOverbookingAllowed(this.resourceId);
		},
		bookingsCountInTimes(): number
		{
			const bookingId = this.bookingId;

			return this.bookings
				.filter(({ id, dateToTs, dateFromTs }) => {
					if (id !== bookingId && this.resourceOverbookingAllowed && this.overbookingMap.has(id))
					{
						const overbooking: OverbookingMapItem = this.overbookingMap.get(id);
						const resourceIntersections = overbooking.items.find((item) => item.resourceId === this.resourceId);
						const intersections = resourceIntersections?.intersections?.filter((intersection) => {
							return (
								intersection.id !== bookingId
								&& intersection.dateToTs > this.fromTs
								&& this.toTs > intersection.dateFromTs
							);
						}) || [];
						if (resourceIntersections && intersections.length === 0)
						{
							return false;
						}
					}

					return (
						id !== bookingId
						&& dateToTs > this.fromTs
						&& this.toTs > dateFromTs
					);
				})
				.length;
		},
		isBusy(): boolean
		{
			return this.bookingsCountInTimes > (this.resourceOverbookingAllowed ? 1 : 0);
		},
		bookings(): BookingModel[]
		{
			return this.$store.getters[`${Model.Bookings}/getByDateAndResources`](
				this.selectedDateTs,
				this.booking.resourcesIds,
			);
		},
		booking(): BookingModel
		{
			return this.getBookingById(this.bookingId);
		},
	},
	watch: {
		fromTs(): void
		{
			this.toTs = this.fromTs + this.duration;
		},
		toTs(): void
		{
			if (this.toTs <= this.fromTs)
			{
				this.fromTs = this.toTs - this.duration;
			}

			this.duration = this.toTs - this.fromTs;
		},
		isBusy(): void
		{
			setTimeout(() => this.adjustPosition(), 0);
		},
	},
	created(): void
	{
		this.unfreezeAutoHide = null;
		this.fromTs = this.booking.dateFromTs;
		this.toTs = this.booking.dateToTs;
		this.duration = this.toTs - this.fromTs;
	},
	mounted(): void
	{
		this.freezeParentAutoHide();
		Event.bind(document, 'scroll', this.adjustPosition, true);
	},
	beforeUnmount(): void
	{
		this.unfreezeParentAutoHide();
		Event.unbind(document, 'scroll', this.adjustPosition, true);
	},
	methods: {
		freezeParentAutoHide(): void
		{
			if (this.unfreezeAutoHide)
			{
				return;
			}

			this.unfreezeAutoHide = this.autoHideContext?.freeze() ?? null;
		},
		unfreezeParentAutoHide(): void
		{
			this.unfreezeAutoHide?.();
			this.unfreezeAutoHide = null;
		},
		adjustPosition(): void
		{
			this.$refs.popup.adjustPosition();
			this.$refs.timeFrom.adjustMenuPosition();
			this.$refs.timeTo.adjustMenuPosition();
		},
		closePopup(): void
		{
			const tsChanged = this.booking.dateFromTs !== this.fromTs || this.booking.dateToTs !== this.toTs;
			if (!tsChanged || this.isBusy)
			{
				this.$emit('close');

				return;
			}

			if (!this.featureOverbookingEnabled && this.bookingsCountInTimes > 0)
			{
				Event.EventEmitter.emit(EventName.StartLockedBookingAnimation, {
					bookingId: this.bookingId,
					featureId: LimitFeatureId.Overbooking,
				});
				this.$emit('close');

				return;
			}

			void bookingFeature.update({
				id: this.booking.id,
				dateFromTs: this.fromTs,
				dateToTs: this.toTs,
				timezoneFrom: this.booking.timezoneFrom,
				timezoneTo: this.booking.timezoneTo,
			});

			this.$emit('close');
		},
		freeze(): void
		{
			this.$refs.popup?.getPopupInstance()?.setAutoHide(false);
		},
		unfreeze(): void
		{
			this.$refs.popup?.getPopupInstance()?.setAutoHide(true);
		},
	},
	template: `
		<Popup
			:id="popupId"
			:config="config"
			@close="closePopup"
			ref="popup"
		>
			<div class="booking-booking-booking__change-time-popup_container">
				<div class="booking-booking-booking__change-time-popup_main">
					<TimeSelector
						v-model="fromTs"
						:hasError="isBusy"
						data-element="booking-change-time-from"
						:data-ts="fromTs"
						:data-booking-id="bookingId"
						ref="timeFrom"
						@freeze="freeze"
						@unfreeze="unfreeze"
						@enterSave="closePopup"
					/>
					<div class="booking-booking-booking__change-time-popup_separator"></div>
					<TimeSelector
						v-model="toTs"
						:hasError="isBusy"
						:minTs="fromTs"
						data-element="booking-change-time-to"
						:data-ts="toTs"
						:data-booking-id="bookingId"
						ref="timeTo"
						@freeze="freeze"
						@unfreeze="unfreeze"
						@enterSave="closePopup"
					/>
					<UiButton
						class="booking-booking-booking__change-time-popup_button"
						:size="ButtonIcon.MEDIUM"
						:color="ButtonColor.PRIMARY"
						:icon="ButtonIcon.DONE"
						:disabled="isBusy"
						:dataset="{ testid: 'booking-change-time-apply-button' }"
						@click="closePopup"
					/>
				</div>
				<div
					v-if="isBusy"
					class="booking-booking-booking__change-time-popup_error"
					data-testid="booking-change-time-error"
				>
					{{ loc('BOOKING_BOOKING_TIME_IS_NOT_AVAILABLE') }}
				</div>
			</div>
		</Popup>
	`,
};
