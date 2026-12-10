import 'ui.viewer';
import 'color_picker';
import { duplicateGenesisRegistry } from './feature/duplicate/duplicate-genesis-registry';

export {
	NoteEditorApp,
	DocumentEditorComponent,
	NoteDocumentPageComponent,
	NoteDocumentEmbedComponent,
	createDocumentEmbedComponent,
} from './app';
// Reading of the public document content without an editor - the public description surface needs it.
export {
	extractDocumentContent,
	extractDocumentText,
	isUnreadableContent,
	UNREADABLE_CONTENT,
} from './utils/document-text';
export { isDocumentTextEmpty } from './utils/is-document-text-empty';
// The description of a knowledge base owns its files without owning a document - see resolveFileNodes.
export { DESCRIPTION_SOURCE } from './utils/content-source';
// The read-only surfaces outside the editor bring the HTML viewer limit through the same rule.
export { normalizeHtmlViewerMaxSize } from './extensions/media-extensions';
// A copy made in this tab is opened only once its collaborative state is written; whoever loads a document
// waits here first. Never rejects, and resolves at once for a document with no genesis in flight.
export function waitForDuplicateGenesis(documentId: number): Promise<void>
{
	return duplicateGenesisRegistry.wait(documentId);
}
