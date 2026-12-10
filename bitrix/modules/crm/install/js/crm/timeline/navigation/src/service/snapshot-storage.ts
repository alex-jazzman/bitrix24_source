import { Type } from 'main.core';

const SNAPSHOT_PREFIX = 'crm.timeline.navigation:v1:';
const ORDER_KEY = 'crm.timeline.navigation:recent:v1';
const MAX_SNAPSHOTS = 50;

export class SnapshotStorage
{
	constructor(private readonly storage: Storage)
	{}

	get(key: string): string | null
	{
		const value = this.storage.getItem(key);
		this.touch(key, value !== null);

		return value;
	}

	set(key: string, value: string): void
	{
		this.touch(key, true);
		this.storage.setItem(key, value);
	}

	remove(key: string): void
	{
		this.storage.removeItem(key);
		this.touch(key, false);
	}

	private touch(key: string, include: boolean): void
	{
		const existing: string[] = [];
		for (let index = 0; index < this.storage.length; index++)
		{
			const storedKey = this.storage.key(index);
			if (storedKey?.startsWith(SNAPSHOT_PREFIX))
			{
				existing.push(storedKey);
			}
		}

		let saved: unknown = [];
		try
		{
			saved = JSON.parse(this.storage.getItem(ORDER_KEY) ?? '[]');
		}
		catch
		{
			saved = [];
		}

		const known: string[] = Array.isArray(saved)
			? saved.filter((entry): entry is string => Type.isString(entry) && existing.includes(entry))
			: [];
		const order = [...new Set([...existing.filter((entry) => !known.includes(entry)), ...known])]
			.filter((entry) => entry !== key);
		if (include)
		{
			order.push(key);
		}

		while (order.length > MAX_SNAPSHOTS)
		{
			this.storage.removeItem(order.shift()!);
		}
		this.storage.setItem(ORDER_KEY, JSON.stringify(order));
	}
}
