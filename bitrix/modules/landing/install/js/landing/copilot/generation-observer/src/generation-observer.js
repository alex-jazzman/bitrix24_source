const pullHandlers = new Set();
const landingIdResolvers = new Set();
const shownCompanyQuotaGenerations = new Set();

const normalizeLandingId = (landingId) => Math.max(0, parseInt(landingId, 10) || 0);

export class GenerationObserver
{
	static INTERVAL = 30000;

	generationId: number;
	landingId: number;
	#intervalId: ?number = null;
	#isSubscribed: boolean = false;
	#companyQuotaRefused: boolean = false;
	#onCompanyQuotaError: ?Function = null;

	static registerPullHandler(handler: Function | {handle: Function}): Function
	{
		if (
			typeof handler !== 'function'
			&& typeof handler?.handle !== 'function'
		)
		{
			return () => {};
		}

		pullHandlers.add(handler);

		return () => {
			pullHandlers.delete(handler);
		};
	}

	static registerLandingIdResolver(resolver: Function): Function
	{
		if (typeof resolver !== 'function')
		{
			return () => {};
		}

		landingIdResolvers.add(resolver);

		return () => {
			landingIdResolvers.delete(resolver);
		};
	}

	static resolveLandingId(): number
	{
		let landingId = 0;

		landingIdResolvers.forEach((resolver) => {
			if (landingId > 0)
			{
				return;
			}

			try
			{
				landingId = normalizeLandingId(resolver());
			}
			catch (error)
			{
				landingId = 0;
			}
		});

		return landingId;
	}

	constructor(generationId: ?number = null, options: {landingId?: ?number, onCompanyQuotaError?: Function} = {})
	{
		this.generationId = Math.max(0, parseInt(generationId, 10) || 0);
		this.landingId = Math.max(
			0,
			parseInt(options.landingId, 10) || 0,
			GenerationObserver.resolveLandingId(),
		);
		this.#onCompanyQuotaError = typeof options.onCompanyQuotaError === 'function'
			? options.onCompanyQuotaError
			: null;
		this.onGenerationRestart = this.onGenerationRestart.bind(this);
	}

	getGenerationId(): number
	{
		return this.generationId;
	}

	getLandingId(): number
	{
		return this.landingId || GenerationObserver.resolveLandingId();
	}

	observe(error: ?Object = null)
	{
		this.#handleCompanyQuotaError(error, this.generationId);
		if (this.generationId > 0)
		{
			this.restartObserve();
		}

		if (this.#isSubscribed)
		{
			return;
		}

		this.#isSubscribed = true;

		BX.PULL.subscribe({
			type: BX.PullClient.SubscriptionType.Server,
			moduleId: 'landing',
			callback: (event) => {
				const command = event.command;
				const eventGenerationId = Number(event.params?.generationId);
				if (
					command === 'LandingCopilotGeneration:onGenerationError'
					&& (
						eventGenerationId === this.generationId
						|| (this.generationId === 0 && this.getLandingId() > 0
							&& Number(event.params?.landingId) === this.getLandingId())
					)
				)
				{
					this.#handleCompanyQuotaError(event.params?.params?.error, eventGenerationId);
				}

				for (const handler of pullHandlers)
				{
					if (typeof handler?.handle === 'function')
					{
						if (handler.handle(event, this) === true)
						{
							return;
						}
					}
					else if (typeof handler === 'function')
					{
						if (handler(event, this) === true)
						{
							return;
						}
					}
				}

				if (this.generationId <= 0)
				{
					return;
				}

				if (
					event.params.generationId !== undefined
					&& event.params.generationId !== this.generationId
				)
				{
					return;
				}

				if (
					command === 'LandingCopilotGeneration:onStepExecute'
					|| command === 'LandingCopilotGeneration:onPreviewImageCreate'
					|| command === 'LandingCopilotGeneration:onCopilotImageCreate'
				)
				{
					this.restartObserve();
				}

				if (command === 'LandingCopilotGeneration:onCopilotTimeIsOver')
				{
					this.onGenerationRestart();
				}

				if (
					command === 'LandingCopilotGeneration:onGenerationError'
					|| command === 'LandingCopilotGeneration:onGenerationFinish'
				)
				{
					this.stopObserve();
				}
			},
		});
	}

	restartObserve()
	{
		if (this.generationId <= 0 || this.#companyQuotaRefused)
		{
			return;
		}

		if (this.#intervalId)
		{
			clearInterval(this.#intervalId);
		}

		this.#intervalId = setInterval(this.onGenerationRestart, GenerationObserver.INTERVAL);
	}

	stopObserve()
	{
		if (this.#intervalId)
		{
			clearInterval(this.#intervalId);
			this.#intervalId = null;
		}
	}

	onGenerationRestart()
	{
		if (this.generationId <= 0 || this.#companyQuotaRefused)
		{
			return;
		}

		BX.ajax.runAction(
			'landing.api.copilot.executeGeneration',
			{
				data: {
					generationId: this.generationId,
				},
			},
		).catch((response) => {
			this.#handleCompanyQuotaError(response?.errors?.[0], this.generationId);
		});

		this.restartObserve();
	}

	#handleCompanyQuotaError(error: ?Object, generationId: number): void
	{
		const quota = error?.customData?.companyQuota;
		if (generationId <= 0 || quota?.scope !== 'company')
		{
			return;
		}

		this.stopObserve();
		if (!this.#companyQuotaRefused)
		{
			this.#companyQuotaRefused = true;
			this.#onCompanyQuotaError?.({generationId, error});
		}
		if (!shownCompanyQuotaGenerations.has(generationId))
		{
			shownCompanyQuotaGenerations.add(generationId);
			BX.Runtime.loadExtension('ai.ajax-error-handler')
				.then(({ AjaxErrorHandler }) => AjaxErrorHandler.handleCompanyQuota?.(quota))
				.catch(() => shownCompanyQuotaGenerations.delete(generationId));
		}
	}
}
