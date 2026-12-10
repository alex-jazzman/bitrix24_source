export type DomainItem = { domain: string, status: 'waiting' | 'unavailable', verifiedAt: null };

export type StatusResponse = {
	status: 'available' | 'unavailable',
	items: DomainItem[],
	nextAttemptAt: string | null,
	nextCursor: string | null,
};

export type RefreshResponse = {
	status: 'refreshed' | 'busy' | 'throttled' | 'failed' | 'not_due',
	refreshedAt: string | null,
	nextAttemptAt: string | null,
	errorCode: string | null,
};
