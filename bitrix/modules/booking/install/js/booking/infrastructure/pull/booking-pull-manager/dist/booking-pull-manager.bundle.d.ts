/* eslint-disable */
type Params = {
	currentUserId: number;
};

declare namespace BX.Booking.Infrastructure.Pull {
	class BookingPullManager {
		constructor(params: Params);
		initQueueManager(): BX.Pull.QueueManager;
	}
}
