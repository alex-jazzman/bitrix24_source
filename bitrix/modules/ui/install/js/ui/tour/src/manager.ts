import { Type } from 'main.core';
import { Guide } from './guide';
import { type GuideOptions } from './types';

class Manager
{
	declare guides: Map<string, Guide>;
	declare autoStartQueue: Guide[];
	declare currentGuide: Guide | null;

	constructor()
	{
		this.guides = new Map();
		this.autoStartQueue = [];
		this.currentGuide = null;
	}

	create(options: GuideOptions): Guide
	{
		options = Type.isPlainObject(options) ? options : {} as GuideOptions;

		const id = options.id;
		if (!Type.isStringFilled(id))
		{
			throw new Error("'id' parameter is required.");
		}

		if (this.get(id))
		{
			throw new Error("The tour instance with the same 'id' already exists.");
		}

		const guide = new Guide(options);
		this.guides.set(guide.getId(), guide);
		guide.subscribe('UI.Tour.Guide:onFinish', () => {
			if (this.get(guide.getId()) === guide)
			{
				this.guides.delete(guide.getId());
			}
		});

		return guide;
	}

	add(options: GuideOptions): void
	{
		const guide = this.create(options);

		guide.subscribe('UI.Tour.Guide:onFinish', () => {
			this.handleTourFinish(guide);
		});

		if (this.currentGuide)
		{
			this.autoStartQueue.push(guide);
		}
		else
		{
			this.currentGuide = guide;
			guide.start();
		}
	}

	/**
	 * @public
	 * @param {string} id
	 * @returns {Guide|undefined}
	 */
	get(id: string): Guide | undefined
	{
		return this.guides.get(id);
	}

	/**
	 * @public
	 * @param {string} id
	 */
	remove(id: string): void
	{
		this.guides.delete(id);
		this.autoStartQueue = this.autoStartQueue.filter((guide) => guide.getId() !== id);
	}

	/**
	 * @public
	 * @returns {Guide|null}
	 */
	getCurrentGuide(): Guide | null
	{
		return this.currentGuide;
	}

	/**
	 * @private
	 * @param {Guide} guide
	 */
	handleTourFinish(guide: Guide): void
	{
		if (guide !== this.currentGuide)
		{
			return;
		}

		this.currentGuide = null;
		this.remove(guide.getId());

		const autoStartGuide = this.autoStartQueue.shift();
		if (autoStartGuide)
		{
			this.currentGuide = autoStartGuide;
			autoStartGuide.start();
		}
	}
}

export default new Manager();
