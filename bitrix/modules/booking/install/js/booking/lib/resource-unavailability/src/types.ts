export type ResourceUnavailabilityInput = {
	unavailableFrom: number | null,
	unavailableUntil: number | null,
};

export type UnavailabilityRange = {
	fromTs: number,
	toTs: number,
};
