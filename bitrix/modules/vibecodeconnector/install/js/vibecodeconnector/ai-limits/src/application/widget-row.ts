import { Dom, Loc } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { BitrixVue, nextTick, type App as VueApp } from 'ui.vue3';
import { createPinia } from 'ui.vue3.pinia';
import { Tooltip, TooltipPosition, TooltipTrigger } from 'ui.system.tooltip';

import { type Scope, type LimitsView } from '../const/types';
import { useLimitsStore } from '../model/limits-store';
import { LoadLimits } from '../feature/load-limits';
import { Onboarding } from '../feature/onboarding';
import { PersonalRow } from '../component/personal-row';
import { CompanyRow } from '../component/company-row';
import { AiLimits } from './ai-limits';

export class WidgetRow
{
	#app: VueApp | null = null;
	#loader: LoadLimits | null = null;
	#store: ReturnType<typeof useLimitsStore> | null = null;
	#onboarding = new Onboarding();
	#hintShown = false;
	#hintTimer: ReturnType<typeof setTimeout> | null = null;
	#tooltip: Tooltip | null = null;
	#disposed = false;
	#visit: { dismissed: boolean, suspended: boolean, acknowledged: boolean } | null = null;

	constructor(
		private scope: Scope,
		private container: HTMLElement,
		private facade: AiLimits,
		private initialView: LimitsView,
		private onHintVisibility: (shown: boolean, sliderOpening: boolean) => void = () => {},
		private openPersonal?: (view: LimitsView) => void,
		private onOpen?: (scope: Scope) => void,
	)
	{}

	mount(): void
	{
		if (this.#disposed || this.#app)
		{
			return;
		}
		const pinia = createPinia();
		const store = useLimitsStore(pinia);
		this.#store = store;
		const loader = new LoadLimits(store, undefined, { retryDelayMs: 60000 });
		this.#loader = loader;
		loader.pause();
		loader.hydrate(this.initialView);
		this.#app = BitrixVue.createApp({
			name: 'VibecodeconnectorAiLimitsWidgetRow',
			components: { PersonalRow, CompanyRow },
			setup: () => ({
				store,
				scope: this.scope,
				open: () => this.open(),
			}),
			template: `
				<template v-if="store.view">
					<PersonalRow v-if="scope === 'personal'" :view="store.view" :openPersonal="open"/>
					<CompanyRow v-else :view="store.view" :openCompany="open"/>
				</template>
			`,
		});
		this.#app.use(pinia);
		this.#app.mount(this.container);
	}

	update(view: LimitsView): void
	{
		if (view.scope === this.scope)
		{
			this.#loader?.hydrate(view);
		}
	}

	async show(): Promise<void>
	{
		if (this.#disposed || this.#visit)
		{
			return;
		}
		this.mount();
		this.#loader?.resume();
		const view = this.#store?.view;
		const visit = { dismissed: false, suspended: false, acknowledged: false };
		this.#visit = visit;
		EventEmitter.subscribe('SidePanel.Slider:onOpenStart', this.onSliderOpen);
		await nextTick();
		if (this.#visit === visit && !visit.dismissed && !visit.suspended && view && this.#onboarding.shouldShow(view))
		{
			this.setHint(true);
			this.acknowledge();
		}
	}

	private open(): void
	{
		this.dismiss(true);
		this.onOpen?.(this.scope);
		if (this.scope === 'personal')
		{
			const view = this.#store?.view ?? this.initialView;
			if (this.openPersonal)
			{
				this.openPersonal(view);
			}
			else
			{
				this.facade.openPersonalPopup(undefined, view);
			}
		}
		else
		{
			this.facade.openCompany();
		}
	}

	private dismiss(opened = false): void
	{
		const visit = this.#visit;
		if (visit && !visit.dismissed && (opened || this.#hintShown))
		{
			visit.dismissed = true;
			this.setHint(false);
			this.acknowledge();
		}
	}

	private acknowledge(): void
	{
		const view = this.#store?.view;
		if (this.#visit && !this.#visit.acknowledged && view && this.#onboarding.shouldShow(view))
		{
			this.#visit.acknowledged = true;
			void this.#onboarding.markOnboardingSeen().catch(() => {});
		}
	}

	private setHint(shown: boolean, sliderOpening = false): void
	{
		if (this.#hintShown !== shown)
		{
			this.#hintShown = shown;
			if (shown)
			{
				this.#tooltip = new Tooltip({
					target: this.container.querySelector('.vibecodeconnector-ai-limits-personal-row__label')
						?? this.container,
					content: Loc.getMessage('VIBECODECONNECTOR_AI_LIMITS_ONBOARDING') ?? '',
					position: TooltipPosition.Bottom,
					trigger: TooltipTrigger.Manual,
					maxWidth: 260,
					events: { onHide: () => this.dismiss() },
				});
				this.#tooltip.show();
				this.#tooltip.getBubble()?.setAttribute('data-testid', 'ai-limits-onboarding');
				this.#hintTimer = setTimeout(() => this.dismiss(), 9000);
			}
			else
			{
				if (this.#hintTimer !== null)
				{
					clearTimeout(this.#hintTimer);
					this.#hintTimer = null;
				}
				const tooltip = this.#tooltip;
				this.#tooltip = null;
				tooltip?.destroy();
			}
			this.onHintVisibility(shown, sliderOpening);
		}
	}

	private onSliderOpen = (): void => {
		if (this.#visit)
		{
			this.#visit.suspended = true;
		}
		this.setHint(false, true);
	};

	close(): void
	{
		this.#loader?.pause();
		EventEmitter.unsubscribe('SidePanel.Slider:onOpenStart', this.onSliderOpen);
		this.#visit = null;
		this.setHint(false);
	}

	dispose(): void
	{
		this.#disposed = true;
		this.close();
		this.#loader?.dispose();
		this.#loader = null;
		this.#app?.unmount();
		this.#app = null;
		this.#store = null;
		Dom.clean(this.container);
	}
}
