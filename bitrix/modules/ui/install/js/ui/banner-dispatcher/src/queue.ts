import { AutoLauncher } from 'ui.auto-launch';
import { Type, Text } from 'main.core';
import { type BannerDispatcherCallback, type BannerDispatcherOptions, type BannerDispatcherPriority } from './types';

export class Queue
{
	#priority: BannerDispatcherPriority;
	#delay: number;
	#itemList: Record<string, BannerDispatcherCallback> = {};
	#enough: boolean = false;
	#launchPerHit: boolean = false;

	constructor(priority: BannerDispatcherPriority, delay: number, launchPerHit: boolean = false)
	{
		this.#delay = parseInt(String(delay), 10) * 1000;
		this.#priority = priority;
		this.#launchPerHit = launchPerHit;
	}

	add(callback: BannerDispatcherCallback, options: BannerDispatcherOptions = {}): void
	{
		if (this.#enough)
		{
			return;
		}

		if (!Type.isFunction(callback))
		{
			throw new TypeError('Unexpected type "promise" argument, expected Promise or callback');
		}
		const allowLaunchAfterOthers = !(this.#launchPerHit && Object.values(this.#itemList).length > 0);

		const id = Type.isStringFilled(options.id) ? options.id : Text.getRandom();
		this.#itemList[id] = callback;

		AutoLauncher.register(callback, {
			...options,
			delay: this.#delay,
			priority: this.#priority,
			allowLaunchAfterOthers,
			id,
		});
	}

	getItems(): Record<string, BannerDispatcherCallback>
	{
		return this.#itemList;
	}

	clean(): void
	{
		Object.keys(this.#itemList).forEach((id) => {
			this.remove(id);
		});
	}

	enough(): void
	{
		this.#enough = true;
	}

	notEnough(): void
	{
		this.#enough = false;
	}

	stop(): void
	{
		this.clean();
		this.enough();
	}

	remove(id: string): void
	{
		AutoLauncher.unregister(id);
	}
}
