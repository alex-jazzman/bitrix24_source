import { type WaitListItemModel } from 'booking.model.wait-list';

export type WaitListItemSaveResult = {
	success: boolean,
	waitListItem?: WaitListItemModel,
};
