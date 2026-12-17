/* eslint-disable */
type ResourceDialogData = {
	bookings: BX.Booking.Model.BookingModel[];
	clients: (BX.Booking.Model.ClientModel | null)[];
	resources: BX.Booking.Model.ResourceModel[];
};

type MainResourcesResult = BX.Booking.Const.ServiceResult<MainResourcesData>;

type MainResourcesData = {
	ids: (number | null)[];
	resources: BX.Booking.Model.ResourceModel[];
};

declare namespace BX.Booking.Infrastructure.Service {
	const resourceDialogService: ResourceDialogService;

	class ResourceDialogService {
		/**
		 * Answers with null when every id was already asked for that date: the answer is on its way
		 * through the batch that asked for it, and there is nothing new to hand over.
		 */
		loadByIds(ids: number[], dateTs: number): Promise<BX.Booking.Const.ServiceResult<ResourceDialogData | null>>;
		loadBySkuIds(ids: number[], dateTs: number): Promise<BX.Booking.Const.ServiceResult<ResourceDialogData | null>>;
		fillDialog(dateTs: number): Promise<BX.Booking.Const.ServiceResult<ResourceDialogData>>;
		doSearch(query: string, dateTs: number, typeIds: number[]): Promise<BX.Booking.Const.ServiceResult<ResourceDialogData>>;
		getMainResources(shortSlotsOnly: boolean): Promise<MainResourcesResult>;
		clearMainResourcesCache(): void;
	}
}
