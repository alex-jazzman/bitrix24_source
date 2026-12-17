import { Text } from 'main.core';

export class FieldA11y
{
	static createSessionName()
	{
		return `tasks-flow-${Text.getRandom(12)}`;
	}

	#node;
	#errorId;
	#invalid;
	#hasError = false;

	/** @param {HTMLElement} node @param {string} name @param {HTMLElement} error */
	constructor(node, name, error)
	{
		this.#node = node;
		this.#errorId = `${name}-error`;
		node.setAttribute('id', name);
		error.setAttribute('id', this.#errorId);
	}

	setError()
	{
		if (!this.#hasError)
		{
			this.#invalid = this.#node.getAttribute('aria-invalid');
		}
		this.#hasError = true;
		this.#node.setAttribute('aria-invalid', 'true');
		const tokens = new Set((this.#node.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean));
		tokens.add(this.#errorId);
		this.#node.setAttribute('aria-describedby', [...tokens].join(' '));
	}

	clearError()
	{
		if (!this.#hasError)
		{
			return;
		}
		this.#hasError = false;
		const tokens = (this.#node.getAttribute('aria-describedby') ?? '').split(/\s+/)
			.filter((token) => token && token !== this.#errorId);
		if (tokens.length > 0)
		{
			this.#node.setAttribute('aria-describedby', tokens.join(' '));
		}
		else
		{
			this.#node.removeAttribute('aria-describedby');
		}

		if (this.#node.getAttribute('aria-invalid') === 'true')
		{
			if (this.#invalid === null)
			{
				this.#node.removeAttribute('aria-invalid');
			}
			else
			{
				this.#node.setAttribute('aria-invalid', this.#invalid);
			}
		}
	}
}
