/* eslint-disable */
type RestrictionsOnboardingOptions = {
	sectionUrl?: string | null;
};

declare namespace BX.Disk {
	/**
	 * The hint about the section of Disk restrictions, shown once to an administrator who has not been
	 * offered the section yet. Whether there is anything to offer is decided by the page: it carries
	 * the answer along with itself and raises the hint only when there is.
	 */
	class RestrictionsOnboarding {
		static show(options?: RestrictionsOnboardingOptions): void;
		constructor(bindElement: HTMLElement, options?: RestrictionsOnboardingOptions);
		show(): void;
	}
}
