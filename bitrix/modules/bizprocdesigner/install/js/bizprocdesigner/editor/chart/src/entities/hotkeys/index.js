export {
	CANVAS_NAVIGATION_COMBOS,
	EDITOR_ACTION_GROUP_ID,
	EDITOR_ACTION_GROUPS,
	EDITOR_ACTION_ID,
	getEditorActionCatalog,
	getEditorActionDefaults,
	RESERVED_CONFIRM_COMBO,
	RESERVED_EDITOR_COMBOS,
} from './model/action-catalog.ts';

export {
	hotkeysApi,
	HOTKEYS_OPTION_CATEGORY,
	HOTKEYS_OPTION_NAME,
	HOTKEYS_SETTINGS_VERSION,
} from './api/hotkeys-api';

export { useHotkeysStore } from './stores/hotkeys';

export type { EditorAction, EditorActionGroup } from './model/types';
