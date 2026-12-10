import { type ICacheStorage } from './i-cache-storage';
import Type from '../../type';

const DEFAULT_STACK_KEY = 'BX.Cache.Storage.LsStorage.stack';

// Assignment to '__proto__' would change the prototype instead of creating an own key.
function setEntry(stack: Record<string, unknown>, key: string, value: unknown): void
{
	Object.defineProperty(stack, key, { value, writable: true, enumerable: true, configurable: true });
}

export default class LsStorage implements ICacheStorage
{
	stackKey: string = DEFAULT_STACK_KEY;
	stack: Record<string, unknown> | null = null;

	/**
	 * @param key Own storage key: entries are kept apart from caches with other keys.
	 * Without a key the cache uses the stack shared by all caches without a key.
	 */
	constructor(key?: string)
	{
		if (!Type.isNil(key))
		{
			if (!Type.isStringFilled(key))
			{
				throw new TypeError('LocalStorageCache: key must be a non-empty string');
			}

			this.stackKey = `${DEFAULT_STACK_KEY}.${key}`;
		}
	}

	/**
	 * @private
	 */
	getStack(): Record<string, unknown>
	{
		if (Type.isPlainObject(this.stack))
		{
			return this.stack;
		}

		this.stack = this.#readSavedStack();

		return this.stack;
	}

	#readSavedStack(): Record<string, unknown>
	{
		const stack = localStorage.getItem(this.stackKey);

		if (Type.isString(stack) && stack !== '')
		{
			try
			{
				const parsedStack = JSON.parse(stack);

				if (Type.isPlainObject(parsedStack))
				{
					return parsedStack;
				}
			}
			catch
			{
				// Malformed data is treated as an empty stack.
			}
		}

		return {};
	}

	#writeSavedStack(stack: Record<string, unknown>): void
	{
		localStorage.setItem(this.stackKey, JSON.stringify(stack));
	}

	/**
	 * Adds entries saved by other caches with the same key to the in-memory stack.
	 * In-memory values are kept: they hold object references and values JSON cannot store.
	 */
	#syncStack(savedStack: Record<string, unknown>): Record<string, unknown>
	{
		if (!Type.isPlainObject(this.stack))
		{
			this.stack = { ...savedStack };

			return this.stack;
		}

		const stack = this.stack;
		Object.keys(savedStack).forEach((key) => {
			if (!Object.hasOwn(stack, key))
			{
				setEntry(stack, key, savedStack[key]);
			}
		});

		return stack;
	}

	get(key: string): unknown
	{
		const stack = this.getStack();

		return Object.hasOwn(stack, key) ? stack[key] : undefined;
	}

	set(key: string, value: unknown): void
	{
		// The change is applied to the current localStorage content, not to the in-memory stack:
		// other caches with the same key may have changed the saved stack since it was loaded.
		const savedStack = this.#readSavedStack();
		setEntry(savedStack, key, value);

		// The in-memory stack is updated before the write, so the value is kept if the write fails.
		setEntry(this.#syncStack(savedStack), key, value);

		this.#writeSavedStack(savedStack);
	}

	delete(key: string): void
	{
		const savedStack = this.#readSavedStack();
		delete this.#syncStack(savedStack)[key];

		if (Object.hasOwn(savedStack, key))
		{
			delete savedStack[key];
			this.#writeSavedStack(savedStack);
		}
	}

	has(key: string): boolean
	{
		const stack = this.getStack();

		return Object.hasOwn(stack, key);
	}

	get size(): number
	{
		const stack = this.getStack();

		return Object.keys(stack).length;
	}

	keys(): Array<string>
	{
		const stack = this.getStack();

		return Object.keys(stack);
	}

	values(): Array<unknown>
	{
		const stack = this.getStack();

		return Object.values(stack);
	}
}
