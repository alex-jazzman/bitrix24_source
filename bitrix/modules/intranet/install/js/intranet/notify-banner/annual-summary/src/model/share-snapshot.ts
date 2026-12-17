import { Type } from 'main.core';

import { type CardDescriptor } from '../component/card-view';

export type ShareSnapshot = {
	readonly card: CardDescriptor;
};

export function captureShareSnapshot(card: CardDescriptor): ShareSnapshot
{
	const snapshot: ShareSnapshot = JSON.parse(JSON.stringify({ card }));
	freeze(snapshot);

	return snapshot;
}

function freeze(value: object): void
{
	Object.values(value).forEach((child) => {
		if (Type.isPlainObject(child) || Type.isArray(child))
		{
			freeze(child as object);
		}
	});
	Object.freeze(value);
}
