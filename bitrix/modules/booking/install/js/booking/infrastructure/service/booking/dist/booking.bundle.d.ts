/* eslint-disable */
type BookingDto = {
	id: number;
	updatedAt: number;
	resources: BX.Booking.Infrastructure.Service.ResourceDto[];
	primaryClient: BX.Booking.Infrastructure.Service.ClientDto;
	clients: BX.Booking.Infrastructure.Service.ClientDto[];
	counter: number;
	counters: BX.Booking.Model.BookingCounter[];
	createdAt: number;
	name: string;
	datePeriod: DatePeriodDto;
	isConfirmed: boolean | null;
	rrule: string | null;
	note: string | null;
	visitStatus: string;
	externalData: DealDataDto[];
	isConfirmationSent: boolean | null;
	skus: SkuDto[];
	payment: PaymentDto;
	source: BX.Booking.Const.BookingSource;
};

type DatePeriodDto = {
	from: DatePeriodEdgeDto;
	to: DatePeriodEdgeDto;
};

type DatePeriodEdgeDto = {
	timestamp: number;
	timezone: string;
};

type DealDataDto = {
	moduleId: string;
	entityTypeId: string;
	value: string;
	data: {
		createdTimestamp: number;
		currencyId: string;
		opportunity: number;
	};
};

type SkuDto = {
	id: number;
	name: string;
	price: number;
	currencyId: string;
};

type PaymentDto = {
	id: number;
	isPaid: boolean;
	isPaidManually: boolean;
};

type PulledBookingData = BookingData & {
	resources: BX.Booking.Model.ResourceModel[];
};

type BookingData = {
	booking: BX.Booking.Model.BookingModel;
	clients: (BX.Booking.Model.ClientModel | null)[];
};

type BookingListResult = BX.Booking.Const.ServiceResult<BookingListData>;

type BookingListData = {
	bookings: BX.Booking.Model.BookingModel[];
	bookingIds: number[];
	clients: (BX.Booking.Model.ClientModel | null)[];
	resources: BX.Booking.Model.ResourceModel[];
};

declare namespace BX.Booking.Infrastructure.Service {
	const bookingService: BookingService;

	class BookingService {
		fromDto(bookingDto: BookingDto): BX.Booking.Model.BookingModel;
		fromPullPayload(bookingDto: BookingDto): PulledBookingData;
		add(booking: BX.Booking.Model.BookingModel): Promise<BX.Booking.Const.ServiceResult<BookingData>>;
		addList(bookings: BX.Booking.Model.BookingModel[]): Promise<BX.Booking.Const.ServiceResult<BX.Booking.Model.BookingModel[]>>;
		update(booking: BX.Booking.Model.BookingModel): Promise<BX.Booking.Const.ServiceResult<BookingData>>;
		confirm(id: number, isConfirmed: boolean): Promise<BX.Booking.Const.ServiceResult<BX.Booking.Model.BookingModel>>;
		delete(id: number): Promise<BX.Booking.Const.ServiceResult<void>>;
		deleteList(ids: number[]): Promise<BX.Booking.Const.ServiceResult<void>>;
		createFromWaitListItem(waitListItemId: number, booking: BX.Booking.Model.BookingModel): Promise<BX.Booking.Const.ServiceResult<BookingData>>;
		createDeal(bookingId: number, categoryId?: number | null): Promise<BX.Booking.Const.ServiceResult<BX.Booking.Model.BookingModel>>;
		/**
		 * The list request behind the grid filter: the same filter shares one request,
		 * and only the newest of them counts for the caller.
		 */
		list(filter: BX.Booking.Lib.BookingListFilter): Promise<BookingListResult>;
		isLastListRequest(filter: BX.Booking.Lib.BookingListFilter): boolean;
		clearFilterCache(): void;
		listByIds(ids: number[]): Promise<BookingListResult>;
		canChangeDate(bookingId: number, dateFromTs: number, dateToTs: number): Promise<BX.Booking.Const.ServiceResult<boolean>>;
	}
}
