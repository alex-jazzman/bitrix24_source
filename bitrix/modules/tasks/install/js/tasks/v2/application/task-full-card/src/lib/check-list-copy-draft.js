import {
	CopyErrorCode,
	getCopyErrorPresentation,
	type CopyErrorPresentation,
	type CopyTargetConfig,
} from 'tasks.v2.component.fields.check-list';
import { type CheckListCopyDraftPayload } from 'tasks.v2.provider.service.check-list-service';
import { type CheckListCopyDraft } from 'tasks.v2.model.interface';
import { type TaskModel } from 'tasks.v2.model.tasks';

import { hasUserChanges } from './has-user-changes';

export const CopyDraftAction = Object.freeze({
	Ignore: 'ignore',
	Refuse: 'refuse',
	Register: 'register',
});

export type CopyDraftReceipt = {
	action: string,
	errorCode: ?string,
	rootId: ?string,
};

type CopyDraftReceiptParams = {
	draft: ?CheckListCopyDraftPayload,
	task: ?TaskModel,
	targetConfig: ?CopyTargetConfig,
	hasOpenDraft: boolean,
	isUnmounted: boolean,
};

type CopyDraftRefusalParams = {
	draft: ?CheckListCopyDraftPayload,
	errorCode: string,
	targetConfig: ?CopyTargetConfig,
	isUnmounted: boolean,
};

type HasChangesParams = {
	hasOpenDraft: boolean,
	isEdit: boolean,
	task: ?TaskModel,
	taskInitial: ?TaskModel,
};

export function hasOpenCopyDraft(
	copyDrafts: ?{ [entityId: number | string]: CheckListCopyDraft },
	entityId: number | string,
): boolean
{
	return Boolean(copyDrafts?.[entityId]);
}

export function canReceiveCopyDraft(targetConfig: ?CopyTargetConfig, task: ?TaskModel): boolean
{
	return targetConfig?.canReceive(task) === true;
}

export function resolveCopyDraftReceipt(params: CopyDraftReceiptParams): CopyDraftReceipt
{
	const { draft, task, targetConfig, hasOpenDraft, isUnmounted } = params;

	if (!draft || isUnmounted)
	{
		return { action: CopyDraftAction.Ignore, errorCode: null, rootId: null };
	}

	if (!canReceiveCopyDraft(targetConfig, task))
	{
		return refuse(CopyErrorCode.AccessDenied);
	}

	if (hasOpenDraft)
	{
		return refuse(CopyErrorCode.CopyFailed);
	}

	return { action: CopyDraftAction.Register, errorCode: null, rootId: draft.rootId };
}

export function resolveCopyDraftRefusal(params: CopyDraftRefusalParams): ?CopyErrorPresentation
{
	const { draft, errorCode, targetConfig, isUnmounted } = params;

	if (!draft || isUnmounted)
	{
		return null;
	}

	return getCopyErrorPresentation({ code: errorCode, message: '' }, targetConfig);
}

export function resolveHasChanges(params: HasChangesParams): boolean
{
	const { hasOpenDraft, isEdit, task, taskInitial } = params;

	if (hasOpenDraft)
	{
		return true;
	}

	return !isEdit && hasUserChanges(task, taskInitial);
}

function refuse(errorCode: string): CopyDraftReceipt
{
	return { action: CopyDraftAction.Refuse, errorCode, rootId: null };
}
