import { type OffsetInterface } from './offset';

type MainDateTimezoneInstance = { [Key in never]: never };

type MainDateTimezoneClass = {
	new (): MainDateTimezoneInstance;
	readonly prototype: MainDateTimezoneInstance;
	getDate(utcTimestamp?: number | null): Date;
	getTimestamp(): number;
};

export type MainDateTimezoneApi = Readonly<{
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
