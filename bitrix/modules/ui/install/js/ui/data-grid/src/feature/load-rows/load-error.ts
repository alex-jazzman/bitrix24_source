import { HttpClient, Loc, Text } from 'main.core';
import { Center } from 'ui.notification';

/** The center renders its content as markup: the message of the server goes as text. */
export function notifyLoadError(error: unknown): void
{
	const isControllerError = error instanceof HttpClient.ControllerError && Boolean((error as Error).message);
	const content = isControllerError ? (error as Error).message : (Loc.getMessage('UI_DATA_GRID_LOAD_ERROR') ?? '');
	Center.notify({ content: Text.encode(content), autoHideDelay: 5000 });
}
