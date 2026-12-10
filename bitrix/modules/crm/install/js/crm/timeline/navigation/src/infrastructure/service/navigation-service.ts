import
{
	ajax,
}
	from 'main.core';
import
{
	mapBootstrapResponse,
	mapCatalogResponse,
	mapHistoryItemResponse,
	mapHistoryResponse,
}
	from './mappers';
import
{
	type BootstrapRequest,
	type BootstrapResponse,
	type CatalogResponse,
	type HistoryItemResponse,
	type HistoryResponse,
}
	from './types';
import
{
	type NavigationSnapshotV2,
}
	from '../../model/navigation-snapshot';
export class NavigationService
{
	async loadHistory(
		snapshot: NavigationSnapshotV2,
		cursor: string | null = null,
		limit: number = 10,
	): Promise<HistoryResponse>
	{
		const response = await ajax.runAction(
			'crm.timeline.navigation.loadHistory',
			{
				method: 'POST',
				json:
			{
				snapshot,
				cursor,
				limit,
			},
			},
		);

		return mapHistoryResponse(response.data);
	}

	async loadHistoryItem(
		snapshot: NavigationSnapshotV2,
		id: number,
		cursor: string | null,
	): Promise<HistoryItemResponse>
	{
		const response = await ajax.runAction(
			'crm.timeline.navigation.loadHistoryItem',
			{
				method: 'POST',
				json: {
					snapshot,
					id,
					cursor,
				},
			},
		);

		return mapHistoryItemResponse(response.data);
	}

	async loadCatalog(snapshot: NavigationSnapshotV2, cursor: string | null = null): Promise<CatalogResponse>
	{
		const response = await ajax.runAction(
			'crm.timeline.navigation.loadCatalog',
			{
				method: 'POST',
				json:
			{
				snapshot,
				cursor,
			},
			},
		);

		return mapCatalogResponse(response.data);
	}

	async bootstrap(request: BootstrapRequest): Promise<BootstrapResponse>
	{
		const response = await ajax.runAction(
			'crm.timeline.navigation.bootstrap',
			{
				method: 'POST',
				json: request,
			},
		);

		return mapBootstrapResponse(response.data);
	}
}
