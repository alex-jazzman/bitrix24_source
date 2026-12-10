import { type PresenceConfig } from '../const/presence';
import { loadHeaderExtension, type PresenceChannelInstance } from '../lib/deferred-header/deferred-header';

/**
 * The live channel of the roster under the name the pages have always used. The channel itself lives
 * in the extension of the application of the header and keeps its roster in the store of the header,
 * so it is created only once that extension has arrived; a stop before that cancels the start.
 */
export class PresenceChannel
{
	#componentName: string;
	#pullClient: unknown;
	#channel: PresenceChannelInstance | null = null;
	#isStopped: boolean = false;

	constructor(componentName: string, pullClient: unknown = null)
	{
		this.#componentName = componentName;
		this.#pullClient = pullClient;
	}

	/**
	 * @returns whether the live channel is open; a channel stopped or refused before it arrived is not.
	 */
	async start(config: PresenceConfig): Promise<boolean>
	{
		if (this.#isStopped || this.#channel !== null)
		{
			return false;
		}

		const extension = await loadHeaderExtension();
		if (extension === null || this.#isStopped || this.#channel !== null)
		{
			return false;
		}

		this.#channel = new extension.PresenceChannel(this.#componentName, this.#pullClient);

		return this.#channel.start(config);
	}

	stop(): void
	{
		if (this.#isStopped)
		{
			return;
		}

		this.#isStopped = true;
		this.#channel?.stop();
	}
}
