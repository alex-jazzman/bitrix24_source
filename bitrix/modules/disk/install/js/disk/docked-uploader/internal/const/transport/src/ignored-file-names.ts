/**
 * OS bookkeeping files a folder always drags along, which `ui.uploader.core` refuses
 * to transfer: `Uploader#addFile()` returns null for them, silently and without an
 * event (see `ui/install/js/ui/uploader/core/src/uploader.ts`, `#ignoredFileNames`).
 *
 * They are never a user's choice - the picker drops them before enqueue, so they do
 * not inflate the element count, the byte total or the queue with work that can
 * never be transferred. Matching is case-insensitive, as it is in the uploader.
 *
 * This mirrors the platform default. A portal that widens `ignoredFileNames`
 * globally is not read here (a const carries no dependency): such a file simply
 * reaches the transport, where a refused addFile() is reported as a terminal
 * error - so it can never hang the queue either way.
 */
export const IgnoredFileNames = Object.freeze(['.ds_store', 'thumbs.db', 'desktop.ini']);

export function isIgnoredFileName(name: string): boolean
{
	return IgnoredFileNames.includes(name.toLowerCase());
}
