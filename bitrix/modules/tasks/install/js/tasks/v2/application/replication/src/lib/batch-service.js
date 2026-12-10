import { apiClient } from 'tasks.v2.lib.api-client';
import { Endpoint } from 'tasks.v2.const';

import { summarizeBatchResults } from './batch';

export type BatchScope = {
	ids?: number[],
	forAll?: boolean,
	filter?: {
		filter?: { [key: string]: mixed },
		roleId?: string,
		replicateStatus?: 'active' | 'paused' | 'all',
		replicateActive?: boolean,
		search?: string,
	},
};

/**
 * Thin layer over the section's batch endpoints (API-S6/S7).
 *
 * The slice is defined by `scope`: an explicit list of rows (`ids`) or the entire current slice
 * (`forAll` + filter) - in the latter case the server resolves the IDs by the section filter.
 */
export class BatchService
{
	/**
	 * Pause/resume replication (API-S6). replicate=false - pause.
	 *
	 * @returns {Promise<Object>} summary of results
	 */
	async setReplicateState(scope: BatchScope, replicate: boolean): Promise<Object>
	{
		const { results } = await apiClient.post(Endpoint.ReplicationBatchSetReplicateState, {
			...scopePayload(scope),
			replicate,
		});

		return summarizeBatchResults(results);
	}

	/**
	 * Batch member/move/delete (API-S7).
	 *
	 * @returns {Promise<Object>} summary of results
	 */
	async run(scope: BatchScope, action: string, payload: Object = {}): Promise<Object>
	{
		const { results } = await apiClient.post(Endpoint.ReplicationBatchRun, {
			...scopePayload(scope),
			// key `batchAction`, not `action`: `action` is a reserved main.engine routing
			// parameter (?action=<endpoint>), it would clobber the value from the body.
			batchAction: action,
			payload,
		});

		return summarizeBatchResults(results);
	}
}

function scopePayload(scope: BatchScope): Object
{
	if (scope?.forAll)
	{
		const filter = scope.filter ?? {};

		return {
			forAll: true,
			filter: filter.filter ?? {},
			roleId: filter.roleId,
			replicateStatus: filter.replicateStatus,
			replicateActive: filter.replicateActive,
			search: filter.search,
		};
	}

	return { templateIds: scope?.ids ?? [] };
}
