// Where the content an editor draws lives. A document owns its files and its mentions and names
// itself when it asks about them; the description of a knowledge base owns both without owning a
// document at all - the id of its carrier is deliberately not given out - so it asks through actions
// that name no document. One name for both readers (files and mentions), because a surface that
// mounts an editor picks its source once.
export const DOCUMENT_SOURCE: string = 'document';
export const DESCRIPTION_SOURCE: string = 'description';

export function isDescriptionSource(source: mixed): boolean
{
	return source === DESCRIPTION_SOURCE;
}
