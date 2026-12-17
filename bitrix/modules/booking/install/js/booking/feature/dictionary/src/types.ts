export type DictionarySection = Record<string, unknown>;

export type DictionarySettings = {
	counters: DictionarySection,
	notifications: DictionarySection,
	pushCommands: DictionarySection,
	notificationTemplateTypes: DictionarySection,
	bookings: {
		visitStatuses: DictionarySection,
	},
};
