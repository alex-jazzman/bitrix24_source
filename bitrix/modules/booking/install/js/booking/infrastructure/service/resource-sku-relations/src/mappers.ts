import { type ResourceModel, type ResourceSkuRelationsModel } from 'booking.model.resources';

import {
	type ResourceSkuRelationsDto,
	type ResourceSkuRelationsPayloadDto,
} from './types';

export function mapDtoToModel(resource: ResourceSkuRelationsDto): ResourceSkuRelationsModel
{
	return {
		id: resource.id,
		typeId: resource.type?.id,
		name: resource.name,
		skus: resource.skus,
		avatar: resource?.avatar ? {
			id: resource.avatar.id,
			url: resource.avatar.url,
		} : null,
	};
}

export function mapModelToDto(
	resource: ResourceSkuRelationsModel | ResourceModel,
): ResourceSkuRelationsPayloadDto
{
	return {
		id: resource.id,
		type: {
			id: resource.typeId,
		},
		name: resource.name,
		skus: resource.skus,
		avatar: resource?.avatar ? {
			id: resource.avatar.id,
			url: resource.avatar.url,
		} : null,
	};
}
