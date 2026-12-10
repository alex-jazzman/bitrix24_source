import 'ui.system.typography';
// Selection mode uses the design-system checkbox: the card renders the ui.system.checkbox.vue component
import 'ui.system.checkbox';
// Bulk-actions bar renders Outline glyphs — declare the icon set here so chef records the dependency
// (previously resolved only transitively through note.sidebar).
import 'ui.icon-set.outline';
// ListSection renders its collapse chevron from the Actions set - declare that one too
// (previously resolved only transitively through main.sidepanel).
import 'ui.icon-set.actions';
import './styles/document-list.css';
// The look of the plaque that opens nesting - shared by the header of a section of a list and the
// header of the block of documents nested in a document.
import './styles/nesting-strip.css';
import './styles/document-section.css';
import './styles/document-path.css';
import './styles/air-bulk-actions-panel.css';
import './styles/list-section.css';

export { DocumentList } from './components/document-list';
export { DocumentListItem } from './components/document-list-item';
export { DocumentSection } from './components/document-section';
export { DocumentPath } from './components/document-path';
export { AirBulkActionsPanel } from './components/air-bulk-actions-panel';
export { createSelection, KIND_COLLECTION, KIND_DOCUMENT } from './composables/use-selection';
export { createLevelLoader } from './composables/use-level-loader';
export { collectVisibleNodes, isWhollyShown } from './composables/visible-nodes';
export {
	normalizeSection,
	normalizeNode,
	normalizeLevel,
	normalizePreloadedLevels,
	normalizePathSegment,
	sectionLevelId,
	TEMPLATES_SECTION,
} from './dto/content-list';
