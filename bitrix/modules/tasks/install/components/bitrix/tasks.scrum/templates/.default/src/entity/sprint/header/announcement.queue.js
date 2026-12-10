type AnnounceCallback = (texts: Array<string>, entity: Object) => void;

export class AnnouncementQueue
{
	constructor(announce: AnnounceCallback)
	{
		this.announce = announce;
		this.pendingTexts = new Map();
		this.isFlushScheduled = false;
	}

	enqueue(text: string, entity: Object, category: string): void
	{
		if (!this.pendingTexts.has(entity))
		{
			this.pendingTexts.set(entity, new Map());
		}

		this.pendingTexts.get(entity).set(category, text);

		if (this.isFlushScheduled)
		{
			return;
		}

		this.isFlushScheduled = true;
		void Promise.resolve().then(() => this.#flush());
	}

	#flush(): void
	{
		this.isFlushScheduled = false;

		const entities = [...this.pendingTexts.entries()];
		this.pendingTexts.clear();

		entities.forEach(([entity, textsByCategory]: [Object, Map<string, string>]) => {
			this.announce([...textsByCategory.values()], entity);
		});
	}
}
