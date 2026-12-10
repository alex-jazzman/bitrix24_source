import { Loc, Type } from 'main.core';
import { BatchManager } from './batch-manager';

/**
 * Unbinds the checked contacts (companies) from the owner of a client tab of a card.
 * settings.extras = {ownerEntityTypeId, ownerEntityId}.
 *
 * The server cuts the ids into portions itself, so all the ids checked on the page are sent at once.
 * There is no "for all": without the checked ids nothing is sent.
 * Errors of the server, the last required client and the denied update of an item among them,
 * come one per id and are shown by the standard summary panel.
 */
export class BatchClientUnbindManager extends BatchManager
{
	static get messages(): {[messageKey: string]: string}
	{
		return {
			title: Loc.getMessage('CRM_AUTORUN_BATCH_CLIENT_UNBIND_TITLE'),
			summaryCaption: Loc.getMessage('CRM_AUTORUN_BATCH_CLIENT_UNBIND_SUMMARY_CAPTION'),
			summarySucceeded: Loc.getMessage('CRM_AUTORUN_BATCH_CLIENT_UNBIND_SUMMARY_SUCCEEDED'),
			summaryFailed: Loc.getMessage('CRM_AUTORUN_BATCH_CLIENT_UNBIND_SUMMARY_FAILED'),
		};
	}

	static items: {[id: string]: BatchClientUnbindManager} = {};

	static getItem(id: string): ?BatchClientUnbindManager
	{
		return BatchClientUnbindManager.items[id] ?? null;
	}

	static create(id: string, settings: Object): BatchClientUnbindManager
	{
		const self = new BatchClientUnbindManager(id, settings);
		BatchClientUnbindManager.items[self.getId()] = self;

		return self;
	}

	execute(): void
	{
		if (!this.#hasEntityIds())
		{
			return;
		}

		super.execute();
	}

	run(): void
	{
		if (!this.#hasEntityIds())
		{
			return;
		}

		super.run();
	}

	#hasEntityIds(): boolean
	{
		const entityIds = this.getEntityIds();
		if (Type.isArrayFilled(entityIds))
		{
			return true;
		}

		// eslint-disable-next-line no-console
		console.warn(`${this.getEventNamespace()}: nothing to unbind, the checked ids are not set`);

		return false;
	}

	getEventNamespacePostfix(): string
	{
		return 'BatchClientUnbindManager';
	}

	getIdPrefix(): string
	{
		return 'crm_batch_client_unbind_mgr';
	}

	getPrepareActionName(): string
	{
		return 'crm.api.clienttab.unbind.prepare';
	}

	getProcessActionName(): string
	{
		return 'crm.api.clienttab.unbind.process';
	}

	getCancelActionName(): string
	{
		return 'crm.api.clienttab.unbind.cancel';
	}
}
