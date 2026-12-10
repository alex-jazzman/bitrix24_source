import { Page, type Runtime } from 'main.core';

/**
 * The runtime of the top window. The slider of the wizard lives there even when the section is
 * opened in a frame, so what is drawn inside the slider - its layout, the picker - is fetched there
 * too: fetched into the frame, it would be drawn by a window the slider does not belong to.
 */
export function getRootRuntime(): typeof Runtime
{
	return (Page.getRootWindow() as Window & { BX: { Runtime: typeof Runtime } }).BX.Runtime;
}

/**
 * The document of the top window, which the nodes drawn into its slider are made in: the layout of the
 * slider takes only the nodes of its own window. Where that document is out of reach, it is the own one.
 */
export function getRootDocument(): Document
{
	try
	{
		return Page.getRootWindow().document ?? document;
	}
	catch
	{
		return document;
	}
}
