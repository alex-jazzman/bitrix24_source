import { type ServiceResult } from 'booking.const';
import { apiClient } from 'booking.lib.api-client';

import { type ResourceOrderMoveRequest } from './types';

export class ResourceOrderService
{
	/** `afterResourceId` of null puts the resource at the front of the order. */
	async moveResource(resourceId: number, afterResourceId: number | null): Promise<ServiceResult<void>>
	{
		try
		{
			const request: ResourceOrderMoveRequest = { resourceId, afterResourceId };

			await apiClient.post('ResourceOrder.move', request);

			return [null, undefined];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}
}

export const resourceOrderService: ResourceOrderService = new ResourceOrderService();
