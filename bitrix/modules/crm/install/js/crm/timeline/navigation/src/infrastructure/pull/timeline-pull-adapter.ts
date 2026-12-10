export class TimelinePullAdapter
{
	#scheduler: any;
	constructor(scheduler: any)
	{
		this.#scheduler = scheduler;
	}

	process(action: any): boolean
	{
		const historyAffected = action?.stream === 'history'
			|| action?.stream === 'fixedHistory'
			|| action?.params?.fromStream === 'history';
		if (historyAffected)
		{
			return this.#scheduler.onHistoryPull(action);
		}

		return false;
	}
}
