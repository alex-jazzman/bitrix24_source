import { type ServiceResult } from 'booking.const';
import { apiClient } from 'booking.lib.api-client';
import { type YandexIntegrationModel } from 'booking.model.yandex-integration-wizard';

import { mapDtoToModel, mapModelToDto } from './mappers';
import { type GetYandexIntegrationDto } from './types';

export class YandexIntegrationService
{
	async getConfiguration(): Promise<ServiceResult<YandexIntegrationModel>>
	{
		try
		{
			const dto: GetYandexIntegrationDto = await apiClient.post('YandexIntegration.getConfiguration', {});

			return [null, mapDtoToModel(dto)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async saveConfiguration(model: YandexIntegrationModel): Promise<ServiceResult<YandexIntegrationModel>>
	{
		try
		{
			const configuration = await mapModelToDto(model);
			const dto: GetYandexIntegrationDto = await apiClient.post(
				'YandexIntegration.saveConfiguration',
				{ configuration },
			);

			return [null, mapDtoToModel(dto)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async deactivate(): Promise<ServiceResult<YandexIntegrationModel>>
	{
		try
		{
			const dto: GetYandexIntegrationDto = await apiClient.post('YandexIntegration.deactivate', {});

			return [null, mapDtoToModel(dto)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async dropCounter(): Promise<ServiceResult<void>>
	{
		try
		{
			await apiClient.post('YandexIntegration.dropCounter', {});

			return [null, undefined];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}
}

export const yandexIntegrationService: YandexIntegrationService = new YandexIntegrationService();
