import { ajax, Type } from 'main.core';
import 'clipboard';
import { exportCard } from '../../feature/export-card';
import { type ShareSnapshot } from '../../model/share-snapshot';

export class ShareService
{
	#files = new Map<string, Promise<File>>();
	#links = new Map<string, Promise<string>>();
	#export: (snapshot: ShareSnapshot) => Promise<File>;

	constructor(exporter: (snapshot: ShareSnapshot) => Promise<File> = exportCard)
	{
		this.#export = exporter;
	}

	isShareApiAvailable(): boolean
	{
		return window.isSecureContext && Type.isFunction(navigator.share)
			&& Type.isFunction(navigator.canShare);
	}

	getFile(snapshot: ShareSnapshot): Promise<File>
	{
		return this.#cached(this.#files, snapshot, () => this.#export(snapshot));
	}

	getLink(snapshot: ShareSnapshot): Promise<string>
	{
		return this.#cached(this.#links, snapshot, async () => {
			if (snapshot.card.kind !== 'metric' && snapshot.card.kind !== 'avatar')
			{
				throw new TypeError('Annual summary card cannot be shared');
			}
			const { signedUserId, signedType } = snapshot.card.data;
			if (!Type.isStringFilled(signedUserId) || !Type.isStringFilled(signedType))
			{
				throw new TypeError('Annual summary share tokens are missing');
			}
			const response = await ajax.runAction('intranet.v2.AnnualSummary.getLink', {
				data: {
					signedUserId,
					signedType,
				},
			});

			return response.data.link;
		});
	}

	async copy(snapshot: ShareSnapshot): Promise<void>
	{
		const link = await this.getLink(snapshot);
		if (window.isSecureContext && navigator.clipboard)
		{
			try
			{
				await navigator.clipboard.writeText(link);

				return;
			}
			catch
			{}
		}
		if (!BX.clipboard?.copy(link))
		{
			throw new Error('Annual summary clipboard unavailable');
		}
	}

	async share(snapshot: ShareSnapshot): Promise<void>
	{
		const file = await this.getFile(snapshot);
		const data = { files: [file] };
		if (!this.isShareApiAvailable() || !navigator.canShare(data))
		{
			throw new Error('Annual summary image sharing unavailable');
		}
		await navigator.share(data);
	}

	async download(snapshot: ShareSnapshot): Promise<void>
	{
		const file = await this.getFile(snapshot);
		const url = URL.createObjectURL(file);
		try
		{
			const link = document.createElement('a');
			link.href = url;
			link.download = file.name;
			link.click();
		}
		finally
		{
			URL.revokeObjectURL(url);
		}
	}

	#cached<T>(cache: Map<string, Promise<T>>, snapshot: ShareSnapshot, create: () => Promise<T>): Promise<T>
	{
		const key = JSON.stringify(snapshot.card);
		if (!cache.has(key))
		{
			const promise = Promise.resolve().then(create).catch((error) => {
				cache.delete(key);
				throw error;
			});
			cache.set(key, promise);
		}

		return cache.get(key) as Promise<T>;
	}
}
