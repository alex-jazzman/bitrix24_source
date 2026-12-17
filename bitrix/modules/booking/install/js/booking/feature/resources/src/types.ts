import { type ResourceModel } from 'booking.model.resources';

export type ResourceWriteResult = ResourceModel | { errors?: { message: string }[] };

// PeriodNotEmpty is told apart from the other refusals: only that case has something to offer.
export enum SetUnavailabilityOutcome {
	Done = 'done',
	PeriodNotEmpty = 'period-not-empty',
	Failed = 'failed',
}

// `fromTs` is the window the bookings were counted over, not a boundary of the period itself.
export type BookingsInPeriodCount = {
	count: number,
	fromTs: number,
};

// `processed` drives the progress counter; `applied` counts what the server actually changed.
export type BookingsChunkResult = {
	processed: number,
	applied: number,
	cursor: number | null,
	fromTs: number,
	isDone: boolean,
};
