import { Type } from 'main.core';

type BlockWithPorts = { ports?: Array<{ id: string, title?: string }> };

export function blockPortTitleOf(block: ?BlockWithPorts, portId: string): string
{
	const title = block?.ports?.find((port) => port.id === portId)?.title;

	return Type.isString(title) ? title.trim() : '';
}
