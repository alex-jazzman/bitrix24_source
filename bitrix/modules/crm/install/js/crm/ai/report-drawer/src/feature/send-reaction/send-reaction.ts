import { Type } from 'main.core';
import { sendData, type AnalyticsOptions } from 'ui.analytics';

export type ReactionType = 'like' | 'dislike';
export type ReactionContext = 'extract_fields' | 'call_scoring' | 'summary' | 'transcription';

type CrmEntityType = {
	isDefined: (entityTypeId: number) => boolean;
	resolveName: (entityTypeId: number) => string;
	isDynamicTypeByName: (entityTypeName: string) => boolean;
};

function getEntitySection(ownerTypeId: number): string | null
{
	if (!Type.isInteger(ownerTypeId))
	{
		return null;
	}

	const crmEntityType = (BX as unknown as { CrmEntityType: CrmEntityType }).CrmEntityType;
	if (!crmEntityType.isDefined(ownerTypeId))
	{
		return null;
	}

	const entityTypeName = crmEntityType.resolveName(ownerTypeId);
	const section = crmEntityType.isDynamicTypeByName(entityTypeName)
		? 'dynamic'
		: entityTypeName.toLowerCase()
	;

	return section;
}

export function sendReaction(
	type: ReactionType,
	context: ReactionContext,
	ownerTypeId: number,
	jobId?: number | null,
): void
{
	const section = getEntitySection(ownerTypeId);
	const hasValidJobId: boolean = Type.isInteger(jobId) && jobId > 0 && jobId <= Number.MAX_SAFE_INTEGER;
	const data: AnalyticsOptions = {
		tool: 'ai',
		category: 'crm_operations',
		event: 'add_reaction',
		type,
		c_sub_section: 'details',
		status: 'success',
		p1: context,
	};

	if (section !== null)
	{
		data.c_section = section;
	}

	if (hasValidJobId)
	{
		data.p3 = `jobId_${jobId}`;
	}

	sendData(data);
}
