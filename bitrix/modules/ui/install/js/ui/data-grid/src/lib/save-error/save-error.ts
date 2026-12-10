import { HttpClient, Loc, Text } from 'main.core';
import { Center } from 'ui.notification';

/**
 * Tells the user why a change was not saved: the reason the server gives, or the common phrase of the change for
 * any other failure. The center renders its content as markup, so the reason goes as text.
 */
export function notifySaveError(error: unknown, fallbackCode: string = 'UI_DATA_GRID_SAVE_ERROR'): void
{
	const isControllerError = error instanceof HttpClient.ControllerError && Boolean((error as Error).message);
	const content = isControllerError ? (error as Error).message : (Loc.getMessage(fallbackCode) ?? '');
	Center.notify({ content: Text.encode(content), autoHideDelay: 4000 });
}
