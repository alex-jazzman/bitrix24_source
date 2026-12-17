/* eslint-disable */
type WaitListItemSaveResult = {
	success: boolean;
	waitListItem?: BX.Booking.Model.WaitListItemModel;
};

declare namespace BX.Booking.Feature {
	const waitListFeature: WaitListFeature;

	class WaitListFeature {
		getById(id: number): Promise<void>;
		add(waitListItem: BX.Booking.Model.WaitListItemModel): Promise<WaitListItemSaveResult>;
		createFromBooking(bookingId: number, waitListItem: BX.Booking.Model.WaitListItemModel): Promise<WaitListItemSaveResult>;
		update(waitListItem: BX.Booking.Model.WaitListItemModel): Promise<void>;
		delete(id: number): Promise<void>;
		deleteList(ids: number[]): Promise<void>;
		applyPulledWaitListItem(waitListItemDto: BX.Booking.Infrastructure.Service.WaitListItemDto): void;
		applyPulledWaitListItemDeletion(id: number): void;
	}
}
