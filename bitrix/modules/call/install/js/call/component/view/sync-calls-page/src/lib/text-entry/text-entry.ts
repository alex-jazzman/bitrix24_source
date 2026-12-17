const TEXT_ENTRY_TAGS: Set<string> = new Set(['TEXTAREA', 'SELECT']);

// A checkbox, a radio or a button input is pressed and not typed into: Escape on it belongs to the page.
const TEXT_INPUT_TYPES: Set<string> = new Set(['text', 'search', 'email', 'url', 'tel', 'password', 'number']);

// A node the reader types into keeps its keys: the search answers Escape over a text it holds, and the input of
// the messenger, an editable node, answers it inside the chat.
export function isTextEntry(event: Event): boolean
{
	const target = event.target;

	if (!(target instanceof HTMLElement))
	{
		return false;
	}

	if (target instanceof HTMLInputElement)
	{
		return TEXT_INPUT_TYPES.has(target.type);
	}

	return TEXT_ENTRY_TAGS.has(target.tagName) || target.isContentEditable;
}
