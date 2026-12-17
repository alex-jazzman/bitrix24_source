import { type Store } from 'ui.vue3.vuex';

// Root state is keyed by Vuex model name; booking.core registers the models at runtime.
export type BookingVuexStore = Store<Record<string, any>>;

export class BookingStore
{
	#store: BookingVuexStore | undefined;

	set(store: BookingVuexStore): void
	{
		this.#store = store;
	}

	// Undefined until booking.core has built the store; same contract as the former Core.getStore().
	get(): BookingVuexStore
	{
		return this.#store as BookingVuexStore;
	}
}

export const bookingStore: BookingStore = new BookingStore();
