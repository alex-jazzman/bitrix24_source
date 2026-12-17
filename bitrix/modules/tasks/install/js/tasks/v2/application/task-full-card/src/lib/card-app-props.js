import { Type } from 'main.core';

import { type Params, type AnalyticsParams } from 'tasks.v2.application.task-card';
import { type CheckListCopyDraftPayload } from 'tasks.v2.provider.service.check-list-service';
import { type TaskModel } from 'tasks.v2.model.tasks';

export type CardAppProps = {
	id: number | string,
	initialTask: $Shape<TaskModel>,
	checkListCopyDraft: ?CheckListCopyDraftPayload,
	analytics: ?AnalyticsParams,
	embedded: ?boolean,
	onCloseEmbedded: ?() => void,
	openReplicationSheet: ?boolean,
	replicationSheetSection: ?string,
	openReplicationAgenda: ?boolean,
	replicationAgendaRange: ?{ from: ?number, to: ?number },
	filledFields: ?string[],
	focusVisible: ?boolean,
	isScrumContext: ?boolean,
};

export function toCardAppProps(params: Params): CardAppProps
{
	const {
		taskId,
		checkListCopyDraft,
		analytics,
		url,
		link,
		closeCompleteUrl,
		embedded,
		onCloseEmbedded,
		openReplicationSheet,
		replicationSheetSection,
		openReplicationAgenda,
		replicationAgendaRange,
		filledFields,
		focusVisible,
		isScrumContext,
		...initialTask
	} = params;

	return {
		id: taskId,
		initialTask: Object.fromEntries(Object.entries(initialTask).filter(([, value]) => !Type.isNil(value))),
		checkListCopyDraft,
		analytics,
		embedded,
		onCloseEmbedded,
		openReplicationSheet,
		replicationSheetSection,
		openReplicationAgenda,
		replicationAgendaRange,
		filledFields,
		focusVisible,
		isScrumContext,
	};
}
