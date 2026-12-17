/* eslint-disable */
declare namespace BX.Booking.Lib {
	class DisableResource {
		constructor(resourceId: number);
		run(bindElement: HTMLElement): Promise<void>;
		runAfterMoveBookings(): Promise<void>;
		enable(): Promise<void>;
	}
}
