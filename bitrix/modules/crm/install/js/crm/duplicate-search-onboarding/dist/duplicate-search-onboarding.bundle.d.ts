/* eslint-disable */
type OnboardingConfig = {
	enabled: boolean;
	ahaEligible: boolean;
	ahaGroupKey: AhaGroupKey | null;
	ahaSeen: boolean;
	tourStarted: boolean;
	ahaExpiresAt: number;
	serverNow: number;
};

type AhaGroupKey = 'deal' | 'smartInvoice' | 'quote' | 'dynamic';

declare namespace BX.Crm {
	class State {
		configure(gridId: string, config: OnboardingConfig): void;
		getConfig(gridId: string): OnboardingConfig | null;
		disposeGrid(gridId: string): void;
		markAhaSeen(ahaGroupKey: AhaGroupKey): void;
		markTourStarted(): void;
		hasSeenAha(ahaGroupKey: OnboardingConfig['ahaGroupKey']): boolean;
		hasStartedTour(): boolean;
	}

	class Preferences {
		constructor(state: State);
		consumeAha(ahaGroupKey: AhaGroupKey | null): void;
		beginTour(): void;
	}

	class DuplicateSearchOnboarding {
		static getInstance(): DuplicateSearchOnboarding;
		configure(gridId: string, config: OnboardingConfig): void;
		registerAha(registration: {
			gridId: string;
			source?: 'settings' | 'group-actions';
			target: HTMLElement;
			isAvailable: () => boolean;
			isMenuOpen: () => boolean;
			openSearch: () => Promise<void>;
		}): void;
		onMenuOpen(gridId: string, source?: 'settings' | 'group-actions'): void;
		registerTour(registration: {
			gridId: string;
			sliderId?: string;
			root: HTMLElement;
			isOpen: () => boolean;
		}): void;
		closeTour(gridId: string, root: HTMLElement): void;
		disposeGrid(gridId: string): void;
	}
}
