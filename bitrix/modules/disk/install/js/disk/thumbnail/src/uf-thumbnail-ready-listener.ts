import { ajax as Ajax, Dom, Reflection, Type } from 'main.core';

type StatusIdentity = { attachedId: number, objectId: number, contentId: number };
type Identity = StatusIdentity & { url: string };
type Pending = Identity & {
	icon: HTMLElement, loading: boolean, retry: boolean, ready: boolean, statusQueued: boolean,
};
type PullClient = {
	subscribe: (params: { moduleId: string, command: string, callback: (params: unknown) => void }) => unknown,
	extendWatch: (tag: string) => void,
	clearWatch: (tag: string) => void,
};

const EXTEND_INTERVAL = 600_000;
const STATUS_BATCH_SIZE = 100;

export class UfThumbnailReadyListener
{
	static #instance: UfThumbnailReadyListener;
	#pending: Map<HTMLElement, Pending> = new Map();
	#tags: Set<string> = new Set();
	#pull: PullClient | null = null;
	#unsubscribe: (() => void) | null = null;
	#timer: number | null = null;
	#statusTimer: number | null = null;
	#statusLoading: boolean = false;

	static observe(root: HTMLElement): void
	{
		if (!Type.isDomNode(root))
		{
			return;
		}

		this.#instance ??= new UfThumbnailReadyListener();
		this.#instance.#observe(root);
	}

	#observe(root: HTMLElement): void
	{
		this.#prune();
		if (!this.#start())
		{
			return;
		}

		root.querySelectorAll<HTMLElement>('[data-disk-uf-thumbnail]').forEach((icon) => {
			if (this.#pending.has(icon))
			{
				return;
			}

			const identity = this.#readIdentity(icon);
			if (!identity)
			{
				return;
			}

			const pending = { ...identity, icon, loading: false, retry: false, ready: false, statusQueued: true };
			this.#pending.set(icon, pending);
			const tag = this.#tag(pending);
			if (!this.#tags.has(tag))
			{
				this.#tags.add(tag);
				this.#pull?.extendWatch(tag);
			}
		});
		this.#prune();
		this.#scheduleStatus();
	}

	#scheduleStatus(): void
	{
		if (this.#statusLoading || this.#statusTimer !== null
			|| ![...this.#pending.values()].some((pending) => pending.statusQueued && !pending.ready))
		{
			return;
		}

		this.#statusTimer = setTimeout(() => {
			this.#statusTimer = null;
			void this.#checkStatus();
		}, 0);
	}

	async #checkStatus(): Promise<void>
	{
		this.#prune();
		const items = new Map<string, StatusIdentity>();
		const requested: Pending[] = [];
		for (const pending of this.#pending.values())
		{
			if (!pending.statusQueued || pending.ready)
			{
				continue;
			}

			const key = this.#statusKey(pending);
			if (!items.has(key) && items.size >= STATUS_BATCH_SIZE)
			{
				continue;
			}

			const { attachedId, objectId, contentId } = pending;
			items.set(key, { attachedId, objectId, contentId });
			pending.statusQueued = false;
			requested.push(pending);
		}

		if (items.size === 0)
		{
			return;
		}

		this.#statusLoading = true;
		try
		{
			const response = await Ajax.runComponentAction(
				'bitrix:disk.uf.file',
				'getThumbnailStatus',
				{ mode: 'class', data: { items: [...items.values()] } },
			);
			const ready = response?.data?.ready;
			if (!Array.isArray(ready))
			{
				return;
			}

			for (const pending of requested)
			{
				if (!pending.ready && this.#isCurrent(pending) && ready.some((item) => {
					return Type.isPlainObject(item) && item.attachedId === pending.attachedId
						&& item.objectId === pending.objectId && item.contentId === pending.contentId;
				}))
				{
					pending.ready = true;
					this.#load(pending.icon);
				}
			}
		}
		catch
		{
			// Pull remains subscribed if the one-time readiness check fails.
		}
		finally
		{
			this.#statusLoading = false;
			this.#prune();
			this.#scheduleStatus();
		}
	}

	#statusKey(identity: StatusIdentity): string
	{
		return `${identity.attachedId}_${identity.objectId}_${identity.contentId}`;
	}

	#start(): boolean
	{
		if (this.#pull)
		{
			return true;
		}

		const pull = Reflection.getClass('BX.PULL') as unknown as PullClient | null;
		if (!pull || !Type.isFunction(pull.subscribe) || !Type.isFunction(pull.extendWatch)
			|| !Type.isFunction(pull.clearWatch))
		{
			return false;
		}

		this.#pull = pull;
		const unsubscribe = pull.subscribe({
			moduleId: 'disk',
			command: 'ufThumbnailReady',
			callback: this.#handleEvent,
		});
		this.#unsubscribe = Type.isFunction(unsubscribe) ? unsubscribe as () => void : null;
		this.#timer = setInterval(this.#extend, EXTEND_INTERVAL);

		return true;
	}

	#handleEvent = (params: unknown): void => {
		if (!Type.isPlainObject(params))
		{
			return;
		}

		const { objectId, contentId } = params as { objectId?: unknown, contentId?: unknown };
		this.#prune();
		for (const pending of this.#pending.values())
		{
			if (pending.objectId === Number(objectId) && pending.contentId === Number(contentId))
			{
				pending.ready = true;
				this.#load(pending.icon);
			}
		}
	};

	#load(icon: HTMLElement): void
	{
		const pending = this.#pending.get(icon);
		if (!pending)
		{
			return;
		}

		if (pending.loading)
		{
			pending.retry = true;

			return;
		}

		pending.loading = true;
		pending.retry = false;
		const image = new Image();
		image.onload = () => {
			if (this.#isCurrent(pending) && image.naturalWidth > 0)
			{
				Dom.addClass(image, ['disk-uf-file-thumbnail', 'disk-uf-file-thumbnail-document']);
				image.alt = pending.icon.closest('.feed-com-file-wrap')
					?.querySelector('.feed-com-file-name')?.textContent ?? '';
				Dom.replace(pending.icon, image);
				this.#pending.delete(pending.icon);
			}
			this.#finish(pending);
		};
		image.onerror = () => this.#finish(pending);
		image.src = pending.url;
	}

	#finish(completed: Pending): void
	{
		const pending = this.#pending.get(completed.icon);
		if (pending !== completed)
		{
			this.#prune();

			return;
		}

		pending.loading = false;
		if (pending.retry && this.#isCurrent(pending))
		{
			this.#load(pending.icon);
		}
		this.#prune();
	}

	#isCurrent(pending: Pending): boolean
	{
		const identity = this.#readIdentity(pending.icon);

		return pending.icon.isConnected && this.#pending.get(pending.icon) === pending
			&& identity?.attachedId === pending.attachedId && identity?.objectId === pending.objectId
			&& identity?.contentId === pending.contentId
			&& identity?.url === pending.url
			&& !pending.icon.querySelector('.disk-locked-document-block-icon-small-file');
	}

	#readIdentity(icon: HTMLElement): Identity | null
	{
		try
		{
			const identity = JSON.parse(icon.dataset.diskUfThumbnail ?? '') as Identity;
			if (!Type.isPlainObject(identity) || !Type.isStringFilled(identity.url)
				|| !Number.isInteger(identity.attachedId) || identity.attachedId <= 0
				|| !Number.isInteger(identity.objectId) || identity.objectId <= 0
				|| !Number.isInteger(identity.contentId) || identity.contentId <= 0)
			{
				return null;
			}
			const url = new URL(identity.url, window.location.href);

			return url.origin === window.location.origin ? identity : null;
		}
		catch
		{
			return null;
		}
	}

	#tag(identity: Identity): string
	{
		return `disk_thumbnail_file_${identity.objectId}_${identity.contentId}`;
	}

	#extend = (): void => {
		this.#prune();
		this.#tags.forEach((tag) => this.#pull?.extendWatch(tag));
	};

	#prune(): void
	{
		const activeTags = new Set<string>();
		this.#pending.forEach((pending, icon) => {
			if (this.#isCurrent(pending))
			{
				activeTags.add(this.#tag(pending));
			}
			else
			{
				this.#pending.delete(icon);
			}
		});
		this.#tags.forEach((tag) => {
			if (!activeTags.has(tag))
			{
				this.#pull?.clearWatch(tag);
				this.#tags.delete(tag);
			}
		});
		if (this.#pending.size === 0)
		{
			if (this.#statusTimer !== null)
			{
				clearTimeout(this.#statusTimer);
				this.#statusTimer = null;
			}

			if (!Type.isNull(this.#timer))
			{
				clearInterval(this.#timer);
				this.#timer = null;
			}
			// clearWatch releases only the local renewal queue; the shared server watch remains intact.
			this.#unsubscribe?.();
			this.#unsubscribe = null;
			this.#pull = null;
		}
	}
}
