import { HeadlineSm, TextMd } from 'ui.system.typography.vue';

import { Hint } from 'tasks.v2.component.elements.hint';

import './style.css';

// @vue/component
export const NewFiltersHintPopup = {
	name: 'TasksOnboardingNewFiltersHint',
	components: {
		Hint,
		HeadlineSm,
		TextMd,
	},
	props: {
		bindElement: {
			type: HTMLElement,
			required: true,
		},
		close: {
			type: Function,
			required: true,
		},
	},
	// The hint appears on its own, anchored to the filter search row, so it must never pull focus:
	// a user who is already typing there would lose the input. Esc is handled on the document and
	// works without focus inside the popup, and Tab still reaches the close icon. That is why
	// focusTrap stays at the Hint default (false) and is not passed here - passing any object would
	// force a trap and bypass Popup.shouldUseFocusTrapByDefault().
	template: `
		<Hint
			:bindElement
			:options="{
				closeIcon: true,
				closeByEsc: true,
				autoHide: true,
				maxWidth: 380,
				padding: 0,
				ariaLabel: loc('TASKS_COMPONENT_ONBOARDING_NEW_FILTERS_TITLE'),
			}"
			@close="close"
		>
			<div class="tasks-onboarding-new-filters" data-testid="tasks-onboarding-new-filters-popup">
				<HeadlineSm tag="h2" class="tasks-onboarding-new-filters__text">
					{{ loc('TASKS_COMPONENT_ONBOARDING_NEW_FILTERS_TITLE') }}
				</HeadlineSm>
				<TextMd class="tasks-onboarding-new-filters__text">
					{{ loc('TASKS_COMPONENT_ONBOARDING_NEW_FILTERS_TEXT') }}
				</TextMd>
			</div>
		</Hint>
	`,
};
