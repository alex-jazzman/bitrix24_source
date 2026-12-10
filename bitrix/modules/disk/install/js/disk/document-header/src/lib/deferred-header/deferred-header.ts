import { Runtime } from 'main.core';

import { type PresenceConfig } from '../../const/presence';
import { type RenameResult } from '../../const/rename';

/**
 * The application of the header with Vue and its stores lives in an extension of its own, so the
 * scripts a page loads before its editor carry neither. The facade asks for it after the page has
 * started, and a refusal is answered with `null`: the page stays usable without the header.
 *
 * The shape is written here by hand: the facade never imports the inner extension, which imports
 * the facade itself.
 */

export type HeaderApplicationInstance = {
	unmount: () => void,
	rename: (newName: string) => Promise<RenameResult>,
};

export type HeaderApplicationClass = {
	new (container: HTMLElement, context: unknown): HeaderApplicationInstance,
};

export type PresenceChannelInstance = {
	start: (config: PresenceConfig) => Promise<boolean>,
	stop: () => void,
};

export type PresenceChannelClass = {
	new (componentName: string, pullClient?: unknown): PresenceChannelInstance,
};

export type HeaderExtension = {
	HeaderApplication: HeaderApplicationClass,
	PresenceChannel: PresenceChannelClass,
};

export const HeaderExtensionName = 'disk.document-header.internal.header';

export async function loadHeaderExtension(): Promise<HeaderExtension | null>
{
	try
	{
		const extension = await Runtime.loadExtension(HeaderExtensionName) as unknown as HeaderExtension;

		return extension?.HeaderApplication ? extension : null;
	}
	catch
	{
		return null;
	}
}
