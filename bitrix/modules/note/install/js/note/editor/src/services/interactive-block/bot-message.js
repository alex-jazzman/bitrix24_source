import { Type } from 'main.core';
import { isHtmlFileName } from '../../extensions/attachments/file-view-commands';

export type TitleLine = {
	title: string,
	format: string,
	note: string | null,
};

export type BotMessage = {
	messageId: number,
	htmlDiskFileId: number | null,
	isWall: boolean,
	// The chat failed the request: what it says is told to the author. Null - not an error.
	errorText: string | null,
	titleLine: TitleLine | null,
};

type ReadOptions = {
	chatId: number,
	afterMessageId: number,
	currentUserId: number,
};

const TITLE_PREFIX = /^название\s*:\s*/i;
const FORMAT_PREFIX = /^формат\s*:\s*/i;
const NOTE_PREFIX = /^заметка\s*:\s*/i;
const INLINE_FORMAT = /;\s*формат\s*:/i;
const ERROR_COMPONENT = 'ErrorMessage';

function readComponentParams(message: Object): Object
{
	// The pull event and the chat tail carry the raw params; a message of the im store has them converted.
	const raw = message.params?.COMPONENT_PARAMS;
	if (Type.isPlainObject(raw))
	{
		return raw;
	}

	return Type.isPlainObject(message.componentParams) ? message.componentParams : {};
}

function listFiles(files: Object | Array<Object>): Array<Object>
{
	if (Array.isArray(files))
	{
		return files;
	}

	return Type.isPlainObject(files) ? Object.values(files) : [];
}

// The files of a message: its own, and those of its file block, where the bot puts them when im shows such blocks.
function listMessageFileIds(message: Object): Array<mixed>
{
	const own = Array.isArray(message.params?.FILE_ID) ? message.params.FILE_ID : [];
	const elements = Array.isArray(message.block?.elements) ? message.block.elements : [];

	return [
		...own,
		...elements.flatMap((element) => (Array.isArray(element?.fileIds) ? element.fileIds : [])),
	];
}

function findLastHtmlFileId(message: Object, files: Object | Array<Object>): number | null
{
	const byId = new Map(listFiles(files).map((file) => [Number(file?.id), file]));
	const ids = listMessageFileIds(message);
	let found = null;
	ids.forEach((value) => {
		const id = Number(value);
		const file = byId.get(id);
		if (id > 0 && file && isHtmlFileName(file.name))
		{
			found = id;
		}
	});

	return found;
}

/**
 * The header the prompt asks the bot to start its answer with: `Название: …` and `Формат: …` on lines of
 * their own, then an optional `Заметка: …`; the older form keeps both in one line separated by `;`.
 * Null - the answer has no header, which is how the bot refuses.
 */
export function parseTitleLine(text: string): TitleLine | null
{
	const lines = String(text ?? '').split(/\r?\n/).map((line) => line.trim()).filter((line) => line !== '');
	const [first = '', second = '', third = ''] = lines;
	if (!TITLE_PREFIX.test(first))
	{
		return null;
	}

	let title = first.replace(TITLE_PREFIX, '');
	let format = '';
	let noteLine = '';
	const inlineFormat = title.search(INLINE_FORMAT);
	if (inlineFormat === -1)
	{
		if (!FORMAT_PREFIX.test(second))
		{
			return null;
		}

		format = second.replace(FORMAT_PREFIX, '');
		noteLine = third;
	}
	else
	{
		format = title.slice(inlineFormat).replace(/^;\s*/, '').replace(FORMAT_PREFIX, '');
		title = title.slice(0, inlineFormat);
		noteLine = second;
	}

	title = title.trim();
	format = format.trim();
	if (title === '' || format === '')
	{
		return null;
	}

	const note = NOTE_PREFIX.test(noteLine) ? noteLine.replace(NOTE_PREFIX, '').trim() : '';

	return { title, format, note: note === '' ? null : note };
}

/**
 * A message of the chat of the block, as the pull event `im:messageChat` or an item of
 * `im.v2.Chat.Message.tail` gives it. Null - the message is not an answer of the bot to look at.
 */
export function readBotMessage(
	message: Object,
	files: Object | Array<Object>,
	{ chatId, afterMessageId, currentUserId }: ReadOptions,
): BotMessage | null
{
	if (!Type.isPlainObject(message))
	{
		return null;
	}

	const messageId = Number(message.id) || 0;
	const authorId = Number(message.senderId ?? message.authorId) || 0;
	const isSystem = message.system === 'Y' || message.isSystem === true;
	const componentParams = readComponentParams(message);
	const isProcess = Boolean(componentParams.COPILOT_PROCESS ?? componentParams.copilotProcess);
	const isError = (message.params?.COMPONENT_ID ?? message.componentId) === ERROR_COMPONENT;
	if (
		Number(message.chatId) !== Number(chatId)
		|| messageId <= (Number(afterMessageId) || 0)
		|| authorId <= 0
		|| authorId === Number(currentUserId)
		|| isSystem
		|| isProcess
	)
	{
		return null;
	}

	return {
		messageId,
		htmlDiskFileId: findLastHtmlFileId(message, files),
		isWall: Boolean(componentParams.subscriptionWall),
		errorText: isError ? String(message.text ?? '') : null,
		titleLine: parseTitleLine(message.text),
	};
}
