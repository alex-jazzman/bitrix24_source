import { Loc } from 'main.core';
import { EditorState, type Extension } from '@codemirror/state';

const PHRASE_CODES: Record<string, string> = {
	Find: 'DISK_MD_EDITOR_PHRASE_FIND',
	Replace: 'DISK_MD_EDITOR_PHRASE_REPLACE',
	next: 'DISK_MD_EDITOR_PHRASE_NEXT',
	previous: 'DISK_MD_EDITOR_PHRASE_PREVIOUS',
	all: 'DISK_MD_EDITOR_PHRASE_ALL',
	'match case': 'DISK_MD_EDITOR_PHRASE_MATCH_CASE',
	regexp: 'DISK_MD_EDITOR_PHRASE_REGEXP',
	'by word': 'DISK_MD_EDITOR_PHRASE_BY_WORD',
	replace: 'DISK_MD_EDITOR_PHRASE_REPLACE_ONE',
	'replace all': 'DISK_MD_EDITOR_PHRASE_REPLACE_ALL',
	close: 'DISK_MD_EDITOR_PHRASE_CLOSE',
	'current match': 'DISK_MD_EDITOR_PHRASE_CURRENT_MATCH',
	'on line': 'DISK_MD_EDITOR_PHRASE_ON_LINE',
	'replaced $ matches': 'DISK_MD_EDITOR_PHRASE_REPLACED_MATCHES',
	'replaced match on line $': 'DISK_MD_EDITOR_PHRASE_REPLACED_MATCH_ON_LINE',
	'Go to line': 'DISK_MD_EDITOR_PHRASE_GO_TO_LINE',
	go: 'DISK_MD_EDITOR_PHRASE_GO',
	'Folded lines': 'DISK_MD_EDITOR_PHRASE_FOLDED_LINES',
	'Unfolded lines': 'DISK_MD_EDITOR_PHRASE_UNFOLDED_LINES',
	to: 'DISK_MD_EDITOR_PHRASE_TO',
	'folded code': 'DISK_MD_EDITOR_PHRASE_FOLDED_CODE',
	unfold: 'DISK_MD_EDITOR_PHRASE_UNFOLD',
	'Fold line': 'DISK_MD_EDITOR_PHRASE_FOLD_LINE',
	'Unfold line': 'DISK_MD_EDITOR_PHRASE_UNFOLD_LINE',
	'Control character': 'DISK_MD_EDITOR_PHRASE_CONTROL_CHARACTER',
	'Selection deleted': 'DISK_MD_EDITOR_PHRASE_SELECTION_DELETED',
};

/**
 * Translates the built-in CodeMirror texts; a phrase without a message stays in English.
 */
export function editorPhrases(): Extension
{
	const phrases: Record<string, string> = {};
	for (const [phrase, code] of Object.entries(PHRASE_CODES))
	{
		const message = Loc.getMessage(code);
		if (message)
		{
			phrases[phrase] = message;
		}
	}

	return EditorState.phrases.of(phrases);
}
