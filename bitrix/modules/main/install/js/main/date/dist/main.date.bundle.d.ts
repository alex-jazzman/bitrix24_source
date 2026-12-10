/* eslint-disable */
type MessageValue = string | number | boolean | null | undefined;

/**
 * Available units: `Y` - years, `m` - months, `d` - days, `H` - hours, `i` - minutes, `s` - seconds.
 */
type DurationFormatOptions = {
	format: string;
	style: 'long' | 'short';
};

type MainDateTimezoneApi = Readonly<{
	BrowserTime: MainDateTimezoneClass & {
		toUserDate(browserTime: Date | number): Date;
		toServerDate(browserTime: Date | number): Date;
		toUser(browserTime: Date | number): number;
		toServer(browserTime: Date | number): number;
	};
	Offset: OffsetInterface;
	ServerTime: MainDateTimezoneClass & {
		toUserDate(serverTime: Date | number): Date;
		toBrowserDate(serverTime: Date | number): Date;
		toUser(serverTime: Date | number): number;
		toBrowser(serverTime: Date | number): number;
	};
	UserTime: MainDateTimezoneClass & {
		toBrowserDate(userTime: Date | number): Date;
		toServerDate(userTime: Date | number): Date;
		toUTCTimestamp(userTime: Date | number): number;
		toBrowser(userTime: Date | number): number;
		toServer(userTime: Date | number): number;
	};
}>;

type MainDateTimezoneClass = {
	new (): MainDateTimezoneInstance;
	readonly prototype: MainDateTimezoneInstance;
	getDate(utcTimestamp?: number | null): Date;
	getTimestamp(): number;
};

type MainDateTimezoneInstance = {
	[Key in never]: never;
};

type OffsetInterface = {
	readonly SERVER_TO_UTC: number;
	readonly USER_TO_SERVER: number;
	readonly BROWSER_TO_UTC: number;
};

declare namespace BX.Main {
	/**
	 * @memberOf BX.Main
	 * @alias Date
	 */
	class DateTimeFormat {
		static AM_PM_MODE: {
			UPPER: number;
			LOWER: number;
			NONE: boolean;
		};
		static convertBitrixFormat: (format: unknown) => string;
		static getFormat: (code: string) => string | null;
		static isAmPmMode(returnConst: true): MessageValue;
		static isAmPmMode(returnConst?: false): boolean;
		static isAmPmMode(returnConst?: unknown): MessageValue;
		static convertToUTC(date: unknown): Date | null;
		/**
		 * Function creates and returns Javascript Date() object from server timestamp regardless of local browser (system)
		 * timezone. For example can be used to convert timestamp from some exact date on server to the JS Date object with
		 * the same value.
		 *
		 * @param timestamp - timestamp in seconds
		 * @returns {Date}
		 */
		static getNewDate(timestamp?: unknown): Date;
		/**
		 * Function transforms server timestamp (in sec) to javascript timestamp (calculated depend on local browser
		 * timezone offset). Returns timestamp in milliseconds.
		 * Also see BX.Main.Date.getNewDate description.
		 *
		 * @param timestamp - timestamp in seconds
		 * @returns {number}
		 */
		static getBrowserTimestamp(timestamp: unknown): number;
		/**
		 * Function transforms local browser timestamp (in ms) to server timestamp (calculated depend on local browser
		 * timezone offset). Returns timestamp in seconds.
		 *
		 * @param timestamp - timestamp in milliseconds
		 * @returns {number}
		 */
		static getServerTimestamp(timestamp: unknown): number;
		static formatLastActivityDate(timestamp?: Date | number | null | false, now?: Date | number | null | false, utc?: boolean | null): string;
		/**
		 * The method is designed to replace the localization storage on sites without Bitrix Framework.
		 * It gets overloaded with custom implementation:
		 *
		 * const CustomDate = Object.create(BX.Main.Date);
		 * CustomDate._getMessage = () => ...new implementation...;
		 *
		 * This class should get messages only via this method.
		 * Otherwise, the class won't work on sites without Bitrix Framework.
		 *
		 * @param message
		 * @returns {*}
		 * @private
		 */
		static _getMessage(message: string): MessageValue;
		/**
		 * The method used to parse date from string by given format.
		 *
		 * @param {string} str - date in given format
		 * @param {boolean} isUTC - is date in UTC
		 * @param {string} formatDate - format of the date without time
		 * @param {string} formatDatetime - format of the date with time
		 * @returns {Date|null} - returns Date object if string was parsed or null
		 */
		static parse(str: unknown, isUTC?: boolean | null, formatDate?: string | null, formatDatetime?: string | null): Date | null;
		static getMonthIndex(month: string): string | number;
		static format(format: string | Array<Array<string>> | null | undefined, timestamp?: Date | number | null | false, now?: Date | number | null | false, utc?: boolean | null): string;
	}

	class DurationFormat {
		milliseconds: number;
		constructor(milliseconds: number);
		static createFromSeconds(seconds: number): DurationFormat;
		static createFromMinutes(minutes: number): DurationFormat;
		static getUnitDurations(): {
			s: number;
			i: number;
			H: number;
			d: number;
			m: number;
			Y: number;
		};
		get seconds(): number;
		get minutes(): number;
		get hours(): number;
		get days(): number;
		/**
		 * Considering month is 31 days
		 */
		get months(): number;
		/**
		 * Considering year is 365 days
		 */
		get years(): number;
		/**
		 * @example new DurationFormat(5070000).format() // 1 hour, 24 minutes, 30 seconds
		 * @example new DurationFormat(5070000).format({ style: 'short' }) // 1 h 24 m 30 s
		 * @example new DurationFormat(5070000).format({ format: 'd H i' }) // 1 hour, 24 minutes
		 * @example new DurationFormat(5070000).format({ format: 'i s' }) // 84 minutes, 30 seconds
		 */
		format(formatOptions?: Partial<DurationFormatOptions> | null): string;
		/**
		 * @example new DurationFormat(5070000).formatClosest() // 1 hour
		 * @example new DurationFormat(5070000).formatClosest({ format: 'i s' }) // 84 minutes
		 */
		formatClosest(formatOptions?: Partial<DurationFormatOptions> | null): string;
	}

	const Date: typeof DateTimeFormat;

	const Timezone: MainDateTimezoneApi;
}
