import { DocumentHeader, type MountContext } from 'disk.document-header';

/**
 * The one place the page hands its header over to `disk.document-header`; an object rather than a bare
 * function, so a test can see what the page asked for without drawing the header itself.
 */
export const headerMount = {
	create(container: HTMLElement, context: MountContext): void
	{
		// Nothing is taken apart on the way out: the page goes away with its subscriptions anyway.
		new DocumentHeader(container, context);
	},
};
