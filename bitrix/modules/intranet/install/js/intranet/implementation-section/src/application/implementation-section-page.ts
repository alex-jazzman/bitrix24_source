import { Loc } from 'main.core';
import { Popup } from 'main.popup';
import { h, render, type PropType } from 'ui.vue3';
import { AirButtonStyle, Button, ButtonSize } from 'ui.vue3.components.button';

import { Hero } from '../component/hero/hero';
import { SectionCard } from '../component/section-card/section-card';
import { ChoosePathDialog } from '../component/choose-path-dialog/choose-path-dialog';
import { LoadingSkeleton } from '../component/loading-skeleton/loading-skeleton';
import { OnboardingTour } from '../component/onboarding-tour/onboarding-tour';
import { TextSm } from '../component/typography';
import { type useImplementationSectionStore } from '../model/implementation-section/implementation-section-store';
import { type PageModel, type ResponsibleModel, type SetupPath } from '../model/implementation-section/types';

const responsiblePopups = new WeakMap<object, Popup>();

export type PageActions = {
	removeResponsible: (moduleId: string, sectionCode: string) => Promise<void>,
	load: () => Promise<void>,
	savePath: (path: SetupPath) => Promise<void>,
	joinChat: () => Promise<number | null>,
	assignResponsible: (
		moduleId: string, sectionCode: string, responsibleId: number,
		responsible?: ResponsibleModel | null,
	) => Promise<void>,
};

export const ImplementationSectionPage = {
	name: 'IntranetImplementationSectionPage',
	components: { Hero, SectionCard, ChoosePathDialog, LoadingSkeleton, OnboardingTour, TextSm, UiButton: Button },
	props: {
		store: { type: Object as PropType<ReturnType<typeof useImplementationSectionStore>>, required: true },
		actions: { type: Object as PropType<PageActions>, required: true },
		isReadOnly: { type: Boolean, default: false },
	},
	setup(): Object
	{
		return { AirButtonStyle, ButtonSize };
	},
	data(): { isPathDialogShown: boolean }
	{
		return { isPathDialogShown: false };
	},
	computed: {
		page(): PageModel | null
		{
			return this.store.page;
		},
		hero(): object | null
		{
			if (!this.page)
			{
				return null;
			}

			return {
				progress: { ...this.page.overallProgress, percent: this.page.header.progress },
				selectedPath: this.page.header.setupPath,
				integrator: this.page.header.integrator,
				responsibles: this.page.sections.flatMap((section: PageModel['sections'][number]) => (
					section.responsible ? [section.responsible] : []
				)),
			};
		},
	} as Record<string, (this: any, ...args: Array<any>) => unknown>,
	beforeUnmount(): void
	{
		responsiblePopups.get(this)?.destroy();
	},
	methods: {
		openPathDialog(): void
		{
			if (!this.isReadOnly && this.store.canManage)
			{
				this.isPathDialogShown = true;
			}
		},
		openResponsibleSelection(target: HTMLElement): void
		{
			if (this.isReadOnly || !this.store.canManage || !(target instanceof HTMLElement))
			{
				return;
			}

			responsiblePopups.get(this)?.destroy();
			const content = document.createElement('div');
			const popup = new Popup({
				bindElement: target,
				targetContainer: target.closest<HTMLElement>('.side-panel-content-container') ?? undefined,
				titleBar: this.getMessage('INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_SUBSECTION_TITLE'),
				ariaLabel: this.getMessage('INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_SUBSECTION_TITLE'),
				role: 'dialog',
				content,
				className: 'intranet-implementation-section-responsible-popup-window',
				padding: 0,
				contentColor: 'var(--ui-color-bg-content-primary)',
				borderRadius: 'var(--ui-border-radius-2xl)',
				contentBorderRadius: 'var(--ui-border-radius-2xl)',
				width: 360,
				angle: true,
				closeIcon: true,
				autoHide: true,
				closeByEsc: true,
				events: {
					onClose: () => popup.destroy(),
					onDestroy: () => {
						render(null, content);
						responsiblePopups.delete(this);
					},
				},
			});
			render(h('div', {
				class: 'intranet-implementation-section-responsible-popup',
				'data-testid': 'razdel-vnedreniya-responsible-popup',
			}, this.page.sections.map((section: PageModel['sections'][number]) => h(Button, {
				text: `${section.title} · ${section.progress.completed} / ${section.progress.total}`,
				style: AirButtonStyle.OUTLINE,
				size: ButtonSize.MEDIUM,
				class: 'intranet-implementation-section-responsible-popup__item',
				dataset: { testid: `razdel-vnedreniya-responsible-popup-section-${section.moduleId}-${section.code}` },
				onClick: () => {
					popup.close();
					const card = this.$refs.sectionCards?.find((item: { section: PageModel['sections'][number] }) => (
						item.section.moduleId === section.moduleId && item.section.code === section.code
					));
					card?.$refs.responsibleCard.openSelector(target);
				},
			}))), content);
			responsiblePopups.set(this, popup);
			popup.show();
		},
		openPartnerOrderForm(): void
		{
			if (this.isReadOnly)
			{
				return;
			}
			const bitrix = globalThis as unknown as {
				BX?: { Intranet?: { Bitrix24?: { PartnerForm?: {
					showIntegrationOrderForm?: (params: { title: string, source: string }) => void,
				} } }, message?: (code: string) => string },
			};
			bitrix.BX?.Intranet?.Bitrix24?.PartnerForm?.showIntegrationOrderForm?.({
				title: bitrix.BX?.message?.('BITRIX24_AIR_PARTNER_POPUP_TITLE')
					?? this.getMessage('INTRANET_IMPLEMENTATION_SECTION_PARTNER_ORDER_TITLE'),
				source: 'intranet.bitrix24.partner-order-form',
			});
		},
		getMessage(code: string): string
		{
			return Loc.getMessage(code) ?? '';
		},
	} as Record<string, (this: any, ...args: Array<any>) => unknown>,
	template: `
		<div class="intranet-implementation-section-drawer">
			<div class="intranet-implementation-section" data-testid="razdel-vnedreniya-page">
				<LoadingSkeleton v-if="store.isLoading && !page" variant="list" />
				<div v-if="store.errorCode" class="intranet-implementation-section__message --error">
					<TextSm role="alert" aria-live="assertive" tag="div">
						{{ getMessage(store.errorCode === 'LOAD_ERROR'
							? 'INTRANET_IMPLEMENTATION_SECTION_LOAD_ERROR' : 'INTRANET_IMPLEMENTATION_SECTION_ACTION_ERROR') }}
					</TextSm>
					<UiButton
						v-if="!isReadOnly && store.errorCode === 'LOAD_ERROR'"
						:text="getMessage('JS_CORE_WINDOW_CONTINUE')"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.FILLED"
						:dataset="{ testid: 'razdel-vnedreniya-retry' }"
						:disabled="store.isLoading"
						@click="actions.load"
					/>
				</div>
				<template v-if="page">
					<Hero
						:hero="hero"
						:is-loading="store.isLoading"
						:can-manage="!isReadOnly && page.permissions.canManage"
						:can-choose-path="!isReadOnly && page.permissions.canManage"
						@choose-path="openPathDialog"
						@choose-responsible="openResponsibleSelection"
						@open-partner-order-form="openPartnerOrderForm"
					/>
					<SectionCard
						v-for="section in page.sections"
						:key="section.moduleId + ':' + section.code"
						ref="sectionCards"
						:section="section"
						:chat-id="page.header.chatId"
						:current-user-id="page.currentUser.id"
						:can-manage="page.permissions.canManage"
						:is-read-only="isReadOnly"
						:assign-responsible="actions.assignResponsible"
						:remove-responsible="actions.removeResponsible"
						:join-chat="actions.joinChat"
					/>
					<TextSm v-if="page.sections.length === 0" tag="div">
						{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_EMPTY') }}
					</TextSm>
					<ChoosePathDialog
						v-if="isPathDialogShown"
						:save-path="actions.savePath"
						@close="isPathDialogShown = false"
						@open-partner-order-form="openPartnerOrderForm"
					/>
					<OnboardingTour
						v-if="page.header.onboarding"
						:current-user-name="page.currentUser.name"
						:is-read-only="isReadOnly"
						@completed="page.header.onboarding = false"
					/>
				</template>
			</div>
		</div>
	`,
};
