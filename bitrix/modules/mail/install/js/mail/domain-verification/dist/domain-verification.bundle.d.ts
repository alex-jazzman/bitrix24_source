/* eslint-disable */
type Options = {
	container: HTMLElement;
	initialStatus?: StatusResponse;
};

type StatusResponse = {
	status: 'available' | 'unavailable';
	items: DomainItem[];
	nextAttemptAt: string | null;
	nextCursor: string | null;
};

type DomainItem = {
	domain: string;
	status: 'waiting' | 'unavailable';
	verifiedAt: null;
};

declare namespace BX.Mail {
	class DomainVerification {
		constructor({ container, initialStatus }: Options);
		show(): void;
		destroy(): void;
	}
}
