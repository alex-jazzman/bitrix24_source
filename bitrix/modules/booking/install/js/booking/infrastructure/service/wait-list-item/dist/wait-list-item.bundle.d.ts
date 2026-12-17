/* eslint-disable */
type WaitListItemDto = {
	id: number;
	createdBy: number;
	createdAt: number;
	updatedAt: number;
	clients: BX.Booking.Infrastructure.Service.ClientDto[];
	note: string | null;
	externalData: BX.Booking.Infrastructure.Service.DealDataDto[];
};

type WaitListItemData = {
	waitListItem: BX.Booking.Model.WaitListItemModel;
	clients: (BX.Booking.Model.ClientModel | null)[];
};

declare namespace BX.Booking.Infrastructure.Service {
	const waitListItemService: WaitListItemService;

	class WaitListItemService {
		fromDto(waitListItemDto: WaitListItemDto): BX.Booking.Model.WaitListItemModel;
		fromPullPayload(waitListItemDto: WaitListItemDto): WaitListItemData;
		get(id: number): Promise<BX.Booking.Const.ServiceResult<BX.Booking.Model.WaitListItemModel>>;
		add(waitListItem: BX.Booking.Model.WaitListItemModel): Promise<BX.Booking.Const.ServiceResult<BX.Booking.Model.WaitListItemModel>>;
		createFromBooking(bookingId: number): Promise<BX.Booking.Const.ServiceResult<BX.Booking.Model.WaitListItemModel>>;
		update(waitListItem: BX.Booking.Model.WaitListItemModel): Promise<BX.Booking.Const.ServiceResult<WaitListItemData>>;
		delete(id: number): Promise<BX.Booking.Const.ServiceResult<void>>;
		deleteList(ids: number[]): Promise<BX.Booking.Const.ServiceResult<void>>;
	}
}
