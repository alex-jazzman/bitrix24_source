export type AhaGroupKey = 'deal' | 'smartInvoice' | 'quote' | 'dynamic';

export type OnboardingConfig = {
	enabled: boolean,
	ahaEligible: boolean,
	ahaGroupKey: AhaGroupKey | null,
	ahaSeen: boolean,
	tourStarted: boolean,
	ahaExpiresAt: number,
	serverNow: number,
};

type GridConfig = Omit<OnboardingConfig, 'ahaSeen' | 'tourStarted'>;

export class State
{
	#ahaSeenByGroup: Map<AhaGroupKey, boolean> = new Map();
	#tourStarted: boolean = false;
	#grids: Map<string, GridConfig> = new Map();

	configure(gridId: string, config: OnboardingConfig): void
	{
		const { ahaSeen, tourStarted, ...gridConfig } = config;
		if (ahaSeen && gridConfig.ahaGroupKey)
		{
			this.#ahaSeenByGroup.set(gridConfig.ahaGroupKey, true);
		}
		this.#tourStarted = this.#tourStarted || tourStarted;
		this.#grids.set(gridId, gridConfig);
	}

	getConfig(gridId: string): OnboardingConfig | null
	{
		const config = this.#grids.get(gridId);
		if (!config)
		{
			return null;
		}

		return {
			...config,
			ahaSeen: config.ahaGroupKey !== null && this.hasSeenAha(config.ahaGroupKey),
			tourStarted: this.#tourStarted,
		};
	}

	disposeGrid(gridId: string): void
	{
		this.#grids.delete(gridId);
	}

	markAhaSeen(ahaGroupKey: AhaGroupKey): void
	{
		this.#ahaSeenByGroup.set(ahaGroupKey, true);
	}

	markTourStarted(): void
	{
		this.#tourStarted = true;
	}

	hasSeenAha(ahaGroupKey: OnboardingConfig['ahaGroupKey']): boolean
	{
		return ahaGroupKey !== null && this.#ahaSeenByGroup.get(ahaGroupKey) === true;
	}

	hasStartedTour(): boolean
	{
		return this.#tourStarted;
	}
}
