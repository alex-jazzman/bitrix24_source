import { useQueueStore } from 'disk.docked-uploader.internal.model';
import { mapDtoToModel, QueueService } from 'disk.docked-uploader.internal.infrastructure.service.queue-service';
import { StartUploadAnalytics } from 'disk.docked-uploader.internal.feature.analytics';

type PiniaArg = Parameters<typeof useQueueStore>[0];

/**
 * On mount, restores all actionable queues of the user (API-02) and maps them into
 * the store for a read-only render. The widget is global: restore returns every
 * actionable queue regardless of the open folder. A failed restore leaves the store
 * empty (the widget stays hidden) rather than throwing into the mount path.
 */
export class Restore
{
	static async run(pinia?: PiniaArg): Promise<void>
	{
		const storedQueueIds = StartUploadAnalytics.storedQueueIds();
		const [error, data] = await QueueService.restore();
		if (error !== null || data === null)
		{
			return;
		}

		const store = useQueueStore(pinia);
		StartUploadAnalytics.forgetMissing(storedQueueIds, data.queues.map((queue) => queue.queueId));
		data.queues.forEach((queueDto) => {
			store.upsertQueue(mapDtoToModel(queueDto));
		});
	}
}
