import { reactive } from 'ui.vue3';

import { apiClient } from 'tasks.v2.lib.api-client';
import { Endpoint } from 'tasks.v2.const';

import { buildAgendaPayload } from './agenda';

/**
 * Self-contained data layer of the agenda: fetches over `Endpoint.ReplicationAgendaTail` on its own,
 * with no tie to the schedule store of the replication app. Header and chip counts come from the
 * response, the frontend does not recalculate them.
 *
 * The payload is built from the component props:
 *   scope='template' -> templateId + range;
 *   scope='section'  -> roleId + replicateActive + range.
 */
const EMPTY_COUNTS = Object.freeze({
	completed: 0,
	created: 0,
	planned: 0,
	error: 0,
	total: 0,
});

export class AgendaStore
{
	state: Object;
	// epoch of the initial load, bumped on every load(): a response from a stale epoch is ignored,
	// otherwise a late response of a previous request would overwrite the current data
	loadSeq: number = 0;
	lastLoadedRequestKey: ?string = null;

	constructor()
	{
		this.state = reactive({
			groups: {
				today: [],
				past: [],
				future: [],
			},
			cursor: {
				today: null,
				past: null,
				future: null,
			},
			counts: { ...EMPTY_COUNTS },
			isLoading: false,
			hasError: false,
		});
	}

	/** Initial load: three groups, cursors and counts. */
	async load(props: Object): Promise<boolean>
	{
		this.loadSeq += 1;
		const seq = this.loadSeq;
		const payload = buildAgendaPayload(props);
		const requestKey = JSON.stringify(payload);

		this.state.isLoading = true;
		this.state.hasError = false;
		if (requestKey !== this.lastLoadedRequestKey)
		{
			this.state.groups = { today: [], past: [], future: [] };
			this.state.cursor = { today: null, past: null, future: null };
			this.state.counts = { ...EMPTY_COUNTS };
		}

		try
		{
			const dto = await apiClient.post(Endpoint.ReplicationAgendaTail, payload);

			// a later load has started, so this response is stale
			if (seq !== this.loadSeq)
			{
				return false;
			}

			this.state.groups = {
				today: dto?.groups?.today ?? [],
				past: dto?.groups?.past ?? [],
				future: dto?.groups?.future ?? [],
			};
			this.state.cursor = {
				today: dto?.cursor?.today ?? null,
				past: dto?.cursor?.past ?? null,
				future: dto?.cursor?.future ?? null,
			};
			this.state.counts = { ...EMPTY_COUNTS, ...dto?.counts };
			this.lastLoadedRequestKey = requestKey;

			return true;
		}
		catch (error)
		{
			if (seq === this.loadSeq)
			{
				this.state.hasError = true;
				console.error(Endpoint.ReplicationAgendaTail, error);
			}

			return false;
		}
		finally
		{
			// clear the flag for the current request only: a late response of a previous load would hide
			// the loader while the current one is still in flight
			if (seq === this.loadSeq)
			{
				this.state.isLoading = false;
			}
		}
	}

	/**
	 * Cursor-based load of the next page of one group (past/future). Returns false when the group is
	 * exhausted (cursor is null) and there is nothing to request.
	 */
	async loadMore(group: string, props: Object): Promise<boolean>
	{
		const requestKey = JSON.stringify(buildAgendaPayload(props));
		if (requestKey !== this.lastLoadedRequestKey)
		{
			return false;
		}

		const cursor = this.state.cursor[group] ?? null;
		if (cursor === null)
		{
			return false;
		}

		const seq = this.loadSeq;
		let dto = null;
		try
		{
			dto = await apiClient.post(
				Endpoint.ReplicationAgendaTail,
				buildAgendaPayload(props, { group, cursor }),
			);
		}
		catch (error)
		{
			if (seq === this.loadSeq)
			{
				this.state.hasError = true;
				console.error(Endpoint.ReplicationAgendaTail, error);
			}

			return false;
		}

		// a new initial load started while the page was loading, so the page is stale
		if (seq !== this.loadSeq)
		{
			return false;
		}

		const page = dto?.groups?.[group] ?? [];
		this.state.groups[group] = [...this.state.groups[group], ...page];
		this.state.cursor[group] = dto?.cursor?.[group] ?? null;

		if (dto?.counts)
		{
			this.state.counts = { ...EMPTY_COUNTS, ...dto.counts };
		}
		this.state.hasError = false;

		return true;
	}
}
