import { ajax } from 'main.core';

import { type ContractResponse, type Selection } from '../types/contracts';
import { type AjaxClient } from './catalog-service';

export class VersionSelectionService
{
	#action: string;
	#client: AjaxClient;

	constructor(action: string, client: AjaxClient = ajax)
	{
		this.#action = action;
		this.#client = client;
	}

	async verify(
		choice: { documentId: number; versionId: number },
		expectedSourceRevision: number | null,
	): Promise<Selection | null>
	{
		if (
			expectedSourceRevision !== null
			&& (!Number.isSafeInteger(expectedSourceRevision) || expectedSourceRevision < 0)
		)
		{
			throw new TypeError('Invalid expectedSourceRevision');
		}

		const response = await this.#client.runAction(this.#action, {
			data: { documentId: choice.documentId, versionId: choice.versionId, expectedSourceRevision },
		});
		const outer = response as { data?: unknown; errors?: unknown };
		const inner = outer?.data as { data?: unknown; errors?: unknown } | undefined;
		const envelope = (Array.isArray(inner?.errors) ? inner : outer) as ContractResponse<Selection>;
		if (!envelope || !Array.isArray(envelope.errors))
		{
			throw new TypeError('Invalid version selection response');
		}

		return envelope.errors.length === 0 ? envelope.data : null;
	}
}
