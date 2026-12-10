import { type ProvisioningService } from '../infrastructure/service/provisioning-service';

type ShowProvisioningOptions = {
	service: Pick<ProvisioningService, 'load'>,
	onLoading: () => void,
	onUri: (uri: string) => void,
	onError: () => void,
	onClose: () => void,
};

export class ShowProvisioning
{
	#options: ShowProvisioningOptions | null;
	#generation: number = 0;
	#loading: boolean = false;
	#active: boolean = false;

	constructor(options: ShowProvisioningOptions)
	{
		this.#options = options;
	}

	async show(): Promise<void>
	{
		if (this.#options === null || this.#loading)
		{
			return;
		}

		const generation = ++this.#generation;
		this.#loading = true;
		this.#active = true;
		try
		{
			this.#options.onLoading();
			if (!this.#isCurrent(generation))
			{
				return;
			}

			let uri: string | null = await this.#options.service.load();
			try
			{
				if (this.#isCurrent(generation))
				{
					this.#options.onUri(uri);
				}
			}
			finally
			{
				uri = null;
			}
		}
		catch
		{
			if (this.#isCurrent(generation))
			{
				this.#options.onError();
			}
		}
		finally
		{
			if (this.#isCurrent(generation))
			{
				this.#loading = false;
			}
		}
	}

	close(): void
	{
		++this.#generation;
		this.#loading = false;
		if (this.#active)
		{
			this.#active = false;
			this.#options?.onClose();
		}
	}

	destroy(): void
	{
		try
		{
			this.close();
		}
		finally
		{
			this.#options = null;
		}
	}

	#isCurrent(generation: number): boolean
	{
		return this.#options !== null && this.#active && this.#generation === generation;
	}
}
