import { Loc, Type } from 'main.core';
import { sendData } from 'ui.analytics';

type UploadSelectionType = 'files' | 'folders' | 'mixed';
type UploadSelection = { type: UploadSelectionType; sent: boolean };
type TrackedSelection = UploadSelection & { live: boolean };

const STORAGE_PREFIX = 'bx-disk-docked-uploader-start-upload:';
const SELECTION_TYPES = new Set<UploadSelectionType>(['files', 'folders', 'mixed']);

export class StartUploadAnalyticsManager
{
	#selections = new Map<string, TrackedSelection>();
	#send: typeof sendData;

	constructor(send: typeof sendData = sendData)
	{
		this.#send = send;
	}

	remember(queueId: string, type: UploadSelectionType): void
	{
		if (!this.#selections.has(queueId))
		{
			const selection = { type, sent: false };
			this.#selections.set(queueId, { ...selection, live: true });
			this.#write(queueId, selection);
		}
	}

	completeLive(queueId: string): void
	{
		const selection = this.#selections.get(queueId);
		if (selection?.live)
		{
			this.#complete(queueId, selection, true);
		}
	}

	confirmReplacement(queueId: string): void
	{
		const tracked = this.#selections.get(queueId);
		const selection = tracked ?? this.#read(queueId);
		if (selection !== null)
		{
			this.#complete(queueId, selection, tracked?.live ?? false);
		}
	}

	storedQueueIds(): string[]
	{
		try
		{
			const prefix = this.#prefix();

			return Object.keys(window.localStorage)
				.filter((key) => key.startsWith(prefix))
				.map((key) => key.slice(prefix.length));
		}
		catch
		{
			return [];
		}
	}

	forgetMissing(storedQueueIds: string[], restoredQueueIds: string[]): void
	{
		const restored = new Set(restoredQueueIds);
		storedQueueIds.forEach((queueId) => {
			if (!restored.has(queueId) && !this.#selections.get(queueId)?.live)
			{
				this.forget(queueId);
			}
		});
	}

	forget(queueId: string): void
	{
		this.#selections.delete(queueId);
		try
		{
			window.localStorage.removeItem(this.#prefix() + queueId);
		}
		catch
		{
			// Storage may be unavailable.
		}
	}

	#complete(queueId: string, selection: UploadSelection, live: boolean): void
	{
		if (selection.sent || this.#read(queueId)?.sent)
		{
			return;
		}

		const completed = { type: selection.type, sent: true };
		this.#selections.set(queueId, { ...completed, live });
		this.#write(queueId, completed);

		try
		{
			this.#send({
				tool: 'files',
				category: 'file_operations',
				event: 'start_upload',
				type: selection.type,
				status: 'success',
				c_element: 'docked_uploader',
			});
		}
		catch
		{
			// Analytics cannot interrupt the upload.
		}
	}

	#read(queueId: string): UploadSelection | null
	{
		try
		{
			const stored = window.localStorage.getItem(this.#prefix() + queueId);
			const value = stored === null ? null : JSON.parse(stored) as UploadSelection | null;

			return value && SELECTION_TYPES.has(value.type) && Type.isBoolean(value.sent) ? value : null;
		}
		catch
		{
			return null;
		}
	}

	#write(queueId: string, selection: UploadSelection): void
	{
		try
		{
			window.localStorage.setItem(this.#prefix() + queueId, JSON.stringify(selection));
		}
		catch
		{
			// The upload can still be counted in this tab.
		}
	}

	#prefix(): string
	{
		return `${STORAGE_PREFIX}${Loc.getMessage('USER_ID') ?? '0'}:`;
	}
}

export const StartUploadAnalytics = new StartUploadAnalyticsManager();
