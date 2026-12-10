import { Type } from 'main.core';

import { type MenuEvents, type MenuOptions } from './types';

/**
 * The handler sets a menu popup subscribes: its own set first, then the consumer's events,
 * one set or several, which are added to the own handlers and never replace them.
 */
export const withConsumerEvents = (own: MenuEvents, events: MenuOptions['events']): MenuEvents[] => {
	if (!events)
	{
		return [own];
	}

	return Type.isArray(events) ? [own, ...events] : [own, events];
};
