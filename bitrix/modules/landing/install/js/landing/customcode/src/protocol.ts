import { Type } from 'main.core';

/**
 * Bridge protocol of a custom code block: message envelope and payload readers.
 *
 * Everything that crosses the frame border is untrusted, so a message becomes data of the editor
 * only after it passes these readers. Nothing here builds markup or a navigation target.
 */

export const PROTOCOL: string = 'landing.custom-code';
export const PROTOCOL_VERSION: number = 1;

/**
 * Origin of a frame with an opaque origin: any other value means the message is not ours.
 */
export const FRAME_ORIGIN: string = 'null';

export const FrameAction: Readonly<{
	Ready: 'ready',
	Size: 'size',
	Error: 'error',
	Navigate: 'navigate',
	Pick: 'pick',
}> = Object.freeze({
	Ready: 'ready',
	Size: 'size',
	Error: 'error',
	Navigate: 'navigate',
	Pick: 'pick',
});

export const EditorAction: Readonly<{
	Init: 'init',
	PickMode: 'pickMode',
	ScrollTo: 'scrollTo',
}> = Object.freeze({
	Init: 'init',
	PickMode: 'pickMode',
	ScrollTo: 'scrollTo',
});

export type MessagePayload = Record<string, unknown>;

export type CustomCodeEnvelope = {
	protocol: string,
	version: number,
	blockId: number,
	action: string,
	payload: MessagePayload,
};

export type FrameRect = {
	top: number,
	left: number,
	width: number,
	height: number,
};

export type CustomCodeErrorReport = {
	message: string,
	source: string,
	line: number,
};

export type CustomCodePick = {
	fragment: string,
	rect: FrameRect,
};

const MESSAGE_LIMIT = 500;
const URL_LIMIT = 2048;
const MAX_HEIGHT = 20000;

const isFiniteNumber = (value: unknown): value is number => {
	return Type.isNumber(value) && Number.isFinite(value);
};

const readText = (value: unknown, limit: number = MESSAGE_LIMIT): string => {
	return Type.isString(value) ? value.slice(0, limit) : '';
};

export const createEnvelope = (
	blockId: number,
	action: string,
	payload: MessagePayload,
): CustomCodeEnvelope => {
	return {
		protocol: PROTOCOL,
		version: PROTOCOL_VERSION,
		blockId,
		action,
		payload,
	};
};

/**
 * Returns the envelope of a message addressed to this block, or null for anything else.
 */
export const parseEnvelope = (
	data: unknown,
	blockId: number,
	actions: ReadonlyArray<string>,
): CustomCodeEnvelope | null => {
	if (!Type.isPlainObject(data))
	{
		return null;
	}

	if (data.protocol !== PROTOCOL || data.version !== PROTOCOL_VERSION)
	{
		return null;
	}

	if (data.blockId !== blockId)
	{
		return null;
	}

	if (!Type.isString(data.action) || !actions.includes(data.action))
	{
		return null;
	}

	return {
		protocol: PROTOCOL,
		version: PROTOCOL_VERSION,
		blockId,
		action: data.action,
		payload: Type.isPlainObject(data.payload) ? data.payload : {},
	};
};

export const readSize = (payload: MessagePayload): number | null => {
	const height = payload.height;
	if (!isFiniteNumber(height))
	{
		return null;
	}

	const rounded = Math.round(height);

	return (rounded > 0 && rounded <= MAX_HEIGHT) ? rounded : null;
};

export const readError = (payload: MessagePayload): CustomCodeErrorReport => {
	return {
		message: readText(payload.message),
		source: readText(payload.source, URL_LIMIT),
		line: isFiniteNumber(payload.line) ? Math.round(payload.line) : 0,
	};
};

export const readNavigate = (payload: MessagePayload): string | null => {
	const url = payload.url;

	return (Type.isString(url) && url !== '' && url.length <= URL_LIMIT) ? url : null;
};

export const readPick = (payload: MessagePayload): CustomCodePick | null => {
	const fragment = payload.fragment;
	const rect = payload.rect;

	if (!Type.isString(fragment) || fragment === '' || !Type.isPlainObject(rect))
	{
		return null;
	}

	if (
		!isFiniteNumber(rect.top)
		|| !isFiniteNumber(rect.left)
		|| !isFiniteNumber(rect.width)
		|| !isFiniteNumber(rect.height)
	)
	{
		return null;
	}

	if (rect.width <= 0 || rect.height <= 0)
	{
		return null;
	}

	return {
		fragment: fragment.slice(0, MESSAGE_LIMIT),
		rect: {
			top: rect.top,
			left: rect.left,
			width: rect.width,
			height: rect.height,
		},
	};
};
