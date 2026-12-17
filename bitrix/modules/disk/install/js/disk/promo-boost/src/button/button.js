import { type Widget } from '../widget';

export type ButtonOptions = {
	service: string,
	containerId?: string,
	selector?: string,
	widget: Widget,
};

/** @deprecated Document session boost details are available in My Plan. */
export class Button
{
	// eslint-disable-next-line no-useless-constructor -- Preserve the public constructor signature.
	constructor(_options: ButtonOptions = {})
	{
		// Legacy options no longer bind a button.
	}

	init(): void
	{
		// The document toolbar no longer mounts a boost button.
	}

	showWidget(): void
	{
		// The document session boost widget has been retired.
	}

	setOverlayToWidget(): void
	{
		// The compatibility widget has no overlay.
	}
}
