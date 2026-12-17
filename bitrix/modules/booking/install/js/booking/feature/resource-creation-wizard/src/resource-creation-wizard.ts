import { Model, Option } from 'booking.const';
import { bookingStore } from 'booking.lib.store';
import { optionFeature } from 'booking.feature.option';
import { resourceWizardService } from 'booking.infrastructure.service.resource-wizard';
import { type NotificationsModel } from 'booking.model.notifications';

export class ResourceCreationWizardFeature
{
	async fetchData(): Promise<void>
	{
		await this.loadData();
	}

	async loadData(): Promise<void>
	{
		// The catch stays: it is also the failure path of the store writes below.
		try
		{
			const [error, data] = await resourceWizardService.get();

			if (error !== null)
			{
				throw error;
			}

			const store = bookingStore.get();
			const wizard = Model.ResourceCreationWizard;

			await Promise.all([
				store.dispatch(`${wizard}/setAdvertisingTypes`, data.advertisingTypes),
				store.dispatch(`${wizard}/setCompanyScheduleSlots`, data.companyScheduleSlots),
				store.dispatch(`${wizard}/setCompanyScheduleAccess`, data.isCompanyScheduleAccess),
				store.dispatch(`${wizard}/setLicenseWarning`, data.showLicenseWarning),
				store.dispatch(`${wizard}/setCompanyScheduleUrl`, data.companyScheduleUrl),
				store.dispatch(`${wizard}/setWeekStart`, data.weekStart),
				store.dispatch(`${wizard}/setIsChannelChoiceAvailable`, data.isChannelChoiceAvailable),
				store.dispatch(`${Model.Notifications}/upsertMany`, data.notifications),
			]);
		}
		catch (error)
		{
			console.error('ResourceCreationWizardFeature loadData error', error);
		}
	}

	async updateNotificationExpanded(type: string, isExpanded: boolean): Promise<void>
	{
		const store = bookingStore.get();

		await store.dispatch(`${Model.Notifications}/setIsExpanded`, { type, isExpanded });

		const notifications: NotificationsModel[] = store.getters[`${Model.Notifications}/get`];
		const expandedMap = Object.fromEntries(
			notifications.map((notification: NotificationsModel) => [notification.type, notification.isExpanded]),
		);

		try
		{
			await optionFeature.set(Option.NotificationsExpanded, JSON.stringify(expandedMap));
		}
		catch (error)
		{
			await store.dispatch(`${Model.Notifications}/setIsExpanded`, { type, isExpanded: !isExpanded });

			console.error('ResourceCreationWizardFeature updateNotificationExpanded error', error);
		}
	}
}

export const resourceCreationWizardFeature: ResourceCreationWizardFeature = new ResourceCreationWizardFeature();
