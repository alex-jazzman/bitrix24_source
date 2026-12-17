import { Type } from 'main.core';
import { BannerDispatcher, Priority } from 'crm.integration.ui.banner-dispatcher';
import { TourManager } from 'crm.tour-manager';

import { Aha } from '../component/aha/aha';
import { Walkthrough } from '../component/walkthrough/walkthrough';
import { State, type OnboardingConfig } from '../model/state/state';
import { Preferences } from '../feature/preferences/preferences';
import { type Tour } from '../component/tour/tour';

type AhaSource = 'settings' | 'group-actions';

type AhaRegistration = {
	gridId: string,
	source?: AhaSource,
	target: HTMLElement,
	isAvailable: () => boolean,
	isMenuOpen: () => boolean,
	openSearch: () => Promise<void>,
};

type TourRegistration = {
	gridId: string,
	sliderId?: string,
	root: HTMLElement,
	isOpen: () => boolean,
};

type TourManagerLike = {
	registerWithLaunch: (tour: Tour) => void,
};

type GridContext = {
	gridId: string,
	config: OnboardingConfig,
	generation: number,
	configuredAt: number,
	aha: Aha | null,
	tour: Walkthrough | null,
	tourRoot: HTMLElement | null,
	tourRootRef: { current: HTMLElement | null } | null,
	tourStarted: boolean,
	ahaRegistrations: Map<AhaSource, AhaRegistration>,
	ahaObserver: MutationObserver | null,
	tourObserver: MutationObserver | null,
};

export class Onboarding
{
	#state: State;
	#preferences: Preferences;
	#tourManager: TourManagerLike;
	#bannerDispatcher: Pick<BannerDispatcher, 'toQueue'>;
	#grids: Map<string, GridContext> = new Map();
	#generations: Map<string, number> = new Map();

	constructor(
		state: State = new State(),
		preferences: Preferences = new Preferences(state),
		tourManager: TourManagerLike = TourManager.getInstance(),
		bannerDispatcher: Pick<BannerDispatcher, 'toQueue'> = new BannerDispatcher(),
	)
	{
		this.#state = state;
		this.#preferences = preferences;
		this.#tourManager = tourManager;
		this.#bannerDispatcher = bannerDispatcher;
	}

	configure(gridId: string, config: OnboardingConfig): void
	{
		const current = this.#grids.get(gridId);
		if (current)
		{
			this.#closeContext(current);
		}

		this.#state.configure(gridId, config);
		const generation = (this.#generations.get(gridId) ?? 0) + 1;
		this.#generations.set(gridId, generation);
		this.#grids.set(gridId, {
			gridId,
			config,
			generation,
			configuredAt: performance.now(),
			aha: null,
			tour: null,
			tourRoot: null,
			tourRootRef: null,
			tourStarted: false,
			ahaRegistrations: new Map(),
			ahaObserver: null,
			tourObserver: null,
		});
	}

	registerAha(registration: AhaRegistration): void
	{
		const context = this.#grids.get(registration.gridId);
		if (!context)
		{
			return;
		}

		context.ahaRegistrations.set(registration.source ?? 'settings', registration);
		this.#observeAhaTargets(context);
		this.#registerAha(context);
	}

	onMenuOpen(gridId: string, source: AhaSource = 'settings'): void
	{
		const context = this.#grids.get(gridId);
		const registration = context ? this.#getAhaRegistration(context) : null;
		if ((registration?.source ?? 'settings') === source && context?.aha?.isShown())
		{
			context.aha.dismiss();
		}
	}

	registerTour(registration: TourRegistration): void
	{
		const context = this.#grids.get(registration.gridId);
		if (!context || (context.tour && context.tourRoot === registration.root))
		{
			return;
		}

		if (!context.config.enabled || this.#state.hasStartedTour())
		{
			return;
		}

		context.tour?.close();
		if (context.tourRootRef)
		{
			context.tourRootRef.current = null;
		}
		const rootRef = { current: registration.root };
		const tour = new Walkthrough({
			id: this.#getId('tour', registration.gridId, context.generation),
			root: rootRef,
			isOpen: registration.isOpen,
			canShow: () => this.#canShowTour(context),
			canResume: () => this.#canResumeTour(context, registration),
			onFirstShow: () => {
				context.tourStarted = true;
				this.#preferences.beginTour();
			},
			onFinish: () => {
				context.tourStarted = true;
			},
		});
		context.tour = tour;
		context.tourRoot = registration.root;
		context.tourRootRef = rootRef;
		this.#queueWalkthrough(context, tour, registration.sliderId);
	}

	closeTour(gridId: string, root: HTMLElement): void
	{
		const context = this.#grids.get(gridId);
		if (!context || context.tourRoot !== root)
		{
			return;
		}

		const tour = context.tour;
		context.tourObserver?.disconnect();
		context.tourObserver = null;
		context.tour = null;
		context.tourRoot = null;
		if (context.tourRootRef)
		{
			context.tourRootRef.current = null;
			context.tourRootRef = null;
		}
		tour?.close();
	}

	#queueWalkthrough(context: GridContext, tour: Walkthrough, sliderId?: string): void
	{
		if (!tour.canShow())
		{
			this.#observeWalkthroughTargets(context, tour, sliderId);

			return;
		}

		context.tourObserver?.disconnect();
		context.tourObserver = null;

		this.#bannerDispatcher.toQueue((onDone: () => void) => {
			if (!tour.canShow())
			{
				onDone();
				this.#observeWalkthroughTargets(context, tour, sliderId);

				return;
			}

			const guide = tour.getGuide();
			let released = false;
			const finish = (): void => {
				if (!released)
				{
					released = true;
					guide.unsubscribe('UI.Tour.Guide:onFinish', finish);
					onDone();
				}
			};
			guide.subscribe('UI.Tour.Guide:onFinish', finish);
			try
			{
				tour.show();
			}
			finally
			{
				if (!tour.isShown())
				{
					finish();
				}
			}
		}, Priority.HIGH, { context: sliderId ? { sliderId } : {} });
	}

	#observeWalkthroughTargets(context: GridContext, tour: Walkthrough, sliderId?: string): void
	{
		if (context.tour !== tour || !context.tourRoot || Type.isUndefined(MutationObserver))
		{
			return;
		}

		context.tourObserver?.disconnect();
		const observer = new MutationObserver(() => {
			if (tour.canShow())
			{
				observer.disconnect();
				context.tourObserver = null;
				this.#queueWalkthrough(context, tour, sliderId);
			}
		});
		observer.observe(context.tourRoot, {
			attributes: true,
			attributeFilter: ['class', 'hidden', 'style'],
			childList: true,
			subtree: true,
		});
		context.tourObserver = observer;

		if (tour.canShow())
		{
			observer.disconnect();
			context.tourObserver = null;
			this.#queueWalkthrough(context, tour, sliderId);
		}
	}

	disposeGrid(gridId: string): void
	{
		const context = this.#grids.get(gridId);
		if (context)
		{
			this.#closeContext(context);
			this.#grids.delete(gridId);
		}

		this.#state.disposeGrid(gridId);
	}

	#canShowAha(context: GridContext, registration: AhaRegistration): boolean
	{
		const elapsed = performance.now() - context.configuredAt;
		const serverNow = context.config.serverNow + elapsed;

		return context.config.enabled
			&& context.config.ahaEligible
			&& context.config.ahaGroupKey !== null
			&& !this.#state.hasSeenAha(context.config.ahaGroupKey)
			&& serverNow < context.config.ahaExpiresAt
			&& registration.isAvailable()
			&& this.#isTargetVisible(registration.target)
			&& !registration.isMenuOpen()
		;
	}

	#registerAha(context: GridContext): void
	{
		if (
			this.#grids.get(context.gridId) !== context
			|| context.config.ahaGroupKey === null
			|| this.#state.hasSeenAha(context.config.ahaGroupKey)
		)
		{
			return;
		}

		if (!context.aha)
		{
			const getRegistration = (): AhaRegistration | null => this.#getAhaRegistration(context);
			context.aha = new Aha({
				id: this.#getId('aha', context.gridId, context.generation),
				target: () => getRegistration()?.target ?? null,
				canShow: () => {
					const registration = getRegistration();

					return registration !== null && this.#canShowAha(context, registration);
				},
				onFirstShow: () => this.#preferences.consumeAha(context.config.ahaGroupKey),
				onAction: () => {
					const registration = getRegistration();
					if (!registration)
					{
						return;
					}

					void registration.openSearch();
				},
			});
		}

		this.#tourManager.registerWithLaunch(context.aha);
	}

	#getAhaRegistration(context: GridContext): AhaRegistration | null
	{
		for (const source of ['settings', 'group-actions'] as const)
		{
			const registration = context.ahaRegistrations.get(source);
			if (registration && registration.isAvailable() && this.#isTargetVisible(registration.target))
			{
				return registration;
			}
		}

		return null;
	}

	#isTargetVisible(target: HTMLElement): boolean
	{
		if (!target.isConnected)
		{
			return false;
		}

		let element: HTMLElement | null = target;
		while (element)
		{
			const style = window.getComputedStyle(element);
			if (style.display === 'none' || style.visibility === 'hidden')
			{
				return false;
			}

			element = element.parentElement;
		}

		return true;
	}

	#observeAhaTargets(context: GridContext): void
	{
		context.ahaObserver?.disconnect();
		if (Type.isUndefined(MutationObserver))
		{
			return;
		}

		const roots = new Set<Element>();
		const gridRoot = document.getElementById(context.gridId);
		if (gridRoot)
		{
			roots.add(gridRoot);
		}

		for (const registration of context.ahaRegistrations.values())
		{
			if (registration.target.parentElement)
			{
				roots.add(registration.target.parentElement);
			}
		}

		const observer = new MutationObserver(() => this.#registerAha(context));
		for (const root of roots)
		{
			observer.observe(root, {
				attributes: true,
				attributeFilter: ['class', 'hidden', 'style'],
				childList: true,
				subtree: true,
			});
		}
		context.ahaObserver = observer;
	}

	#canShowTour(context: GridContext): boolean
	{
		return context.config.enabled && !this.#state.hasStartedTour();
	}

	#canResumeTour(context: GridContext, registration: TourRegistration): boolean
	{
		return this.#grids.get(registration.gridId) === context
			&& registration.root.isConnected
			&& registration.isOpen()
		;
	}

	#closeContext(context: GridContext): void
	{
		context.ahaObserver?.disconnect();
		context.ahaObserver = null;
		context.tourObserver?.disconnect();
		context.tourObserver = null;
		if (context.aha?.isShown())
		{
			context.aha.dismiss();
		}
		context.aha?.close();
		context.tour?.close();
		context.ahaRegistrations.clear();
		context.aha = null;
		context.tour = null;
		context.tourRoot = null;
		if (context.tourRootRef)
		{
			context.tourRootRef.current = null;
			context.tourRootRef = null;
		}
	}

	#getId(scenario: string, gridId: string, generation: number): string
	{
		return `crm.duplicate-search-onboarding.${scenario}.${gridId}.${generation}`;
	}
}
