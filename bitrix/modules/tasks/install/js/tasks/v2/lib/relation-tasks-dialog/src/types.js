import type { RelationService } from 'tasks.v2.provider.service.relation-service';
import { type AnalyticsParams } from 'tasks.v2.application.task-card';
import { type CardActionOptions } from 'tasks.v2.lib.analytics';

export type RelationDialogMeta = {
	id: string,
	idsField: string,
	relationToField: string,
	footerText: string,
	service: RelationService,
	isTemplate: boolean,
	selectorKind: string,
	isSubTasks?: boolean,
	// The event of the relation lives in the meta, so the dialog itself stays free of branching.
	sendAnalytics?: (params: AnalyticsParams, options: CardActionOptions) => void,
};
