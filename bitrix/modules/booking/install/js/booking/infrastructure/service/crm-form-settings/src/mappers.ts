import {
	resourceSkuRelationsService,
	type ResourceSkuRelationsDto,
} from 'booking.infrastructure.service.resource-sku-relations';
import { type ResourceSkuRelationsModel } from 'booking.model.resources';

import { type CrmFormResource, type ResourceDto, type ResourceSkuRelationsData } from './types';

export function mapResourceDtoToModel(resourceDto: ResourceDto): CrmFormResource
{
	return {
		id: resourceDto.id,
		name: resourceDto.name,
		typeName: resourceDto.typeName,
		slotRanges: resourceDto.slotRanges,
	};
}

export function mapSkuRelationsToModels(data: ResourceSkuRelationsData): ResourceSkuRelationsModel[]
{
	return data.resources.map(
		(dto: ResourceSkuRelationsDto): ResourceSkuRelationsModel => resourceSkuRelationsService.fromDto(dto),
	);
}
