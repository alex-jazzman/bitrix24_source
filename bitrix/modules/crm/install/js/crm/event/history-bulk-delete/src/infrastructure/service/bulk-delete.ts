import { ajax, bitrix_sessid as getSessid, Type } from 'main.core';
import { type Preparation, type Progress, type Selection, type SelectionMode } from '../../const/types';
import { BulkDeleteError, mapEnvelope, mapPrepared, mapProgress, mapSelection, requireRef } from './mappers';

export class BulkDeleteService
{
	#serviceUrl: string;

	constructor(serviceUrl: string)
	{
		if (!Type.isStringFilled(serviceUrl) || !serviceUrl.startsWith('/') || serviceUrl.startsWith('//')
			|| serviceUrl.includes('?') || serviceUrl.includes('#'))
		{
			throw new BulkDeleteError('INVALID_CONTEXT');
		}

		this.#serviceUrl = serviceUrl;
	}

	async select(renderRef: string, mode: SelectionMode, ids?: number[]): Promise<Selection>
	{
		requireRef(renderRef);
		const data: Record<string, string | number[]> = { renderRef, mode };
		if (mode === 'explicit')
		{
			if (!Type.isArrayFilled(ids) || ids.some((id) => !Number.isSafeInteger(id) || id <= 0)
				|| new Set(ids).size !== ids.length)
			{
				throw new BulkDeleteError('INVALID_SELECTION');
			}

			data.ids = [...ids];
		}
		else if (mode !== 'filter' || !Type.isUndefined(ids))
		{
			throw new BulkDeleteError('INVALID_SELECTION');
		}

		return mapSelection(await this.#post('BULK_DELETE_SELECT', data));
	}

	async prepare(selectionRef: string): Promise<Preparation>
	{
		return mapPrepared(await this.#post('BULK_DELETE_PREPARE', { selectionRef: requireRef(selectionRef) }));
	}

	async start(operationRef: string): Promise<Progress>
	{
		const data = await this.#post('BULK_DELETE_START', { operationRef: requireRef(operationRef) });

		return mapProgress(data, operationRef);
	}

	async step(operationRef: string, stepRef: string): Promise<Progress>
	{
		const data = await this.#post('BULK_DELETE_STEP', {
			operationRef: requireRef(operationRef),
			stepRef: requireRef(stepRef),
		});

		return mapProgress(data, operationRef);
	}

	async cancel(operationRef: string): Promise<Progress>
	{
		const data = await this.#post('BULK_DELETE_CANCEL', { operationRef: requireRef(operationRef) });

		return mapProgress(data, operationRef);
	}

	async #post(action: string, data: Record<string, string | number[]>): Promise<Record<string, unknown>>
	{
		const sessid: unknown = getSessid();
		if (!Type.isStringFilled(sessid))
		{
			throw new BulkDeleteError('INVALID_SESSID');
		}

		let response: unknown = null;
		try
		{
			response = await ajax.promise({
				url: this.#serviceUrl,
				method: 'POST',
				dataType: 'json',
				data: { ACTION: action, ...data, sessid },
			});
		}
		catch
		{
			throw new BulkDeleteError('NETWORK_ERROR');
		}

		if (Type.isNil(response))
		{
			throw new BulkDeleteError('NETWORK_ERROR');
		}

		return mapEnvelope(response);
	}
}
