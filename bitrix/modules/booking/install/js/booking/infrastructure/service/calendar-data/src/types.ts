export type CalendarDataBookingInfoRequest = {
	bookingId: number,
};

export type BookingInfoDto = {
	id: number,
	resources: BookingInfoResourceDto[] | null,
	services: BookingInfoServiceDto[] | null,
	client: BookingInfoClientDto | null,
	note: string | null,
};

export type BookingInfoResourceDto = {
	id: number,
	type: string,
	name: string,
	permissions: PermissionsDto,
};

export type BookingInfoServiceDto = {
	id: number,
	name: string,
	permissions: PermissionsDto,
};

export type BookingInfoClientDto = {
	id: number,
	name: string,
	phones: string[],
	image: string | null,
	type: 'CONTACT',
	permissions: PermissionsDto,
};

export type PermissionsDto = {
	read?: boolean,
};
