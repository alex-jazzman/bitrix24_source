/* eslint-disable */
declare namespace BX.Booking.Lib {
	class RequestCache<T> {
		get(key: string, start: () => Promise<T>): Promise<T>;
		restart(key: string, start: () => Promise<T>): Promise<T>;
		isLast(key: string): boolean;
		clear(): void;
	}
}
