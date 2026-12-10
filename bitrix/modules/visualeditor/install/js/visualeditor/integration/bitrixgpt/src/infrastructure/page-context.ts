import { PageContext } from 'ui.page-context';
import { Type } from 'main.core';

import { type ContextKey } from '../types';

type Publication = { owner: symbol, value: Record<string, unknown> };
const publications = new Map<string, Publication>();
const DEFAULT_KEY: ContextKey = { namespace: 'visualeditor', name: 'selection' };

export class SelectionPageContext
{
	#key: ContextKey;
	#registryKey: string;
	#owner = Symbol('selection');

	constructor(key: ContextKey = DEFAULT_KEY)
	{
		if (!Type.isStringFilled(key?.namespace) || !Type.isStringFilled(key?.name))
		{
			throw new TypeError('Invalid context key');
		}

		this.#key = { namespace: key.namespace, name: key.name };
		this.#registryKey = JSON.stringify([key.namespace, key.name]);
	}

	set(snapshot: unknown): void
	{
		if (Type.isNil(snapshot))
		{
			this.delete();

			return;
		}

		const serialized = JSON.parse(JSON.stringify(snapshot));
		const value = Type.isObject(serialized) ? serialized as Record<string, unknown> : null;
		if (!value
			|| (!Type.isStringFilled(value.text)
				&& (!Type.isArray(value.selection) || value.selection.length === 0)))
		{
			this.delete();

			return;
		}

		delete value.prompt;
		PageContext.set(this.#key.namespace, this.#key.name, value);
		publications.set(this.#registryKey, { owner: this.#owner, value });
	}

	delete(): void
	{
		const publication = publications.get(this.#registryKey);
		if (publication?.owner !== this.#owner)
		{
			return;
		}

		if (PageContext.getCustom(this.#key.namespace, this.#key.name) === publication.value)
		{
			PageContext.delete(this.#key.namespace, this.#key.name);
		}
		publications.delete(this.#registryKey);
	}
}
