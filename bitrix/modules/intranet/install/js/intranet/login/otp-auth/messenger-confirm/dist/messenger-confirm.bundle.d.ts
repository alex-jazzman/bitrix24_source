/* eslint-disable */
type RuntimeOptions = {
	events?: RuntimeEvents;
};

type RuntimeEvents = {
	onAttempt?: (attempt: AttemptSnapshot) => void;
	onFailure?: (status: FailedStatus) => void;
	onError?: (error: ErrorSnapshot) => void;
	onConfirmed?: (code: string) => void;
};

type AttemptSnapshot = {
	status: typeof BX.Intranet.Login.MessengerConfirm.MessengerConfirmStatus.Pending;
	expiresAt: number;
	resendAvailableAt: number;
};

type MessengerConfirmStatus = (typeof BX.Intranet.Login.MessengerConfirm.MessengerConfirmStatus)[keyof typeof BX.Intranet.Login.MessengerConfirm.MessengerConfirmStatus];

type FailedStatus = Exclude<BX.Intranet.Login.MessengerConfirm.MessengerConfirmStatus, 'pending' | 'confirmed'>;

type ErrorSnapshot = {
	code: BX.Intranet.Login.MessengerConfirm.MessengerConfirmErrorCode;
	message: string | null;
	resendAvailableAt: number | null;
	isAttemptKept: boolean;
};

type MessengerConfirmErrorCode = (typeof BX.Intranet.Login.MessengerConfirm.MessengerConfirmErrorCode)[keyof typeof BX.Intranet.Login.MessengerConfirm.MessengerConfirmErrorCode];

declare namespace BX.Intranet.Login.MessengerConfirm {
	/**
	 * Lifecycle of the messenger confirmation: creates a request, reads its status behind every trigger
	 * of the coordinator and finishes the login once with the code of the latest answer. It owns no
	 * markup and reaches the screen through the events only.
	 */
	class MessengerConfirmRuntime {
		constructor(options?: RuntimeOptions);
		/**
		 * Creates a new request: the first one or a resend. The previous attempt is still read until the new
		 * request exists, and it is kept when the creation fails; once replaced, its late answers are ignored.
		 */
		start(): Promise<void>;
		/**
		 * Leaves the method: stops every trigger and cancels a pending request. A request that the server
		 * reports as already confirmed still finishes the login with the code of a fresh status read.
		 * Never rejects: a failed cancellation must not block the transition.
		 */
		cancel(): Promise<void>;
	}

	const MessengerConfirmStatus: Readonly<{
		Pending: "pending";
		Confirmed: "confirmed";
		Declined: "declined";
		Expired: "expired";
		Cancelled: "cancelled";
	}>;

	const MessengerConfirmErrorCode: Readonly<{
		RateLimited: "rate_limited";
		Unavailable: "unavailable";
		Forbidden: "forbidden";
		NotFound: "not_found";
		DeliveryFailed: "delivery_failed";
		Unknown: "unknown";
	}>;
}
