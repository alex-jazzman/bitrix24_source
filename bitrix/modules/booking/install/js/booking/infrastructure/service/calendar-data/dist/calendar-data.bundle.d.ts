/* eslint-disable */
type BookingInfoClientDto = {
	id: number;
	name: string;
	phones: string[];
	image: string | null;
	type: 'CONTACT';
	permissions: PermissionsDto;
};

type PermissionsDto = {
	read?: boolean;
};

type BookingInfoDto = {
	id: number;
	resources: BookingInfoResourceDto[] | null;
	services: BookingInfoServiceDto[] | null;
	client: BookingInfoClientDto | null;
	note: string | null;
};

type BookingInfoResourceDto = {
	id: number;
	type: string;
	name: string;
	permissions: PermissionsDto;
};

type BookingInfoServiceDto = {
	id: number;
	name: string;
	permissions: PermissionsDto;
};

type CalendarDataBookingInfoRequest = {
	bookingId: number;
};

declare namespace BX.Booking.Infrastructure.Service {
	const calendarDataService: CalendarDataService;

	class CalendarDataService {
		bookingInfo(bookingId: number): Promise<BX.Booking.Const.ServiceResult<BX.Booking.Model.BookingInfoModel>>;
	}
}
