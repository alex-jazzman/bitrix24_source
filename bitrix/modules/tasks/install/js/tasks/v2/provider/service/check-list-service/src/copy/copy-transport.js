import { Endpoint } from 'tasks.v2.const';
import { idUtils, type TaskId } from 'tasks.v2.lib.id-utils';

import { type CheckListModel } from 'tasks.v2.model.check-list';
import { type CheckListCopyDraft } from 'tasks.v2.model.interface';

import { titleForRequest } from './copy-draft-builder';
import { TemplateCopyTransport } from './copy-transport-template';

export type CopyTransport = {
	endpoint: string,
	targetParam: string,
	sourceParam: string,
	optionalFields: string[],
};

export type CopyDraftError = {
	code: string,
	message: string,
};

export type CopyDraftResult = {
	status: string,
	error: ?CopyDraftError,
};

export const CopyDraftStatus = Object.freeze({
	Success: 'success',
	NotSent: 'notSent',
	Error: 'error',
});

const COPY_TRANSPORTS: { [key: string]: CopyTransport } = Object.freeze({
	task: Object.freeze({
		endpoint: Endpoint.CheckListCopy,
		targetParam: 'task',
		sourceParam: 'sourceTask',
		optionalFields: Object.freeze(['skipNotification', 'baseRevision']),
	}),
	template: TemplateCopyTransport,
});

const NETWORK_ERROR_CODE = 'NETWORK_ERROR';

export function resolveCopyTransport(entityId: TaskId): ?CopyTransport
{
	return COPY_TRANSPORTS[copyTransportKey(entityId)] ?? null;
}

function copyTransportKey(entityId: TaskId): string
{
	return idUtils.isTemplate(entityId) ? 'template' : 'task';
}

type CopyRequestParams = {
	targetEntityId: TaskId,
	checklist: Object[],
	draft: CheckListCopyDraft,
	optional: { [field: string]: mixed },
};

export function buildCopyRequest(
	transport: CopyTransport,
	{ targetEntityId, checklist, draft, optional }: CopyRequestParams,
): Object
{
	const payload = {
		[transport.targetParam]: {
			id: idUtils.unbox(targetEntityId),
			checklist,
		},
		[transport.sourceParam]: {
			id: idUtils.unbox(draft.sourceEntityId),
		},
		sourceCheckListId: draft.sourceCheckListId,
	};

	transport.optionalFields.forEach((field: string) => {
		if (optional[field] !== undefined)
		{
			payload[field] = optional[field];
		}
	});

	return payload;
}

export function applyCopyTitle(checkLists: CheckListModel[], draft: CheckListCopyDraft): CheckListModel[]
{
	return checkLists.map((item: CheckListModel) => (
		item.id === draft.rootId ? { ...item, title: titleForRequest(item, draft) } : item
	));
}

export function toCopyError(error: ?{ errors?: { code: string, message: string }[], message?: string }): CopyDraftError
{
	const [firstError] = error?.errors ?? [];

	return {
		code: firstError?.code ?? NETWORK_ERROR_CODE,
		message: firstError?.message ?? error?.message ?? '',
	};
}
