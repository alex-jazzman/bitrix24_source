import { ajax, Runtime, Type } from 'main.core';

type PickerItem = { objectId: number };
type Picker = {
	open: (options: {
		selectionMode: 'multiple',
		maxItems: number,
		onSelect: (result: { items: PickerItem[] }) => void,
		onError: () => void,
		onClose: () => void,
	}) => void,
	close: () => void,
};

type ConfirmedFile = Record<string, unknown> & { serverFileId: string };
type SelectionData = { files: ConfirmedFile[], proof: string };

type DiskSelectionOptions = {
	action: string,
	signedScope: string,
	remainingSlots: () => number,
	onConfirmed: (data: SelectionData) => void,
	onError?: () => void,
	onPending?: (pending: boolean) => void,
	loadPicker?: () => Promise<Picker>,
	request?: (action: string, data: { signedScope: string, objectIds: number[] }) => Promise<unknown>,
};

export class DiskSelection
{
	#options: DiskSelectionOptions;
	#picker: Picker | null = null;
	#destroyed = false;
	#requestId = 0;
	#busy = false;
	#pendingCount = 0;

	constructor(options: DiskSelectionOptions)
	{
		if (!Type.isStringFilled(options.action) || !Type.isStringFilled(options.signedScope))
		{
			throw new TypeError('Disk selection requires a signed action.');
		}

		this.#options = options;
	}

	async open(): Promise<void>
	{
		const remaining = this.#options.remainingSlots();
		if (
			this.#destroyed
			|| this.#busy
			|| this.#picker !== null
			|| this.#pendingCount > 0
			|| !Number.isInteger(remaining)
			|| remaining < 1
		)
		{
			return;
		}

		this.#busy = true;
		const requestId = ++this.#requestId;
		try
		{
			const loadPicker = this.#options.loadPicker ?? (async (): Promise<Picker> => {
				const { DiskPicker } = await Runtime.loadExtension('disk.disk-picker') as unknown as {
					DiskPicker: new () => Picker,
				};

				return new DiskPicker();
			});
			const picker = await loadPicker();
			if (this.#destroyed || requestId !== this.#requestId)
			{
				picker.close();

				return;
			}

			this.#picker = picker;
			picker.open({
				selectionMode: 'multiple',
				maxItems: remaining,
				onSelect: (result): void => {
					void this.#confirm(result.items, requestId);
				},
				onError: (): void => {
					if (this.#picker === picker)
					{
						this.#picker = null;
					}

					if (!this.#destroyed && requestId === this.#requestId)
					{
						this.#options.onError?.();
					}
				},
				onClose: (): void => {
					if (this.#picker === picker)
					{
						this.#picker = null;
					}
				},
			});
		}
		catch
		{
			this.#picker = null;
			if (!this.#destroyed && requestId === this.#requestId)
			{
				this.#options.onError?.();
			}
		}
		finally
		{
			this.#busy = false;
		}
	}

	async confirmObjectIds(objectIds: number[]): Promise<void>
	{
		if (this.#destroyed)
		{
			return;
		}

		if (this.#busy || this.#picker !== null || this.#pendingCount > 0)
		{
			this.#options.onError?.();

			return;
		}

		await this.#confirm(objectIds.map((objectId): PickerItem => ({ objectId })), this.#requestId);
	}

	async #confirm(items: PickerItem[], requestId: number): Promise<void>
	{
		if (this.#destroyed || requestId !== this.#requestId || !Array.isArray(items))
		{
			return;
		}

		const objectIds = [...new Set(items.map((item): number => item.objectId))];
		if (
			objectIds.length === 0
			|| objectIds.length > this.#options.remainingSlots()
			|| objectIds.some((id): boolean => !Number.isSafeInteger(id) || id < 1)
		)
		{
			return;
		}

		const request = this.#options.request ?? (async (action, data): Promise<unknown> => {
			return ajax.runAction(action, { data });
		});
		this.#pendingCount++;
		this.#options.onPending?.(true);
		try
		{
			const response = await request(this.#options.action, {
				signedScope: this.#options.signedScope,
				objectIds,
			});
			if (this.#destroyed || requestId !== this.#requestId)
			{
				return;
			}

			const data = this.#readConfirmedData(response, objectIds);
			if (data === null)
			{
				this.#options.onError?.();

				return;
			}
			const remaining = this.#options.remainingSlots();
			if (!Number.isInteger(remaining) || objectIds.length > remaining)
			{
				return;
			}

			this.#options.onConfirmed(data);
		}
		catch
		{
			if (!this.#destroyed && requestId === this.#requestId)
			{
				this.#options.onError?.();
			}
		}
		finally
		{
			this.#pendingCount = Math.max(0, this.#pendingCount - 1);
			if (!this.#destroyed)
			{
				this.#options.onPending?.(this.#pendingCount > 0);
			}
		}
	}

	#readConfirmedData(response: unknown, objectIds: number[]): SelectionData | null
	{
		const data = (response as { data?: unknown })?.data;
		if (!Type.isPlainObject(data) || !Type.isArray(data.files) || !Type.isStringFilled(data.proof))
		{
			return null;
		}

		const allowedIds = new Set(objectIds.map((id): string => `n${id}`));
		const files = data.files as ConfirmedFile[];
		if (
			files.length !== objectIds.length
			|| files.some((file): boolean => !Type.isPlainObject(file) || !allowedIds.delete(file.serverFileId))
			|| allowedIds.size > 0
		)
		{
			return null;
		}

		return { files, proof: data.proof };
	}

	destroy(): void
	{
		this.#destroyed = true;
		this.#requestId++;
		this.#pendingCount = 0;
		this.#options.onPending?.(false);
		this.#picker?.close();
		this.#picker = null;
	}
}
