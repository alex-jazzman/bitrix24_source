/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
this.BX.Tasks.V2.Component = this.BX.Tasks.V2.Component || {};
(function (exports, main_core, ui_vue3, ui_vue3_mixins_locMixin, ui_system_typography_vue, tasks_v2_component_elements_hint) {
	'use strict';

	// @vue/component
	const NewFiltersHintPopup = {
		name: 'TasksOnboardingNewFiltersHint',
		components: {
			Hint: tasks_v2_component_elements_hint.Hint,
			HeadlineSm: ui_system_typography_vue.HeadlineSm,
			TextMd: ui_system_typography_vue.TextMd
		},
		props: {
			bindElement: {
				type: HTMLElement,
				required: true
			},
			close: {
				type: Function,
				required: true
			}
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
	`
	};

	const PROMOTION_ID = 'tasks_new_filters';
	class NewFiltersHint {
		#application = null;
		static show(bindElement, onDone) {
			new this().showHint(bindElement, onDone);
		}

		// the banner queue slot is granted by the caller: this method only renders inside it
		showHint(bindElement, onDone) {
			// the slot may be granted long after the toolbar has been redrawn
			if (!bindElement || !bindElement.isConnected || bindElement.offsetParent === null || bindElement.offsetWidth <= 0) {
				onDone();
				return;
			}
			const container = document.createElement('div');
			this.#application = ui_vue3.BitrixVue.createApp(NewFiltersHintPopup, {
				bindElement,
				close: () => this.#destroy(onDone)
			});
			this.#application.mixin(ui_vue3_mixins_locMixin.locMixin);
			this.#application.mount(container);
			this.setViewed();
		}
		#destroy(onDone) {
			if (this.#application) {
				this.#application.unmount();
				this.#application = null;
				onDone();
			}
		}
		setViewed() {
			void main_core.ajax.runAction('tasks.promotion.setViewed', {
				data: {
					promotion: PROMOTION_ID
				}
			});
		}
	}

	exports.NewFiltersHint = NewFiltersHint;

})(this.BX.Tasks.V2.Component.Onboarding = this.BX.Tasks.V2.Component.Onboarding || {}, BX, BX.Vue3, BX.Vue3.Mixins, BX.UI.System.Typography.Vue, BX.Tasks.V2.Component.Elements);
//# sourceMappingURL=new-filters-hint.bundle.js.map
