/* eslint-disable */
type ResourceSkuRelationsDto = {
	avatar: ResourceSkuRelationsAvatarDto | null;
	id: number;
	type: {
		id: number;
	};
	name: string;
	skus: SkuRelationsDto[];
};

type ResourceSkuRelationsAvatarDto = {
	id: number | null;
	url: string | null;
};

type SkuRelationsDto = {
	id: number;
	name: string;
	price: number;
	currencyId: string;
	permissions: {
		read: boolean;
	};
};

declare namespace BX.Booking.Infrastructure.Service {
	const resourceSkuRelationsService: ResourceSkuRelationsService;

	class ResourceSkuRelationsService {
		fromDto(resourceDto: ResourceSkuRelationsDto): BX.Booking.Model.ResourceSkuRelationsModel;
		get(): Promise<BX.Booking.Const.ServiceResult<BX.Booking.Model.ResourceSkuRelationsModel[]>>;
		save(resources: (BX.Booking.Model.ResourceSkuRelationsModel | BX.Booking.Model.ResourceModel)[]): Promise<BX.Booking.Const.ServiceResult<void>>;
	}
}
