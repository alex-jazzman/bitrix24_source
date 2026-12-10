import { EventEmitter } from 'main.core.events';

const CREATE_MORE_KEY = 'biconnector.dataset-import-v2.create-more-by-keyboard';
const SLIDER_LOAD_EVENT = 'SidePanel.Slider:onLoad';

export function rememberCreateMoreByKeyboard(): void
{
	try
	{
		window.sessionStorage.setItem(CREATE_MORE_KEY, 'Y');
	}
	catch
	{
		// Storage is unavailable: the next slider starts without the keyboard hint.
	}
}

/**
 * Reads the flag left by «Create more» pressed from the keyboard and removes it, so it is taken only once.
 */
export function takeCreateMoreByKeyboard(): boolean
{
	try
	{
		const value = window.sessionStorage.getItem(CREATE_MORE_KEY);
		window.sessionStorage.removeItem(CREATE_MORE_KEY);

		return value === 'Y';
	}
	catch
	{
		return false;
	}
}

/**
 * Focuses the target now and once more when the slider has handled the load of its frame:
 * after "Create more" reloads the frame, the slider puts the focus on its own container.
 */
export function focusAfterSliderLoad(focus: () => void): void
{
	focus();
	EventEmitter.subscribeOnce(SLIDER_LOAD_EVENT, () => focus());
}
