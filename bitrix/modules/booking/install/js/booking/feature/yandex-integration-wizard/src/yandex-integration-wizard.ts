import { IntegrationMapItemCode, Model } from 'booking.const';
import { bookingStore } from 'booking.lib.store';
import { yandexIntegrationService } from 'booking.infrastructure.service.yandex-integration';
import { type YandexIntegrationModel } from 'booking.model.yandex-integration-wizard';

import {
	type RejectedSave,
	type YandexIntegrationDropCounterResult,
	type YandexIntegrationLoadResult,
	type YandexIntegrationUpdateResult,
} from './types';

// Every method that writes to the store keeps its try/catch: the catch is also the failure
// path of that write, so a failed request is routed into it.
export class YandexIntegrationWizardFeature
{
	async loadData(): Promise<YandexIntegrationLoadResult>
	{
		try
		{
			const [apiError, model] = await yandexIntegrationService.getConfiguration();

			if (apiError !== null)
			{
				throw apiError;
			}

			const $store = bookingStore.get();
			const wizardModel = Model.YandexIntegrationWizard;

			const actions: Promise<void>[] = [
				$store.dispatch(`${wizardModel}/setIntegration`, model),
				$store.dispatch(`${wizardModel}/setLoaded`, true),
				$store.dispatch(`${wizardModel}/setResources`, {
					resources: model.resources,
					skipCalculateChanges: true,
				}),
			];

			// only if were saved before
			if (model.isResourceSkuRelationsSaved)
			{
				actions.push(
					$store.dispatch(`${wizardModel}/setCabinetLink`, {
						link: model.cabinetLink,
						skipCalculateChanges: true,
					}),
					$store.dispatch(`${wizardModel}/setTimezone`, {
						timezone: model.timezone,
						skipCalculateChanges: true,
					}),
				);
			}

			const results = await Promise.allSettled(actions);
			const resultsRejected = results.filter((result) => result.status === 'rejected');
			const errorMessages = resultsRejected.map(
				(result) => (result as PromiseRejectedResult).reason.message,
			);

			if (errorMessages.length > 0)
			{
				console.error('YandexIntegrationWizardFeature loadData store errorMessages:', errorMessages);

				return {
					success: false,
					model,
					errorMessages,
				};
			}

			return {
				success: true,
				model,
			};
		}
		catch (apiError)
		{
			console.error('YandexIntegrationWizardFeature loadData API apiError:', apiError);
			const errorMessage = `API call failed: ${(apiError as Error).message}`;

			return {
				success: false,
				errorMessages: [errorMessage],
			};
		}
	}

	async updateIntegration(model: YandexIntegrationModel): Promise<YandexIntegrationUpdateResult>
	{
		try
		{
			const [error, updatedIntegration] = await yandexIntegrationService.saveConfiguration(model);

			if (error !== null)
			{
				throw error;
			}

			const $store = bookingStore.get();
			const wizardModel = Model.YandexIntegrationWizard;

			await Promise.all([
				$store.dispatch(`${wizardModel}/setIntegration`, updatedIntegration),
				$store.dispatch(`${wizardModel}/setStatus`, updatedIntegration.status),
				$store.dispatch(`${Model.SaleChannels}/setIntegrationStatus`, {
					code: IntegrationMapItemCode.Yandex,
					status: updatedIntegration.status,
				}),
				$store.dispatch(`${wizardModel}/setResourceSkuRelationsSaved`, true),
				$store.dispatch(`${wizardModel}/resetFormDataChanges`),
			]);

			return {
				success: true,
			};
		}
		catch (error)
		{
			console.error('YandexIntegrationWizardFeature updateIntegration API error:', error);

			return {
				success: false,
				errors: (error as RejectedSave).errors,
			};
		}
	}

	async deactivateIntegration(): Promise<void>
	{
		try
		{
			const [error, updatedIntegration] = await yandexIntegrationService.deactivate();

			if (error !== null)
			{
				throw error;
			}

			const $store = bookingStore.get();

			await Promise.all([
				$store.dispatch(`${Model.YandexIntegrationWizard}/setStatus`, updatedIntegration.status),
				$store.dispatch(`${Model.SaleChannels}/setIntegrationStatus`, {
					code: IntegrationMapItemCode.Yandex,
					status: updatedIntegration.status,
				}),
			]);
		}
		catch (error)
		{
			console.error('YandexIntegrationWizardFeature deactivateIntegration API error:', error);
		}
	}

	async dropCounterIntegration(): Promise<YandexIntegrationDropCounterResult>
	{
		const [apiError] = await yandexIntegrationService.dropCounter();

		if (apiError !== null)
		{
			console.error('YandexIntegrationWizardFeature dropCounterIntegration API apiError:', apiError);

			return {
				success: false,
				errorMessages: [`API call failed: ${apiError.message}`],
			};
		}

		return { success: true };
	}
}

export const yandexIntegrationWizardFeature: YandexIntegrationWizardFeature = new YandexIntegrationWizardFeature();
