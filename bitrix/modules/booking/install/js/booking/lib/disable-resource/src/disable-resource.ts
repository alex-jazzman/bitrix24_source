import { Dom, Event, Loc } from 'main.core';
import { Center, type Balloon } from 'ui.notification';

import { Model, TransferIntent } from 'booking.const';
import { bookingStore } from 'booking.lib.store';
import { calendarFeature } from 'booking.feature.calendar';
import { resourceFeature, SetUnavailabilityOutcome, type BookingsChunkResult } from 'booking.feature.resources';
import { formatUnavailableFrom, formatUnavailableUntil } from 'booking.lib.resource-unavailability';
import { type BookingModel } from 'booking.model.bookings';
import { type ResourceModel } from 'booking.model.resources';

import { ChunkProgress } from './chunk-progress';
import { ChunkOutcome, ChunkRunner, type ChunkRunResult } from './chunk-runner';
import { BookingsResolution, DisableConfirmation } from './disable-confirmation';
import { UnavailabilityPopup } from './unavailability-popup';

const millisecondsInSecond = 1000;
const secondsToDisable = 5;
const cancelActionId = 'cancel';

// `#windowFromTs` is the window the server counted the bookings over, not a boundary of the period.
export class DisableResource
{
	#resourceId: number;
	#fromTs: number | null = null;
	#untilTs: number | null = null;
	#windowFromTs: number | null = null;
	#isCountdownOver: boolean = false;
	#balloon: Balloon | null = null;
	#secondsLeft: number = 0;
	#countdownInterval: number | null = null;
	#periodBookingIds: number[] = [];

	constructor(resourceId: number)
	{
		this.#resourceId = resourceId;
	}

	async run(bindElement: HTMLElement): Promise<void>
	{
		await this.#leaveTransferMode();

		if (!this.#resource)
		{
			return;
		}

		const period = await UnavailabilityPopup.show({
			bindElement,
			timeZone: this.#timeZone,
		});

		if (period === null)
		{
			return;
		}

		this.#fromTs = period.fromTs === null ? null : Math.round(period.fromTs / millisecondsInSecond);
		this.#untilTs = Math.round(period.untilTs / millisecondsInSecond);

		const hasBookings = await this.#hasBookingsInPeriod();
		if (hasBookings === null)
		{
			this.#notify(Loc.getMessage('BOOKING_RESOURCE_DISABLE_FAILED') as string);

			return;
		}

		if (!hasBookings)
		{
			await this.#applyUnavailability();

			return;
		}

		await this.#resolveBookingsInPeriod();
	}

	async runAfterMoveBookings(): Promise<void>
	{
		const $store = bookingStore.get();

		this.#fromTs = $store.getters[`${Model.Filter}/transferFromTs`];
		this.#untilTs = $store.getters[`${Model.Filter}/transferUntilTs`];

		await this.#leaveTransferMode();

		if (this.#untilTs === null)
		{
			return;
		}

		const hasBookings = await this.#hasBookingsInPeriod();
		if (hasBookings !== false)
		{
			return;
		}

		await this.#confirmAfterMoveBookings();
	}

	async enable(): Promise<void>
	{
		const isEnabled = await resourceFeature.clearUnavailability(this.#resourceId);

		if (!isEnabled)
		{
			this.#notify(Loc.getMessage('BOOKING_RESOURCE_ENABLE_FAILED') as string);
		}
	}

	get #resource(): ResourceModel | null
	{
		return this.#getResource(this.#resourceId);
	}

	#getResource(resourceId: number): ResourceModel | null
	{
		return bookingStore.get().getters[`${Model.Resources}/getById`](resourceId) ?? null;
	}

	get #timeZone(): string
	{
		return bookingStore.get().getters[`${Model.Interface}/timezone`];
	}

	get #messageBalloonId(): string
	{
		return `booking-notify-disable-resource-${this.#resourceId}`;
	}

	// An id already on the screen is reused with the events it was made with, so the countdown keeps its own.
	get #countdownBalloonId(): string
	{
		return `booking-notify-disable-resource-countdown-${this.#resourceId}`;
	}

	// A balloon of its own too: the closing message would race the countdown still animating out.
	get #progressBalloonId(): string
	{
		return `booking-notify-disable-resource-progress-${this.#resourceId}`;
	}

	async #hasBookingsInPeriod(): Promise<boolean | null>
	{
		try
		{
			return await resourceFeature.hasBookingsInPeriod(this.#resourceId, this.#fromTs, this.#untilTs as number);
		}
		catch (error)
		{
			console.error('DisableResource: hasBookingsInPeriod error', error);

			return null;
		}
	}

	async #countBookingsInPeriod(): Promise<number | null>
	{
		try
		{
			const { count, fromTs } = await resourceFeature.countBookingsInPeriod(
				this.#resourceId,
				this.#fromTs,
				this.#untilTs as number,
			);

			this.#windowFromTs = fromTs;

			return count;
		}
		catch (error)
		{
			console.error('DisableResource: countBookingsInPeriod error', error);

			return null;
		}
	}

	// The command refuses a period that still holds a booking: the resource stays open while it is sorted out.
	async #applyUnavailability(): Promise<void>
	{
		const outcome = await resourceFeature.setUnavailability(this.#resourceId, this.#fromTs, this.#untilTs as number);

		if (outcome === SetUnavailabilityOutcome.Done)
		{
			this.#notify(this.#periodMessage('BOOKING_RESOURCE_DISABLE_DONE'));

			return;
		}

		this.#notify(
			outcome === SetUnavailabilityOutcome.PeriodNotEmpty
				? this.#periodMessage('BOOKING_RESOURCE_DISABLE_PERIOD_NOT_EMPTY')
				: Loc.getMessage('BOOKING_RESOURCE_DISABLE_FAILED') as string,
		);
	}

	async #confirmAfterMoveBookings(): Promise<void>
	{
		const isConfirmed = await DisableConfirmation.confirmAfterMoveBookings(
			this.#resourceId,
			this.#periodMessage('BOOKING_RESOURCE_DISABLE_CONFIRM_AFTER_MOVE_TEXT'),
		);

		if (isConfirmed)
		{
			await this.#applyUnavailability();
		}
	}

	async #resolveBookingsInPeriod(): Promise<void>
	{
		const { resolution, replacementResourceId } = await DisableConfirmation.confirmMoveBookings(
			this.#resourceId,
			this.#periodMessage('BOOKING_RESOURCE_DISABLE_BOOKINGS_IN_PERIOD'),
			this.#timeZone,
		);

		switch (resolution)
		{
			case BookingsResolution.Transfer:
				await this.#runTransfer(replacementResourceId as number);
				break;
			case BookingsResolution.Manual:
				await this.#enterTransferMode(TransferIntent.Disable);
				break;
			case BookingsResolution.Delete:
				this.#runCancellableDisabling();
				break;
			default:
				break;
		}
	}

	async #runTransfer(targetResourceId: number): Promise<void>
	{
		const total = await this.#countBookingsInPeriod();
		if (total === null)
		{
			this.#notify(Loc.getMessage('BOOKING_RESOURCE_DISABLE_FAILED') as string);

			return;
		}

		const { outcome, processed, applied } = await this.#runChunks(
			total,
			'BOOKING_RESOURCE_DISABLE_PROGRESS_TRANSFER',
			(cursor: number | null, fromTs: number) => resourceFeature.transferBookingsChunk({
				resourceId: this.#resourceId,
				targetResourceId,
				untilTs: this.#untilTs as number,
				afterBookingId: cursor,
				fromTs,
			}),
		);

		if (outcome === ChunkOutcome.Failed)
		{
			this.#notify(Loc.getMessage('BOOKING_RESOURCE_DISABLE_FAILED') as string);

			return;
		}

		if (outcome === ChunkOutcome.Stalled)
		{
			await this.#resolveBusyReplacement(targetResourceId);

			return;
		}

		await this.#finishTransfer(outcome, processed - applied);
	}

	async #finishTransfer(outcome: ChunkOutcome, remaining: number): Promise<void>
	{
		if (outcome === ChunkOutcome.Stopped)
		{
			this.#notify(Loc.getMessage('BOOKING_RESOURCE_DISABLE_STOPPED_TRANSFER') as string);

			await this.#enterTransferMode(TransferIntent.Disable);

			return;
		}

		if (remaining === 0)
		{
			await this.#confirmAfterMoveBookings();

			return;
		}

		await this.#resolveRemainder();
	}

	async #resolveRemainder(): Promise<void>
	{
		const { resolution } = await DisableConfirmation.confirmRemainder(this.#resourceId);

		if (resolution === BookingsResolution.Manual)
		{
			await this.#enterTransferMode(TransferIntent.Disable);
		}
		else if (resolution === BookingsResolution.Delete)
		{
			this.#runCancellableDisabling();
		}
	}

	async #resolveBusyReplacement(targetResourceId: number): Promise<void>
	{
		const { resolution, replacementResourceId } = await DisableConfirmation.confirmBusyReplacement(
			this.#resourceId,
			this.#getResource(targetResourceId)?.name ?? '',
			this.#timeZone,
		);

		if (resolution === BookingsResolution.Transfer)
		{
			await this.#runTransfer(replacementResourceId as number);

			return;
		}

		await this.#enterTransferMode(TransferIntent.Disable);
	}

	async #removeBookingsInPeriod(): Promise<void>
	{
		const total = await this.#countBookingsInPeriod();
		if (total === null)
		{
			this.#unmarkPeriodBookings();
			this.#notify(Loc.getMessage('BOOKING_RESOURCE_DISABLE_FAILED') as string);

			return;
		}

		const { outcome } = await this.#runChunks(
			total,
			'BOOKING_RESOURCE_DISABLE_PROGRESS_DELETE',
			(cursor: number | null, fromTs: number) => resourceFeature.removeBookingsChunk({
				resourceId: this.#resourceId,
				untilTs: this.#untilTs as number,
				afterBookingId: cursor,
				fromTs,
			}),
		);

		this.#unmarkPeriodBookings();

		if (outcome === ChunkOutcome.Done)
		{
			await this.#applyUnavailability();

			return;
		}

		this.#notify(
			outcome === ChunkOutcome.Stopped
				? Loc.getMessage('BOOKING_RESOURCE_DISABLE_STOPPED_DELETE') as string
				: Loc.getMessage('BOOKING_RESOURCE_DISABLE_FAILED') as string,
		);
	}

	#runChunks(
		total: number,
		messageId: string,
		runChunk: (cursor: number | null, fromTs: number) => Promise<BookingsChunkResult | null>,
	): Promise<ChunkRunResult>
	{
		return new ChunkRunner({
			total,
			fromTs: this.#windowFromTs as number,
			progress: new ChunkProgress({ id: this.#progressBalloonId, messageId }),
			runChunk: async (cursor: number | null, fromTs: number) => {
				const chunk = await runChunk(cursor, fromTs);

				await this.#refreshPeriodViews();

				return chunk;
			},
		}).run();
	}

	// The initiator gets no push updates, and the cache goes first or the counter answers its old number.
	async #refreshPeriodViews(): Promise<void>
	{
		const fields = bookingStore.get().getters[`${Model.Filter}/fields`];

		calendarFeature.clearFilterCache();

		await Promise.all([
			calendarFeature.loadBookingsDateCount(fields, true),
			calendarFeature.loadFilterMarks(fields),
		]);
	}

	async #enterTransferMode(intent: TransferIntent): Promise<void>
	{
		await bookingStore.get().dispatch(`${Model.Filter}/setDeletingResourceFilter`, {
			resourceId: this.#resourceId,
			fromTs: this.#fromTs,
			untilTs: this.#untilTs,
			intent,
		});
	}

	async #leaveTransferMode(): Promise<void>
	{
		const $store = bookingStore.get();

		if ($store.getters[`${Model.Filter}/isDeletingResourceFilterMode`])
		{
			await Promise.all([
				$store.dispatch(`${Model.Filter}/clearFilter`),
				$store.dispatch(`${Model.Interface}/setPinnedResourceIds`, []),
			]);
		}
	}

	#runCancellableDisabling(): void
	{
		// A countdown already on the screen closes only for the run that started it; a second one would never stop.
		if (Center.getBalloonById(this.#countdownBalloonId) !== null)
		{
			return;
		}

		this.#secondsLeft = secondsToDisable;
		this.#periodBookingIds = this.#getPeriodBookingIds();

		this.#balloon = Center.notify({
			id: this.#countdownBalloonId,
			content: this.#getBalloonTitle(),
			actions: [
				{
					id: cancelActionId,
					title: Loc.getMessage('BOOKING_RESOURCE_DISABLE_BALLOON_CANCEL') as string,
					events: {
						mouseup: this.#cancelDisabling,
						keydown: this.#onCancelActionKeyDown,
						keyup: this.#onCancelActionKeyUp,
					},
				},
			],
			events: {
				onClose: this.#onBalloonClose,
			},
		}) ?? null;

		Dom.attr(this.#balloon?.getContainer(), 'data-testid', 'booking-resource-disable-countdown');
		this.#prepareCancelAction();

		if (this.#balloon)
		{
			Event.bind(document, 'keydown', this.#onCountdownKeyDown);
		}

		this.#runCountdown();
	}

	// `ui.notification` renders an action as a bare `<span>`, so the role and the tab stop go on it here.
	#prepareCancelAction(): void
	{
		const action = this.#balloon?.getAction(cancelActionId)?.getContainer();
		if (!action)
		{
			return;
		}

		Dom.attr(action, 'data-testid', 'booking-resource-disable-countdown-cancel');
		Dom.attr(action, 'role', 'button');
		Dom.attr(action, 'tabindex', '0');
	}

	// Escape reaches the cancellation without tabbing to the balloon at all.
	#onCountdownKeyDown = (event: globalThis.Event): void => {
		if ((event as KeyboardEvent).key === 'Escape')
		{
			this.#cancelDisabling();
		}
	};

	#onCancelActionKeyDown = (event: globalThis.Event): void => {
		if ((event as KeyboardEvent).key === ' ')
		{
			event.preventDefault();
		}
	};

	#onCancelActionKeyUp = (event: globalThis.Event): void => {
		const { key } = event as KeyboardEvent;

		if (key === 'Enter' || key === ' ')
		{
			this.#cancelDisabling();
		}
	};

	#runCountdown(): void
	{
		if (this.#periodBookingIds.length > 0)
		{
			void bookingStore.get().dispatch(`${Model.Interface}/addDeletingBooking`, this.#periodBookingIds);
		}

		this.#countdownInterval = setInterval(() => {
			this.#secondsLeft--;

			this.#balloon?.update({ content: this.#getBalloonTitle() });

			if (this.#secondsLeft <= 0)
			{
				this.#isCountdownOver = true;
				this.#balloon?.close();
			}
		}, millisecondsInSecond);
	}

	// These marks are what the grid draws and not what the server deletes, so the beginning is raised to now.
	#getPeriodBookingIds(): number[]
	{
		const nowTs = Date.now();
		const fromTs = Math.max((this.#fromTs ?? 0) * millisecondsInSecond, nowTs);

		const bookings: BookingModel[] = bookingStore.get().getters[`${Model.Bookings}/getByIntervalAndResources`](
			fromTs,
			(this.#untilTs as number) * millisecondsInSecond,
			[this.#resourceId],
		);

		return bookings.map((booking: BookingModel) => booking.id);
	}

	#getBalloonTitle(): string
	{
		return Loc.getMessage('BOOKING_RESOURCE_DISABLE_BALLOON_TEXT', {
			'#COUNTDOWN#': String(this.#secondsLeft),
		}) as string;
	}

	#cancelDisabling = (): void => {
		this.#balloon?.close();
	};

	// Only the countdown running out starts the removal; every other way out of the balloon cancels.
	#onBalloonClose = (): void => {
		Event.unbind(document, 'keydown', this.#onCountdownKeyDown);
		clearInterval(this.#countdownInterval as number);
		this.#countdownInterval = null;

		if (!this.#isCountdownOver)
		{
			this.#unmarkPeriodBookings();

			return;
		}

		this.#isCountdownOver = false;
		void this.#removeBookingsInPeriod();
	};

	#unmarkPeriodBookings(): void
	{
		if (this.#periodBookingIds.length > 0)
		{
			void bookingStore.get().dispatch(`${Model.Interface}/removeDeletingBooking`, this.#periodBookingIds);
		}
	}

	// A period still ahead needs both boundaries, or "until Friday" reads as "closed from now".
	#periodMessage(messageId: string): string
	{
		const period = { unavailableFrom: this.#fromTs, unavailableUntil: this.#untilTs };

		if (this.#fromTs === null || this.#fromTs * millisecondsInSecond <= Date.now())
		{
			return Loc.getMessage(messageId, {
				'#DATE_TIME#': formatUnavailableUntil(period, this.#timeZone),
			}) as string;
		}

		return Loc.getMessage(`${messageId}_SCHEDULED`, {
			'#DATE_FROM#': formatUnavailableFrom(period, this.#timeZone),
			'#DATE_TO#': formatUnavailableUntil(period, this.#timeZone),
		}) as string;
	}

	#notify(content: string): void
	{
		// A balloon that is already on the screen is reused, and the call answers with nothing then.
		const balloon = Center.notify({ id: this.#messageBalloonId, content })
			?? Center.getBalloonById(this.#messageBalloonId);

		Dom.attr(balloon?.getContainer(), 'data-testid', 'booking-resource-disable-notification');
	}
}
