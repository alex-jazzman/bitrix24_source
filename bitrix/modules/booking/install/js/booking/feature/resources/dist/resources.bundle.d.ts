/* eslint-disable */
type ResourceWriteResult = BX.Booking.Model.ResourceModel | {
	errors?: {
		message: string;
	}[];
};

type BookingsInPeriodCount = {
	count: number;
	fromTs: number;
};

type BookingsChunkResult = {
	processed: number;
	applied: number;
	cursor: number | null;
	fromTs: number;
	isDone: boolean;
};

declare namespace BX.Booking.Feature {
	const resourceFeature: ResourceFeature;

	class ResourceFeature {
		add(resource: BX.Booking.Model.ResourceModelWithFile, sourceResourceId?: number | null): Promise<ResourceWriteResult>;
		update(resource: BX.Booking.Model.ResourceModelWithFile): Promise<ResourceWriteResult>;
		delete(resourceId: number, withFutureBookings?: boolean): Promise<void>;
		hasFutureBookings(resourceId: number): Promise<boolean>;
		hasBookingsInPeriod(resourceId: number, fromTs: number | null, untilTs: number): Promise<boolean>;
		countBookingsInPeriod(resourceId: number, fromTs: number | null, untilTs: number): Promise<BookingsInPeriodCount>;
		setUnavailability(resourceId: number, fromTs: number | null, untilTs: number): Promise<SetUnavailabilityOutcome>;
		transferBookingsChunk(request: BX.Booking.Infrastructure.Service.ResourceTransferChunkRequest): Promise<BookingsChunkResult | null>;
		removeBookingsChunk(request: BX.Booking.Infrastructure.Service.ResourceChunkRequest): Promise<BookingsChunkResult | null>;
		clearUnavailability(resourceId: number): Promise<boolean>;
		applyUnavailability(resourceId: number, unavailableFrom: number | null, unavailableUntil: number | null): void;
		loadResourceSkuRelations(): Promise<void>;
		updateResourceSkuRelations(resources: (BX.Booking.Model.ResourceSkuRelationsModel | BX.Booking.Model.ResourceModel)[]): Promise<void>;
		applyPulledNewResource(resourceDto: BX.Booking.Infrastructure.Service.ResourceDto): Promise<void>;
		applyPulledResource(resourceDto: BX.Booking.Infrastructure.Service.ResourceDto): void;
		applyPulledResourceDeletion(id: number): void;
	}

	enum SetUnavailabilityOutcome {
		Done = "done",
		PeriodNotEmpty = "period-not-empty",
		Failed = "failed"
	}
}
