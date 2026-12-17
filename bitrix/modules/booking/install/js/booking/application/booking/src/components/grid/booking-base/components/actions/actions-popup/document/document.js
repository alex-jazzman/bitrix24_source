import 'ui.icon-set.main';

import { Document } from 'booking.component.actions-popup';
import { bookingActionsFeature } from 'booking.feature.booking-actions';

export const BookingDocument = {
	name: 'BookingActionsPopupDocument',
	props: {
		bookingId: {
			type: [Number, String],
			required: true,
		},
	},
	data(): { isLoading: boolean }
	{
		return {
			isLoading: true,
		};
	},
	async mounted()
	{
		await bookingActionsFeature.getDocData();

		this.isLoading = false;
	},
	components: {
		Document,
	},
	template: `
		<Document
			:id="bookingId"
			:loading="isLoading"
			disabled
		/>
	`,
};
