import { type ResourceDialogData } from './types';

export class DateBatches
{
	#batches: { [dateTs: number]: { [idsKey: string]: Promise<ResourceDialogData> } } = {};

	pendingIds(dateTs: number, idsToLoad: number[]): number[]
	{
		const requestedIds = new Set(
			Object.keys(this.#ofDate(dateTs))
				.flatMap((key: string) => key.split(','))
				.map((id: string) => Number(id)),
		);

		return idsToLoad.filter((id: number) => !requestedIds.has(id));
	}

	add(dateTs: number, ids: number[], request: Promise<ResourceDialogData>): Promise<ResourceDialogData>
	{
		this.#ofDate(dateTs)[ids.join(',')] = request;

		return request;
	}

	all(dateTs: number): Promise<ResourceDialogData[]>
	{
		return Promise.all(Object.values(this.#ofDate(dateTs)));
	}

	#ofDate(dateTs: number): { [idsKey: string]: Promise<ResourceDialogData> }
	{
		this.#batches[dateTs] ??= {};

		return this.#batches[dateTs];
	}
}
