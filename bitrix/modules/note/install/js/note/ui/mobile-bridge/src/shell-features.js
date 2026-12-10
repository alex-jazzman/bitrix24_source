import { Type } from 'main.core';
import { EventEmitter } from 'main.core.events';

import { NoteBridgeEvent } from './events';
import { isInsideMobileApp } from './app-signal';
import { NoteMobileBridge, onPageReadyAsked, onPageReadySent } from './bridge';

// An older shell says nothing at all, so silence after the announcement of the page is the answer.
export const FEATURES_WAIT_MS = 1000;
// Inside the app the bridge may never be announced, and then nobody is there to answer.
export const BRIDGE_WAIT_MS = 3000;

const CHANGED_EVENT = 'changed';

type ShellFeaturesState = {
	settled: boolean,
	header: boolean,
	sheets: boolean,
	// The kind `input` came later than the sheets themselves: a field native to the app, where the page gets
	// no keyboard after a sheet.
	inputSheet: boolean,
	toast: boolean,
	// The clipboard of the app: the one of the web view does not reach it on every phone.
	clipboard: boolean,
	// The picker of people of the app; without it the page lists people itself.
	peoplePicker: boolean,
	menuDetails: boolean,
	// A file of any format of the article import, sent in parts; without it only the text of a .md comes.
	importFile: boolean,
	// The shell asks the page where the file comes from: the page shows the menu of the sources.
	importSources: boolean,
};

type ShellFeaturesSources = {
	insideApp: boolean,
	onPageReadyAsked: (handler: () => void) => () => void,
	onPageReadySent: (handler: () => void) => () => void,
	subscribeFeatures: (handler: (data: Object) => void) => () => void,
};

export function createShellFeatures(sources: ShellFeaturesSources): Object
{
	const emitter = new EventEmitter();
	emitter.setEventNamespace('BX.Note.ShellFeatures');

	let state: ShellFeaturesState = {
		settled: !sources.insideApp,
		header: false,
		sheets: false,
		inputSheet: false,
		toast: false,
		clipboard: false,
		peoplePicker: false,
		menuDetails: false,
		importFile: false,
		importSources: false,
	};
	let timerId = null;

	function stopWaiting(): void
	{
		if (timerId !== null)
		{
			clearTimeout(timerId);
			timerId = null;
		}
	}

	function update(next: ShellFeaturesState): void
	{
		const changed = Object.keys(next).some((key: string) => next[key] !== state[key]);
		state = next;
		if (changed)
		{
			emitter.emit(CHANGED_EVENT, { features: { ...state } });
		}
	}

	function waitFor(delay: number): void
	{
		stopWaiting();
		if (state.settled)
		{
			return;
		}

		timerId = setTimeout(() => {
			timerId = null;
			update({ ...state, settled: true });
		}, delay);
	}

	sources.subscribeFeatures((data: Object) => {
		stopWaiting();
		const answer = Type.isPlainObject(data) ? data : {};
		update({
			settled: true,
			header: answer.header === 1,
			sheets: answer.sheets === 1,
			inputSheet: answer.sheets === 1 && answer.inputSheet === 1,
			toast: answer.toast === 1,
			clipboard: answer.clipboard === 1,
			peoplePicker: answer.peoplePicker === 1,
			// The items of a menu with the value under the title and an arrow to the next level.
			menuDetails: answer.sheets === 1 && answer.menuDetails === 1,
			importFile: answer.importFile === 1,
			importSources: answer.importSources === 1,
		});
	});
	sources.onPageReadyAsked(() => waitFor(BRIDGE_WAIT_MS));
	sources.onPageReadySent(() => waitFor(FEATURES_WAIT_MS));

	return {
		get(): ShellFeaturesState
		{
			return { ...state };
		},

		subscribe(handler: (event: Object) => void): () => void
		{
			emitter.subscribe(CHANGED_EVENT, handler);

			return () => emitter.unsubscribe(CHANGED_EVENT, handler);
		},
	};
}

/**
 * What the shell has confirmed it draws natively. Until `settled` the page draws none of its own
 * replacements either; once settled, a false flag means the page draws the web version itself.
 */
export const NoteShellFeatures = createShellFeatures({
	insideApp: isInsideMobileApp(),
	onPageReadyAsked,
	onPageReadySent,
	subscribeFeatures: (handler) => NoteMobileBridge.subscribe(NoteBridgeEvent.SHELL_FEATURES, handler),
});
