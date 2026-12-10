import { createHook, type CreateHook } from '../utils';
import { HOOK_NAMES } from '../constants';

export type UseHooks = Record<$Values<HOOK_NAMES>, CreateHook>;

export function useHooks(): UseHooks
{
	return {
		[HOOK_NAMES.START_DRAG_BLOCK]: createHook(),
		[HOOK_NAMES.MOVE_DRAG_BLOCK]: createHook(),
		[HOOK_NAMES.END_DRAG_BLOCK]: createHook(),
		[HOOK_NAMES.END_GESTURE]: createHook(),
		[HOOK_NAMES.ADD_BLOCK]: createHook(),
		[HOOK_NAMES.ADD_BLOCKS]: createHook(),
		[HOOK_NAMES.UPDATE_BLOCK]: createHook(),
		[HOOK_NAMES.DELETE_BLOCK]: createHook(),
		[HOOK_NAMES.DELETE_BLOCKS]: createHook(),
		[HOOK_NAMES.ADD_CONNECTION]: createHook(),
		[HOOK_NAMES.ADD_CONNECTIONS]: createHook(),
		[HOOK_NAMES.CREATE_CONNECTION]: createHook(),
		[HOOK_NAMES.DELETE_CONNECTION]: createHook(),
		[HOOK_NAMES.CHANGED_BLOCKS]: createHook(),
		[HOOK_NAMES.CHANGED_CONNECTIONS]: createHook(),
		[HOOK_NAMES.BLOCK_TRANSITION_START]: createHook(),
		[HOOK_NAMES.BLOCK_TRANSITION_END]: createHook(),
		[HOOK_NAMES.CONNECTION_TRANSITION_START]: createHook(),
		[HOOK_NAMES.CONNECTION_TRANSITION_END]: createHook(),
		[HOOK_NAMES.DROP_NEW_BLOCK]: createHook(),
		[HOOK_NAMES.PASTE_BLOCKS]: createHook(),
		[HOOK_NAMES.HISTORY_NEXT]: createHook(),
		[HOOK_NAMES.HISTORY_PREV]: createHook(),
		[HOOK_NAMES.HISTORY_REVERT_START]: createHook(),
		[HOOK_NAMES.HISTORY_REVERT_END]: createHook(),
		[HOOK_NAMES.SEARCH_STATE_CHANGED]: createHook(),
		[HOOK_NAMES.SEARCH_TRANSITION]: createHook(),
	};
}
