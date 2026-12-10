export const PRINT_PATH_ATTRIBUTE = 'data-note-print-path';
export const PRINT_ROOT_ATTRIBUTE = 'data-note-print-root';

/**
 * Marks the way from the body down to the root of the application, so that the print rules of the
 * shell can keep one branch on every level and drop the rest - the markup of a portal template or of
 * the public pages included, which is not known in advance and which a selector cannot name.
 *
 * A mark found already in place is not this scope's: it stays when the scope is deactivated.
 */
export class PrintScope
{
	#root: Element | null;
	#marked: Array<[Element, string]> = [];

	constructor(root: Element | null)
	{
		this.#root = root;
	}

	activate(): void
	{
		const root = this.#root;
		const body = document.body;
		if (!root || !body || root === body || !body.contains(root))
		{
			return;
		}

		this.#mark(root, PRINT_ROOT_ATTRIBUTE);

		let ancestor = root.parentElement;
		while (ancestor)
		{
			this.#mark(ancestor, PRINT_PATH_ATTRIBUTE);
			ancestor = ancestor === body ? null : ancestor.parentElement;
		}
	}

	deactivate(): void
	{
		this.#marked.forEach(([element, attribute]) => element.removeAttribute(attribute));
		this.#marked = [];
	}

	#mark(element: Element, attribute: string): void
	{
		if (element.hasAttribute(attribute))
		{
			return;
		}

		element.setAttribute(attribute, '');
		this.#marked.push([element, attribute]);
	}
}
