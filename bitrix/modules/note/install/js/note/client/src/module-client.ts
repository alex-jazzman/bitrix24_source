import { AjaxControllerClient } from './client';

let currentClient: AjaxControllerClient = new AjaxControllerClient();

/**
 * The client for the places that have nowhere to take it from outside - static APIs of `note.ui.*`
 * and small consumers. Where the client is visible in the signature (the editor, the sidebar) it
 * still comes from the caller: substituting it here is meant for one call at application start.
 */
export function getNoteClient(): AjaxControllerClient
{
	return currentClient;
}

export function setNoteClient(client: AjaxControllerClient): void
{
	currentClient = client;
}
