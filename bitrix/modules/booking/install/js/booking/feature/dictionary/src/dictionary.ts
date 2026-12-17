import { Extension } from 'main.core';

import { Model } from 'booking.const';
import { bookingStore } from 'booking.lib.store';

import { type DictionarySettings } from './types';

const SETTINGS_EXTENSION = 'booking.feature.dictionary';

export class DictionaryFeature
{
	async fetchData(): Promise<void>
	{
		try
		{
			const settings = Extension.getSettings(SETTINGS_EXTENSION) as unknown as DictionarySettings;
			const store = bookingStore.get();

			await Promise.all([
				store.dispatch(`${Model.Dictionary}/setCounters`, settings.counters),
				store.dispatch(`${Model.Dictionary}/setNotifications`, settings.notifications),
				store.dispatch(`${Model.Dictionary}/setNotificationTemplates`, settings.notificationTemplateTypes),
				store.dispatch(`${Model.Dictionary}/setPushCommands`, settings.pushCommands),
				store.dispatch(`${Model.Dictionary}/setBookings`, settings.bookings),
			]);
		}
		catch (error)
		{
			console.error('BookingDictionaryGetRequest: error', error);
		}
	}
}

export const dictionaryFeature: DictionaryFeature = new DictionaryFeature();
