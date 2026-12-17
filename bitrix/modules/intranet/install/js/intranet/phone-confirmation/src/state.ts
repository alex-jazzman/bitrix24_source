export const ConfirmationChannel = Object.freeze({
	Call: 'call',
	Sms: 'sms',
});

export type ConfirmationChannel = (typeof ConfirmationChannel)[keyof typeof ConfirmationChannel];

export type NetworkSocketConfig = {
	url: string,
	jsonRpc: boolean,
};

export type CallAttempt = {
	confirmationCallId: string,
	providerPhoneNumber: string,
	expiresAt: number,
	socketConfig: NetworkSocketConfig,
};

export type RequestToken = {
	epoch: number,
	phoneRevision: number,
	channelRevision: number,
};

/**
 * Scenario state shared by the call and the SMS views. A terminal status freezes it: a confirmed
 * factor must not be reopened by a response of an attempt that was still in flight.
 */
export class PhoneConfirmationState
{
	#phoneNumber: string = '';
	#phoneRevision: number = 0;
	#channel: ConfirmationChannel = ConfirmationChannel.Sms;
	#callAttempt: CallAttempt | null = null;
	#smsResendAt: number | null = null;
	#smsWasSent: boolean = false;
	#smsSendError: string | null = null;
	#terminalStatus: ConfirmationChannel | null = null;
	#requestEpoch: number = 0;
	#channelRevision: number = 0;

	getPhoneNumber(): string
	{
		return this.#phoneNumber;
	}

	getPhoneRevision(): number
	{
		return this.#phoneRevision;
	}

	getChannel(): ConfirmationChannel
	{
		return this.#channel;
	}

	getCallAttempt(): CallAttempt | null
	{
		return this.#callAttempt;
	}

	getSmsResendAt(): number | null
	{
		return this.#smsResendAt;
	}

	getSmsSendError(): string | null
	{
		return this.#smsSendError;
	}

	wasSmsSent(): boolean
	{
		return this.#smsWasSent;
	}

	getTerminalStatus(): ConfirmationChannel | null
	{
		return this.#terminalStatus;
	}

	isCompleted(): boolean
	{
		return this.#terminalStatus !== null;
	}

	setPhoneNumber(phoneNumber: string): void
	{
		if (this.isCompleted() || phoneNumber === this.#phoneNumber)
		{
			return;
		}

		this.#phoneNumber = phoneNumber;
		this.#phoneRevision += 1;
		this.#callAttempt = null;
		this.#channelRevision += 1;
		this.#channel = ConfirmationChannel.Sms;
		this.#smsWasSent = false;
		this.#smsSendError = null;
		this.#smsResendAt = null;
	}

	openRequest(): RequestToken
	{
		this.#requestEpoch += 1;

		return {
			epoch: this.#requestEpoch,
			phoneRevision: this.#phoneRevision,
			channelRevision: this.#channelRevision,
		};
	}

	isCurrentRequest(token: RequestToken): boolean
	{
		return token.epoch === this.#requestEpoch && token.phoneRevision === this.#phoneRevision;
	}

	applyCallAttempt(attempt: CallAttempt, token: RequestToken): boolean
	{
		if (this.isCompleted() || !this.isCurrentRequest(token))
		{
			return false;
		}

		this.#callAttempt = attempt;
		if (token.channelRevision === this.#channelRevision)
		{
			this.#channel = ConfirmationChannel.Call;
		}

		return true;
	}

	dropCallAttempt(): void
	{
		if (this.isCompleted())
		{
			return;
		}

		this.#callAttempt = null;
		this.#channelRevision += 1;
		this.#channel = ConfirmationChannel.Sms;
	}

	/**
	 * The attempt outlives the view it was started from, so a late call success still finishes the
	 * scenario the user switched away from.
	 */
	switchToSms(): void
	{
		if (this.isCompleted())
		{
			return;
		}

		this.#channel = ConfirmationChannel.Sms;
		this.#channelRevision += 1;
	}

	selectCall(): void
	{
		if (this.isCompleted())
		{
			return;
		}

		this.#channel = ConfirmationChannel.Call;
		this.#channelRevision += 1;
	}

	/**
	 * Returning to the call view can only continue an attempt that is still live.
	 */
	switchToCall(): boolean
	{
		if (this.isCompleted() || this.#callAttempt === null)
		{
			return false;
		}

		this.#channel = ConfirmationChannel.Call;
		this.#channelRevision += 1;

		return true;
	}

	markSmsSent(smsResendAt: number | null = null): void
	{
		if (this.isCompleted())
		{
			return;
		}

		this.#smsWasSent = true;
		this.#smsSendError = null;
		this.#smsResendAt = smsResendAt;
	}

	markSmsSendFailed(message: string): void
	{
		if (this.isCompleted())
		{
			return;
		}

		this.#smsWasSent = false;
		this.#smsSendError = message;
	}

	setSmsResendAt(smsResendAt: number | null): void
	{
		if (!this.isCompleted())
		{
			this.#smsResendAt = smsResendAt;
		}
	}

	confirm(channel: ConfirmationChannel): boolean
	{
		if (this.isCompleted())
		{
			return false;
		}

		this.#terminalStatus = channel;

		return true;
	}
}
