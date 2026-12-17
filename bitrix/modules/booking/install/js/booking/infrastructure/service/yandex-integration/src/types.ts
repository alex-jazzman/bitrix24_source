import { type IntegrationMapItemStatus } from 'booking.const';
import {
	type ResourceDto,
	type ResourceDtoWithFile,
} from 'booking.infrastructure.service.resource';
import {
	type CatalogPermissions,
	type YandexIntegrationSettings,
} from 'booking.model.yandex-integration-wizard';

export type GetYandexIntegrationDto = {
	status: IntegrationMapItemStatus | null,
	catalogPermissions: CatalogPermissions,
	isResourceSkuRelationsSaved: boolean,
	resources: ResourceDto[],
	cabinetLink: string,
	timezone: string,
	settings: YandexIntegrationSettings,
};

export type UpdateYandexIntegrationDto = {
	resources: ResourceDtoWithFile[],
	cabinetLink: string,
	cabinetId: string,
	timezone: string,
};
