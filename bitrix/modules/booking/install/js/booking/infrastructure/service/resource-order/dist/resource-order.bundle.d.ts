/* eslint-disable */
declare namespace BX.Booking.Infrastructure.Service {
	const resourceOrderService: ResourceOrderService;

	class ResourceOrderService {
		/** `afterResourceId` of null puts the resource at the front of the order. */
		moveResource(resourceId: number, afterResourceId: number | null): Promise<BX.Booking.Const.ServiceResult<void>>;
	}
}
