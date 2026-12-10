import { Api, type ApiFailure, getErrorCode } from 'humanresources.hcmlink.api';

import { COMPANY_NOT_FOUND_CODE, DisconnectOutcome, PERMANENT_ERROR_CODES } from '../../const/disconnect';
import { DisconnectNotifier } from '../disconnect-notifier/disconnect-notifier';

// What the scenario asks of the confirmation. The dialog component itself belongs to the layer
// above: the scenario is handed a way to show one, so the confirmation can be replaced without
// touching this file.
export type DisconnectDialogRequest = {
	companyTitle: string,
	triggerElement: HTMLElement | null,
	onConfirm: () => Promise<void>,
	onDismiss: () => void,
};

export type DisconnectIntegrationOptions = {
	showDialog: (request: DisconnectDialogRequest) => void,
};

export type DisconnectScenarioOptions = {
	companyId: number,
	companyTitle: string,
	triggerElement: HTMLElement | null,
	onDisconnected: (companyId: number) => void,
};

export class DisconnectIntegration
{
	#options: DisconnectIntegrationOptions;
	#api: Api = new Api();

	#openDialogs: Set<number> = new Set();
	#activeRequests: Set<number> = new Set();

	constructor(options: DisconnectIntegrationOptions)
	{
		this.#options = options;
	}

	execute(options: DisconnectScenarioOptions): void
	{
		const { companyId, companyTitle, triggerElement } = options;

		if (this.#openDialogs.has(companyId) || this.#activeRequests.has(companyId))
		{
			return;
		}

		// Set before the dialog is shown, so a double click on the menu item opens a single dialog.
		this.#openDialogs.add(companyId);

		this.#options.showDialog({
			companyTitle,
			triggerElement,
			onConfirm: (): Promise<void> => {
				this.#openDialogs.delete(companyId);

				return this.#disconnect(options);
			},
			onDismiss: (): void => {
				this.#openDialogs.delete(companyId);
			},
		});
	}

	// The single disconnect step, shared by the dialog confirmation and the retry action of the
	// failure notification. The request flag guards both entries: one request per company at a time.
	async #disconnect(options: DisconnectScenarioOptions): Promise<void>
	{
		const { companyId, companyTitle, onDisconnected } = options;

		if (this.#activeRequests.has(companyId))
		{
			return;
		}

		const outcome = await this.#sendDisconnect(options);
		if (outcome === DisconnectOutcome.Failed)
		{
			return;
		}

		onDisconnected(companyId);

		if (outcome === DisconnectOutcome.Gone)
		{
			DisconnectNotifier.alreadyDisconnected(companyTitle);

			return;
		}

		DisconnectNotifier.disconnected(companyTitle);
	}

	// The request and nothing else: the work that follows a completed disconnect stays outside, so a
	// failure of it is never reported as a refusal offering to repeat an operation already done.
	async #sendDisconnect(options: DisconnectScenarioOptions): Promise<string>
	{
		const { companyId, companyTitle } = options;

		this.#activeRequests.add(companyId);

		try
		{
			await this.#api.disconnectCompany({ companyId });

			return DisconnectOutcome.Done;
		}
		catch (error)
		{
			// The integration is gone all the same - a parallel action or a call from 1C got there
			// first. The tile goes, and the user is told the disconnect is already done rather than
			// shown a failure of an operation that has in fact happened.
			if (getErrorCode(error) === COMPANY_NOT_FOUND_CODE)
			{
				return DisconnectOutcome.Gone;
			}

			// Server messages are not shown: the user gets one phrase and, where it can help, a retry.
			DisconnectNotifier.failed(companyTitle, this.#resolveRetry(error, options));

			return DisconnectOutcome.Failed;
		}
		finally
		{
			this.#activeRequests.delete(companyId);
		}
	}

	#resolveRetry(error: ApiFailure | null, options: DisconnectScenarioOptions): (() => void) | null
	{
		if (PERMANENT_ERROR_CODES.includes(getErrorCode(error)))
		{
			return null;
		}

		return (): void => {
			void this.#disconnect(options);
		};
	}
}
