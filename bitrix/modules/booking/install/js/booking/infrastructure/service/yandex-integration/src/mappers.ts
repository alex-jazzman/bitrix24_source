import {
	resourceService,
	type ResourceDto,
	type ResourceDtoWithFile,
} from 'booking.infrastructure.service.resource';
import { extractCabinetId } from 'booking.lib.yandex-cabinet-link';
import { type ResourceModel, type ResourceModelWithFile } from 'booking.model.resources';
import { type YandexIntegrationModel } from 'booking.model.yandex-integration-wizard';

import {
	type GetYandexIntegrationDto,
	type UpdateYandexIntegrationDto,
} from './types';

export function mapDtoToModel(dto: GetYandexIntegrationDto): YandexIntegrationModel
{
	const resources: ResourceModel[] = dto.resources.map(
		(resourceDto: ResourceDto): ResourceModel => resourceService.fromDto(resourceDto),
	);

	return {
		status: dto.status,
		catalogPermissions: dto.catalogPermissions,
		isResourceSkuRelationsSaved: dto.isResourceSkuRelationsSaved,
		resources,
		cabinetLink: dto.cabinetLink,
		timezone: dto.timezone,
		settings: dto.settings,
	};
}

export async function mapModelToDto(model: YandexIntegrationModel): Promise<UpdateYandexIntegrationDto>
{
	const resources: ResourceDtoWithFile[] = [];

	for await (const resourceModel of model.resources)
	{
		resources.push(await resourceService.toDto(resourceModel as ResourceModelWithFile));
	}

	return {
		resources,
		cabinetLink: model.cabinetLink,
		cabinetId: extractCabinetId(model.cabinetLink),
		timezone: model.timezone,
	};
}
