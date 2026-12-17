import { Loc } from 'main.core';
import { Tour } from '../tour/tour';

export type WalkthroughOptions = {
	id: string,
	root: HTMLElement | { current: HTMLElement | null },
	isOpen: () => boolean,
	canShow: () => boolean,
	canResume?: () => boolean,
	onFirstShow?: () => void,
	onFinish?: () => void,
};

export class Walkthrough extends Tour
{
	constructor(options: WalkthroughOptions)
	{
		const rootRef = 'current' in options.root ? options.root : { current: options.root };
		const isContextAvailable = (): boolean => rootRef.current?.isConnected === true && options.isOpen();
		super({
			id: options.id,
			canShow: () => isContextAvailable() && options.canShow(),
			canResume: () => isContextAvailable() && (options.canResume?.() ?? true),
			onFirstShow: options.onFirstShow,
			onFinish: options.onFinish,
			onEvents: true,
			steps: ['fields', 'rule', 'templates', 'start'].map((name) => ({
				target: () => rootRef.current?.querySelector<HTMLElement>(`[data-onboarding="${name}"]`) ?? null,
				title: Loc.getMessage(`CRM_DUPLICATE_SEARCH_ONBOARDING_TOUR_${name.toUpperCase()}_TITLE`) ?? '',
				text: Loc.getMessage(`CRM_DUPLICATE_SEARCH_ONBOARDING_TOUR_${name.toUpperCase()}_TEXT`) ?? '',
			})),
		});
	}
}
