/* eslint-disable */
type ResourceUnavailabilityInput = {
	unavailableFrom: number | null;
	unavailableUntil: number | null;
};

type UnavailabilityRange = {
	fromTs: number;
	toTs: number;
};

declare namespace BX.Booking.Lib {
	const resourceUnavailability: ResourceUnavailability;

	/**
	 * Boundaries come from the server in seconds; every moment of this API is in milliseconds.
	 * A period still ahead answers isUnavailableNow() no and hits() yes: pick the question you ask.
	 */
	class ResourceUnavailability {
		unavailableRange(resource: ResourceUnavailabilityInput, nowTs: number): UnavailabilityRange | null;
		isUnavailableNow(resource: ResourceUnavailabilityInput, nowTs: number): boolean;
		isUnavailabilityScheduled(resource: ResourceUnavailabilityInput, nowTs: number): boolean;
		hits(fromTs: number, toTs: number, resource: ResourceUnavailabilityInput, nowTs: number): boolean;
		boundaryTsList(resource: ResourceUnavailabilityInput): number[];
	}

	function formatUnavailableFrom(resource: ResourceUnavailabilityInput, timeZone: string): string;

	function formatUnavailableUntil(resource: ResourceUnavailabilityInput, timeZone: string): string;
}
