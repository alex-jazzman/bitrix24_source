import { type JsonObject } from 'main.core';

import { Core } from 'im.v2.application.core';
import { RestMethod, SidebarFileGroups } from 'im.v2.const';
import { UserManager } from 'im.v2.lib.user';

import { PlaybackQueueStopReason } from '../const/queue';
import { type RecordAddress } from './playback-snapshot';

export type PlaybackRecord = {
	messageId: string | number,
	fileId: string | number,
	chatId: number,
	authorId: number,
};

type PortionCursor = {
	id: number,
	dateCreate: string,
};

type PortionItem = PlaybackRecord & PortionCursor;

type PortionAnswer = {
	list: PortionItem[],
	files: JsonObject[],
	users: JsonObject[],
};

type FileGetResult = {
	data: () => PortionAnswer,
	error: () => { ex: { error: string } } | null,
};

type QueryParams = {
	CHAT_ID: number,
	GROUP: string,
	ORDER: { [string]: string },
	LIMIT: number,
	LAST_ID?: number,
	LAST_DATE?: string,
	ANCHOR_MESSAGE_ID?: string | number,
	ANCHOR_FILE_ID?: string | number,
};

type PortionConsumer = {
	onPortion: (records: PlaybackRecord[]) => void,
	onPortionFailed: (reason: string) => void,
};

const PORTION_SIZE = 50;
const ANCHOR_NOT_FOUND_CODE = 'FILE_ANCHOR_NOT_FOUND';

export const recordOf = ({ messageId, fileId, chatId, authorId }: PlaybackRecord): PlaybackRecord => {
	return { messageId, fileId, chatId, authorId };
};

export class PlaybackRecordProvider
{
	#queue: PortionConsumer;
	#generation: number = 0;
	#chatId: number = 0;
	#anchor: RecordAddress | null = null;
	#cursor: PortionCursor | null = null;
	#inFlight: boolean = false;
	#exhausted: boolean = false;

	constructor(queue: PortionConsumer)
	{
		this.#queue = queue;
	}

	reset(chatId: number = 0, anchor: RecordAddress | null = null): void
	{
		this.#generation += 1;
		this.#chatId = chatId;
		this.#anchor = anchor;
		this.#cursor = null;
		this.#inFlight = false;
		this.#exhausted = false;
	}

	request(): void
	{
		if (this.#inFlight)
		{
			return;
		}

		this.#inFlight = true;
		// a reset lets the next request leave while this one is still on the way
		const requestGeneration = this.#generation;

		Core.getRestClient().callMethod(RestMethod.imChatFileGet, this.#getQueryParams())
			.then((result: FileGetResult) => this.#onAnswer(result, requestGeneration))
			.catch((result: FileGetResult | Error) => this.#onFailure(result, requestGeneration))
		;
	}

	isInFlight(): boolean
	{
		return this.#inFlight;
	}

	isExhausted(): boolean
	{
		return this.#exhausted;
	}

	#getQueryParams(): QueryParams
	{
		const params = {
			CHAT_ID: this.#chatId,
			GROUP: SidebarFileGroups.audio,
			ORDER: { DATE_CREATE: 'ASC' },
			LIMIT: PORTION_SIZE,
		};

		if (this.#cursor)
		{
			// the date goes back to the server as it came
			params.LAST_ID = this.#cursor.id;
			params.LAST_DATE = this.#cursor.dateCreate;
		}
		else
		{
			params.ANCHOR_MESSAGE_ID = this.#anchor.messageId;
			params.ANCHOR_FILE_ID = this.#anchor.fileId;
		}

		return params;
	}

	async #onAnswer(result: FileGetResult, requestGeneration: number): Promise<void>
	{
		if (requestGeneration !== this.#generation)
		{
			return;
		}

		const { list, files, users }: PortionAnswer = result.data();

		await Promise.all([
			Core.getStore().dispatch('files/set', files),
			new UserManager().setUsersToModel(users),
		]);

		if (requestGeneration !== this.#generation)
		{
			return;
		}

		this.#inFlight = false;
		// a portion cut short by the tariff is not the end: only an empty one is
		this.#exhausted = list.length === 0;

		if (!this.#exhausted)
		{
			const { id, dateCreate } = list.at(-1);
			this.#cursor = { id, dateCreate };
		}

		this.#queue.onPortion(list.map((item) => recordOf(item)));
	}

	#onFailure(result: FileGetResult | Error, requestGeneration: number): void
	{
		if (requestGeneration !== this.#generation)
		{
			return;
		}

		this.#inFlight = false;

		const code = result?.error?.()?.ex?.error;
		this.#queue.onPortionFailed(code === ANCHOR_NOT_FOUND_CODE
			? PlaybackQueueStopReason.anchorNotFound
			: PlaybackQueueStopReason.portionFailed);
	}
}
