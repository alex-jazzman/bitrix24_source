/* eslint-disable */
this.BX = this.BX || {};
this.BX.Sign = this.BX.Sign || {};
this.BX.Sign.V2 = this.BX.Sign.V2 || {};
(function (exports, main_core, ui_system_alert, ui_system_typography) {
	'use strict';

	const PULL_MODULE_ID = 'sign';
	const PULL_COMMAND = 'processingTaskFailed';
	class ProcessingTaskNotice {
		#documentId;
		#container;
		#alert = null;
		#unsubscribe = null;
		constructor(options) {
			this.#documentId = options.documentId;
			this.#container = options.container;
			this.#subscribe();
		}
		destroy() {
			this.#unsubscribe?.();
			this.#unsubscribe = null;
			this.#alert?.destroy();
			this.#alert = null;
		}
		#subscribe() {
			const pullClient = BX.PULL;
			if (!main_core.Type.isFunction(pullClient?.subscribe) || !main_core.Type.isDomNode(this.#container)) {
				return;
			}
			const unsubscribe = pullClient.subscribe({
				moduleId: PULL_MODULE_ID,
				command: PULL_COMMAND,
				callback: this.#handleProcessingTaskFailed
			});
			this.#unsubscribe = main_core.Type.isFunction(unsubscribe) ? unsubscribe : null;
		}
		#handleProcessingTaskFailed = params => {
			if (Number(params?.documentId) !== this.#documentId) {
				return;
			}
			if (!main_core.Type.isStringFilled(params.title) || !main_core.Type.isStringFilled(params.description)) {
				return;
			}
			this.#show(params.title, params.description);
		};
		#show(title, description) {
			this.#alert?.destroy();
			this.#alert = new ui_system_alert.Alert({
				design: ui_system_alert.AlertDesign.tintedWarning,
				content: this.#renderContent(title, description)
			});
			main_core.Dom.append(this.#alert.render(), this.#container);
		}
		#renderContent(title, description) {
			return main_core.Tag.render`
			<div data-testid="sign-b2e-processing-task-notice">
				${ui_system_typography.Text.render(title, {
			size: 'sm',
			accent: true,
			tag: 'div'
		})}
				${ui_system_typography.Text.render(description, {
			size: 'sm',
			tag: 'div'
		})}
			</div>
		`;
		}
	}

	exports.ProcessingTaskNotice = ProcessingTaskNotice;

})(this.BX.Sign.V2.B2e = this.BX.Sign.V2.B2e || {}, BX, BX.UI.System.Alert, BX.UI.System.Typography);
//# sourceMappingURL=processing-task-notice.bundle.js.map
