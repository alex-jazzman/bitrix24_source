import { SidePanel } from 'main.sidepanel';

export class BillingReturn
{
	#disposed = false;
	#active = false;

	open(url: string, read: () => Promise<void>): boolean
	{
		if (this.#disposed || this.#active)
		{
			return false;
		}
		this.#active = true;
		let returned = false;
		try
		{
			const opened = SidePanel.Instance.open(url, {
				cacheable: false,
				events: {
					onCloseComplete: () => {
						if (returned || this.#disposed)
						{
							return;
						}
						returned = true;
						void read().catch(() => {}).finally(() => {
							this.#active = false;
						});
					},
				},
			});
			if (!opened)
			{
				this.#active = false;
			}

			return Boolean(opened);
		}
		catch
		{
			this.#active = false;

			return false;
		}
	}

	dispose(): void
	{
		this.#disposed = true;
	}
}
