/* eslint-disable */
type BookingSaveResult = {
	success: boolean;
	booking?: BX.Booking.Model.BookingModel;
};

declare namespace BX.Booking.Feature {
	const bookingFeature: BookingFeature;

	class BookingFeature {
		add(booking: BX.Booking.Model.BookingModel): Promise<BookingSaveResult>;
		addList(bookings: BX.Booking.Model.BookingModel[]): Promise<BX.Booking.Model.BookingModel[]>;
		update(booking: BX.Booking.Model.BookingModel): Promise<void>;
		confirm(id: number, isConfirmed: boolean): Promise<void>;
		delete(id: number): Promise<void>;
		deleteList(ids: number[]): Promise<void>;
		createFromWaitListItem(waitListItemId: number, booking: BX.Booking.Model.BookingModel): Promise<BookingSaveResult>;
		createDeal(id: number, categoryId?: number | null): Promise<BX.Booking.Const.ServiceResult<BX.Booking.Model.BookingModel>>;
		clearFilterCache(): void;
		filter(fields: BX.Booking.Lib.BookingUIFilter): Promise<void>;
		getById(id: number): Promise<void>;
		canChangeDate(bookingId: number, dateFromTs: number, dateToTs: number): Promise<boolean>;
		applyPulledBooking(bookingDto: BX.Booking.Infrastructure.Service.BookingDto): void;
		applyPulledBookingDeletion(id: number): void;
		applyPulledMessage(bookingId: number, messageDto: BX.Booking.Infrastructure.Service.MessageDto): void;
	}
}
