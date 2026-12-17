/* eslint-disable */
type DictionarySection = Record<string, unknown>;

type DictionarySettings = {
	counters: DictionarySection;
	notifications: DictionarySection;
	pushCommands: DictionarySection;
	notificationTemplateTypes: DictionarySection;
	bookings: {
		visitStatuses: DictionarySection;
	};
};

declare namespace BX.Booking.Feature {
	const dictionaryFeature: DictionaryFeature;

	class DictionaryFeature {
		fetchData(): Promise<void>;
	}
}
