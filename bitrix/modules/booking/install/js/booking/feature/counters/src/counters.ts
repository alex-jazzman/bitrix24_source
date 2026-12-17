import { Model } from 'booking.const';
import { bookingStore } from 'booking.lib.store';
import { countersService } from 'booking.infrastructure.service.counters';
import { bookingFeature } from 'booking.feature.booking';
import { calendarFeature } from 'booking.feature.calendar';

export class CountersFeature
{
	async fetchData(): Promise<void>
	{
		// The catch stays: it is also the failure path of the store write below.
		try
		{
			const [error, counters] = await countersService.get();

			if (error !== null)
			{
				throw error;
			}

			await bookingStore.get().dispatch(`${Model.Counters}/set`, counters);
		}
		catch (error)
		{
			console.error('BookingCountersGetRequest: error', error);
		}
	}

	async applyPulledCountersUpdate(entityId: number): Promise<void>
	{
		await this.fetchData();
		await bookingFeature.getById(entityId);

		if (this.#isFilterMode())
		{
			return;
		}

		const forcePull = true;

		await calendarFeature.loadCounterMarks(this.#getViewDateTs(), forcePull);
	}

	#isFilterMode(): boolean
	{
		return bookingStore.get().getters[`${Model.Filter}/isFilterMode`];
	}

	#getViewDateTs(): number
	{
		return bookingStore.get().getters[`${Model.Interface}/viewDateTs`];
	}
}

export const countersFeature: CountersFeature = new CountersFeature();
