import { Model, VisitStatus } from 'booking.const';
import { type BookingModel } from 'booking.model.bookings';

import { DotCounter } from './components/dot-counter/dot-counter';
import { FullCounter } from './components/full-counter/full-counter';

import './counter.css';

// @vue/component
export const Counter = {
	components: {
		DotCounter,
		FullCounter,
	},
	props: {
		bookingId: {
			type: [Number, String],
			required: true,
		},
		nowTs: {
			type: Number,
			required: true,
		},
		minimal: {
			type: Boolean,
			required: true,
		},
	},
	computed: {
		booking(): BookingModel
		{
			return this.$store.getters[`${Model.Bookings}/getById`](this.bookingId);
		},
		showClocking(): boolean
		{
			if (this.showCounter || this.isExpiredBooking || this.hasVisitStatus || this.isNotVisited)
			{
				return false;
			}

			return !this.booking.isConfirmed && this.booking.isConfirmationSent;
		},
		showConfirmed(): boolean
		{
			if (this.showCounter || this.isExpiredBooking || this.isNotVisited)
			{
				return false;
			}

			return this.booking.isConfirmed;
		},
		showCounter(): boolean
		{
			return this.booking.counter > 0;
		},
		isExpiredBooking(): boolean
		{
			return this.nowTs > this.booking.dateToTs;
		},
		hasVisitStatus(): boolean
		{
			return [VisitStatus.Visited, VisitStatus.NotVisited].includes(this.booking.visitStatus);
		},
		isNotVisited(): boolean
		{
			const started = this.nowTs > this.booking.dateFromTs;
			const statusUnknown = this.booking.visitStatus === VisitStatus.Unknown;
			const statusNotVisited = this.booking.visitStatus === VisitStatus.NotVisited;

			return (started && statusUnknown) || statusNotVisited;
		},
	},
	template: `
		<div class="booking-booking-booking__counter">
			<DotCounter
				v-if="minimal"
				:showConfirmed
				:showCounter
			/>
			<FullCounter
				v-else
				:showClocking
				:showConfirmed
				:showCounter
				:counterValue="booking.counter"
			/>
		</div>
	`,
};
