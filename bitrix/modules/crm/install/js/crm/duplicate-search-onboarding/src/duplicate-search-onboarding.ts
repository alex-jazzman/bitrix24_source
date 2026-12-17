import { Onboarding } from './application/onboarding';
import type { OnboardingConfig } from './model/state/state';

export class DuplicateSearchOnboarding
{
	static #instance: DuplicateSearchOnboarding | null = null;

	#onboarding: Onboarding = new Onboarding();

	static getInstance(): DuplicateSearchOnboarding
	{
		this.#instance ??= new DuplicateSearchOnboarding();

		return this.#instance;
	}

	configure(gridId: string, config: OnboardingConfig): void
	{
		this.#onboarding.configure(gridId, config);
	}

	registerAha(registration: {
		gridId: string,
		source?: 'settings' | 'group-actions',
		target: HTMLElement,
		isAvailable: () => boolean,
		isMenuOpen: () => boolean,
		openSearch: () => Promise<void>,
	}): void
	{
		this.#onboarding.registerAha(registration);
	}

	onMenuOpen(gridId: string, source: 'settings' | 'group-actions' = 'settings'): void
	{
		this.#onboarding.onMenuOpen(gridId, source);
	}

	registerTour(registration: { gridId: string, sliderId?: string, root: HTMLElement, isOpen: () => boolean }): void
	{
		this.#onboarding.registerTour(registration);
	}

	closeTour(gridId: string, root: HTMLElement): void
	{
		this.#onboarding.closeTour(gridId, root);
	}

	disposeGrid(gridId: string): void
	{
		this.#onboarding.disposeGrid(gridId);
	}
}
