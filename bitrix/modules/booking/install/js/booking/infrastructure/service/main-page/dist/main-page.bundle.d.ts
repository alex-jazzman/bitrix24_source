/* eslint-disable */
type MainPageGetRequest = {
	dateFromTs: number;
	dateToTs: number;
};

type MainPageData = {
	favoriteIds: (number | null)[];
	bookings: BX.Booking.Model.BookingModel[];
	resources: BX.Booking.Model.ResourceModel[];
	resourceTypes: BX.Booking.Model.ResourceTypeModel[];
	waitListItems: BX.Booking.Model.WaitListItemModel[];
	clients: (BX.Booking.Model.ClientModel | null)[];
	clientsProviderModuleId: string;
	counters: BX.Booking.Model.CountersModel;
	isIntersectionForAll: boolean;
	shouldShowWhatsAppEmergency: boolean;
	aiCallBannerMode: BX.Booking.Const.AiCallBannerMode | null;
	catalogSkuEntityOptions: BX.Booking.Model.CatalogSkuEntityOptions;
	senders: BX.Booking.Model.NotificationsSenderModel[];
};

type MainPageGetForBookingRequest = MainPageGetRequest & {
	bookingId: number;
	resourcesIds: number[];
};

type MainPageCountersData = {
	clientStatistics: ClientStatistics;
	moneyStatistics: BX.Booking.Model.MoneyStatistics;
	counters: BX.Booking.Model.CountersModel;
};

type ClientStatistics = {
	total?: number;
	totalToday: number;
};

type Timezone = {
	timezoneId: string;
	title: string;
};

type SaleChannelsData = {
	formsMenu: BX.Booking.Model.FormsMenu;
	integrations: BX.Booking.Model.IntegrationItem[];
};

declare namespace BX.Booking.Infrastructure.Service {
	const mainPageService: MainPageService;

	class MainPageService {
		get(request: MainPageGetRequest): Promise<BX.Booking.Const.ServiceResult<MainPageData>>;
		getForBooking(request: MainPageGetForBookingRequest): Promise<BX.Booking.Const.ServiceResult<MainPageData>>;
		getCounters(): Promise<BX.Booking.Const.ServiceResult<MainPageCountersData>>;
		/**
		 * The list of timezones never changes for a portal, so the answer of the server
		 * outlives the page it was asked from. The cache is built per call on purpose:
		 * its storage remembers the whole stack of localStorage after the first read.
		 */
		getTimezones(): Promise<BX.Booking.Const.ServiceResult<Timezone[]>>;
		activateDemo(): Promise<BX.Booking.Const.ServiceResult<boolean>>;
		getSaleChannels(): Promise<BX.Booking.Const.ServiceResult<SaleChannelsData>>;
	}
}
