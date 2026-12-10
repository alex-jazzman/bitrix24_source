import { Env } from 'landing.env';

// the mark of a mount landing.markup-editor gave up: the preview is reloaded without the retouch then
const STATE_ATTRIBUTE = 'data-landing-markup-editor';
const STATE_FAILED = 'failed';

/**
 * The retouch editor of visualeditor owns the page: the backend asked for it by the markupEditor option
 * and the mount was not given up. The class of the mode is not read: Main and the empty areas
 * are set up before the editor mounts.
 */
export function isMarkupEditorMode(env: ?Env = null, doc: ?Document = null): boolean
{
	const currentEnv = env || Env.getInstance();
	const currentDocument = doc || document;

	if (!currentEnv?.getOptions?.()?.markupEditor)
	{
		return false;
	}

	return currentDocument.documentElement?.getAttribute(STATE_ATTRIBUTE) !== STATE_FAILED;
}
