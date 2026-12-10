import { inject, shallowRef, type InjectionKey } from 'ui.vue3';

import {
	type NavigationTarget,
	type NavigationTargets,
} from '../infrastructure/service/navigation/types';

export type NavigationContext = Readonly<{
	get: (navigationId: string) => NavigationTarget | null,
	replaceTargets: (navigation: NavigationTargets) => void,
}>;

export const navigationContextKey: InjectionKey<NavigationContext> = Symbol('crm-settings-hub-navigation');

export function createNavigationContext(navigation: NavigationTargets): NavigationContext
{
	const targets = shallowRef(navigation);

	return {
		get(navigationId: string): NavigationTarget | null
		{
			return Object.hasOwn(targets.value, navigationId) ? targets.value[navigationId] : null;
		},
		replaceTargets(nextNavigation: NavigationTargets): void
		{
			targets.value = nextNavigation;
		},
	};
}

export function useNavigationContext(): NavigationContext
{
	const context = inject(navigationContextKey, null);
	if (context === null)
	{
		throw new Error('CRM Settings Hub navigation provider is missing');
	}

	return context;
}

export function useNavigationTarget(navigationId: string): NavigationTarget | null
{
	return useNavigationContext().get(navigationId);
}
