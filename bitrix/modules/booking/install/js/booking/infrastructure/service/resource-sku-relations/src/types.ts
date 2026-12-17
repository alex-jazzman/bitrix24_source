import { type Skus } from 'booking.model.resources';

type ResourceSkuRelationsAvatarDto = {
	id: number | null,
	url: string | null,
};

type SkuRelationsDto = {
	id: number,
	name: string,
	price: number,
	currencyId: string,
	permissions: {
		read: boolean,
	},
};

export type ResourceSkuRelationsDto = {
	avatar: ResourceSkuRelationsAvatarDto | null,
	id: number,
	type: {
		id: number,
	},
	name: string,
	skus: SkuRelationsDto[],
};

export type ResourceSkuRelationsListDto = {
	resources: ResourceSkuRelationsDto[],
};

export type ResourceSkuRelationsPayloadDto = Omit<ResourceSkuRelationsDto, 'id' | 'skus'> & {
	id: number | null,
	skus: SkuRelationsDto[] | Skus[],
};
