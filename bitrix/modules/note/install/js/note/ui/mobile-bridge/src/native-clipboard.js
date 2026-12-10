import { Type } from 'main.core';

import { NoteBridgeEvent } from './events';
import { NoteMobileBridge } from './bridge';
import { NoteShellFeatures } from './shell-features';

type NativeClipboardSources = {
	getFeatures: () => { clipboard: boolean },
	send: (name: string, data: Object) => boolean,
};

export function createNativeClipboard(sources: NativeClipboardSources): Object
{
	return {
		/**
		 * @returns false when the text was not handed to the shell - the caller copies it on the web then.
		 */
		copy(text: string): boolean
		{
			if (sources.getFeatures().clipboard !== true || !Type.isStringFilled(text))
			{
				return false;
			}

			return sources.send(NoteBridgeEvent.CLIPBOARD_COPY, { text });
		},
	};
}

/**
 * The clipboard of the app. The shell copies quietly: what was copied is told by the page.
 */
export const NoteNativeClipboard = createNativeClipboard({
	getFeatures: () => NoteShellFeatures.get(),
	send: (name, data) => NoteMobileBridge.send(name, data),
});
