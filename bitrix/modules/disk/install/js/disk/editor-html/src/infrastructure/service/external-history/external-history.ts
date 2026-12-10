import { ajax, Type } from 'main.core';

import { type HtmlEditorSource } from '../../../editor-application';

type HistoryRequest = {
	id: string,
	path: string,
	direction: 'undo' | 'redo',
	baseVersion: string,
	targetVersion: string,
};
type HistoryResult = { ok: true, version: string }
	| { ok: false, code: 'not-found' | 'write-rejected' | 'adapter-error' };
type RunAction = (action: string, options: { data: Record<string, unknown> }) => Promise<unknown>;

export function createHistoryStepId(beforeVersionId: number, afterVersionId: number): string
{
	return `disk-html:${beforeVersionId}:${afterVersionId}`;
}

export class ExternalHistory
{
	#source: HtmlEditorSource;
	#runAction: RunAction;

	constructor(source: HtmlEditorSource, runAction: RunAction = ajax.runAction.bind(ajax))
	{
		this.#source = { ...source };
		this.#runAction = runAction;
	}

	execute = async ({ id, path, direction, baseVersion, targetVersion }: HistoryRequest): Promise<HistoryResult> => {
		const match = /^disk-html:([1-9]\d*):([1-9]\d*)$/.exec(id);
		if (path !== 'index.html' || (direction !== 'undo' && direction !== 'redo') || match === null)
		{
			return { ok: false, code: 'not-found' };
		}

		if (!/^[\da-f]{12}$/.test(baseVersion))
		{
			return { ok: false, code: 'write-rejected' };
		}
		const beforeVersionId = Number(match[1]);
		const afterVersionId = Number(match[2]);
		if (!Number.isSafeInteger(beforeVersionId) || !Number.isSafeInteger(afterVersionId)
			|| id !== createHistoryStepId(beforeVersionId, afterVersionId))
		{
			return { ok: false, code: 'not-found' };
		}

		const versionId = direction === 'undo' ? beforeVersionId : afterVersionId;
		const { fileId, uniqueCode } = this.#source;
		try
		{
			const response = uniqueCode
				? await this.#runAction('disk.api.unifiedlinkactions.restoreFromVersion', {
					data: { uniqueCode, versionId, expectedBaseVersion: baseVersion },
				})
				: await this.#runAction('disk.api.file.restoreFromVersion', {
					data: { fileId, versionId, expectedBaseVersion: baseVersion },
				});

			return Type.isPlainObject(response) && response.status === 'success' && Type.isPlainObject(response.data)
				? { ok: true, version: targetVersion }
				: { ok: false, code: 'adapter-error' };
		}
		catch (error)
		{
			if (Type.isPlainObject(error) && error.status === 'error' && Type.isArrayFilled(error.errors)
				&& !error.errors.some((item: unknown) => Type.isPlainObject(item) && item.code === 'NETWORK_ERROR'))
			{
				return { ok: false, code: 'write-rejected' };
			}

			return { ok: false, code: 'adapter-error' };
		}
	};
}
