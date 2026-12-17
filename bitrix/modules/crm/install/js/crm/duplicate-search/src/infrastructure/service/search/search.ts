// Transport layer, one method per controller action. No business logic and no decision about what
// to show on error lives here — a failed call rejects with a `SearchServiceError` carrying the
// code and customData, and `lib/error-view` decides what that means.
import { ajax, type AjaxResponse } from 'main.core';

import { Action } from '../../../const/action';
import { type SearchRule } from '../../../types';
import { ruleToDto, toServiceError } from './mappers';
import { type DismissItemResponse, type GetExclusionsResponse, type GetExclusionCountResponse, type GetExclusionGridUrlResponse, type GetGroupFieldsResponse, type GetGroupItemsResponse, type GetResultResponse, type GetRuleFieldsResponse, type GetDefaultRuleResponse, type GetRunStateResponse, type RefreshGroupResponse, type GetTemplatesResponse, type RestoreExclusionResponse, type ExclusionQuery, type SaveTemplateResponse, type StartRunResponse, type StopRunResponse } from './types';

async function call<T>(action: string, data: Record<string, unknown>): Promise<T>
{
	try
	{
		const response: AjaxResponse<T> = await ajax.runAction(action, { data });

		return response.data;
	}
	catch (rejection)
	{
		throw toServiceError(rejection);
	}
}

class SearchService
{
	/** API-01. `entityIds` is omitted entirely for "select all" — an empty array is not the same thing. */
	queue(
		entityTypeId: number,
		gridId: string,
		entityIds: number[] | null,
		rule: SearchRule,
		autoMerge: boolean,
	): Promise<StartRunResponse>
	{
		const data: Record<string, unknown> = {
			entityTypeId,
			gridId,
			rule: ruleToDto(rule),
			autoMerge,
		};

		if (Array.isArray(entityIds) && entityIds.length > 0)
		{
			data.entityIds = entityIds;
		}

		return call<StartRunResponse>(Action.StartRun, data);
	}

	/** API-02. Pass `runId` when known; otherwise `entityTypeId` for the "return to the list" case. */
	getState(runId: number | null, entityTypeId: number | null): Promise<GetRunStateResponse>
	{
		return call<GetRunStateResponse>(Action.GetRunState, { runId, entityTypeId });
	}

	/** API-03. */
	stop(runId: number): Promise<StopRunResponse>
	{
		return call<StopRunResponse>(Action.StopRun, { runId });
	}

	/** API-04 (read half). The cursor is the order key and ID of the last group from the previous page. */
	loadResult(
		runId: number,
		afterGroupId: number,
		afterGroupOrderId: number,
		limit: number,
	): Promise<GetResultResponse>
	{
		return call<GetResultResponse>(Action.GetResult, { runId, afterGroupId, afterGroupOrderId, limit });
	}

	/** API-04 (write half). The mark is taken on a single record and stored as pairs. `runId` and
	 * `groupId` are both required: without them the mark only leaves future runs, and this exact
	 * saved result would show the record again on the next reload. */
	dismiss(entityTypeId: number, runId: number, groupId: number, entityId: number): Promise<DismissItemResponse>
	{
		return call<DismissItemResponse>(Action.DismissItem, { entityTypeId, runId, groupId, entityId });
	}

	/** API-08. Retry uses only the persisted group anchor; it never submits a client member snapshot. */
	refreshGroup(runId: number, groupId: number): Promise<RefreshGroupResponse>
	{
		return call<RefreshGroupResponse>(Action.RefreshGroup, { runId, groupId });
	}

	/** API-05 (fields half). */
	loadFields(entityTypeId: number): Promise<GetRuleFieldsResponse>
	{
		return call<GetRuleFieldsResponse>(Action.GetRuleFields, { entityTypeId });
	}

	loadDefaultRule(entityTypeId: number): Promise<GetDefaultRuleResponse>
	{
		return call<GetDefaultRuleResponse>(Action.GetDefaultRule, { entityTypeId });
	}

	/** API-05 (templates half). */
	loadTemplates(entityTypeId: number): Promise<GetTemplatesResponse>
	{
		return call<GetTemplatesResponse>(Action.GetTemplates, { entityTypeId });
	}

	saveTemplate(entityTypeId: number, title: string, rule: SearchRule): Promise<SaveTemplateResponse>
	{
		return call<SaveTemplateResponse>(Action.SaveTemplate, { entityTypeId, title, rule: ruleToDto(rule) });
	}

	deleteTemplate(templateId: number): Promise<{ success: true }>
	{
		return call<{ success: true }>(Action.DeleteTemplate, { templateId });
	}

	/** API-06. Cursor, not offset: `afterEntityId` is the last shown entity id,
	 * defaulting to 0 for the first page — the group's composition can shift between pages (a record
	 * gets deleted or merged), which an offset would silently skip records over. */
	loadGroupItems(runId: number, groupId: number, afterEntityId: number, limit: number): Promise<GetGroupItemsResponse>
	{
		return call<GetGroupItemsResponse>(Action.GetGroupItems, { runId, groupId, afterEntityId, limit });
	}

	/** API-07. `entityIds` is the full list to compare in one call — this action is not
	 * paged, unlike `loadGroupItems()` above: the caller is expected to ask for no more than
	 * `mergeLimit` records at a time, and the server answers `DUPLICATE_SEARCH_ITEMS_LIMIT_EXCEEDED`
	 * if it is not. */
	loadGroupFields(runId: number, groupId: number, entityIds: number[]): Promise<GetGroupFieldsResponse>
	{
		return call<GetGroupFieldsResponse>(Action.GetGroupFields, { runId, groupId, entityIds });
	}

	loadExclusions(entityTypeId: number, query: ExclusionQuery): Promise<GetExclusionsResponse>
	{
		return call<GetExclusionsResponse>(Action.GetExclusions, {
			entityTypeId,
			filter: query.filter,
			sortBy: query.sortBy,
			direction: query.direction,
			pageSize: query.pageSize,
			cursor: query.cursor,
		});
	}

	getExclusionCount(entityTypeId: number, filter: ExclusionQuery['filter'] = {}): Promise<GetExclusionCountResponse>
	{
		return call<GetExclusionCountResponse>(Action.GetExclusionCount, { entityTypeId, filter });
	}

	getExclusionGridUrl(entityTypeId: number): Promise<GetExclusionGridUrlResponse>
	{
		return call<GetExclusionGridUrlResponse>(Action.GetExclusionGridUrl, { entityTypeId });
	}

	restoreExclusion(entityTypeId: number, entityId: number): Promise<RestoreExclusionResponse>
	{
		return call<RestoreExclusionResponse>(Action.RestoreExclusion, { entityTypeId, entityId });
	}
}

export const searchService: SearchService = new SearchService();
