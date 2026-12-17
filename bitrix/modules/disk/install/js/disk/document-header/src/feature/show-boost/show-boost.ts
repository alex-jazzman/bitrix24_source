/** Legacy address retained for compatibility with existing header payloads. */
export type UserOptionAddress = {
	category: string,
	name: string,
};

/** Legacy promotional fields retained for compatibility. */
export type SessionBoostContext = {
	shouldShowWidgetInstantly: boolean,
	widgetViewOption: UserOptionAddress,
};

export type ShowBoostRequest = {
	containerId: string,
	sessionBoost: SessionBoostContext | null,
	isCancelled: () => boolean,
};

/** @deprecated Document session boost details are available in My Plan. */
export function showBoost(_request: ShowBoostRequest): Promise<void>
{
	return Promise.resolve();
}
