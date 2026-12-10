class ActiveFieldRegistry
{
	#registry = new Map();

	#key(itemId, field)
	{
		return `${itemId}:${field}`;
	}

	register(itemId, field)
	{
		const k = this.#key(itemId, field);
		const entry = this.#registry.get(k);
		this.#registry.set(k, {
			count: (entry?.count ?? 0) + 1,
			value: entry?.value,
		});
	}

	release(itemId, field)
	{
		const k = this.#key(itemId, field);
		const entry = this.#registry.get(k);
		if (!entry || entry.count <= 1)
		{
			this.#registry.delete(k);
		}
		else
		{
			this.#registry.set(k, {
				...entry,
				count: entry.count - 1,
			});
		}
	}

	isActive(itemId, field)
	{
		return this.#registry.has(this.#key(itemId, field));
	}

	getValue(itemId, field)
	{
		return this.#registry.get(this.#key(itemId, field))?.value;
	}

	setValue(itemId, field, value)
	{
		const k = this.#key(itemId, field);
		const entry = this.#registry.get(k);
		if (entry)
		{
			this.#registry.set(k, {
				...entry,
				value,
			});
		}
	}
}

export const activeFieldRegistry = new ActiveFieldRegistry();
