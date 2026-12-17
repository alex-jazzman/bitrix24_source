export type NotificationTypeEntry = {
	name: string,
	value: string,
};

export type NotificationsDictionary = Record<string, NotificationTypeEntry | undefined>;
