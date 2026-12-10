/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
(function (exports, main_core) {
	'use strict';

	class Component {
		constructor(options) {
			this.options = options;
			this.bindEvents();
		}
		bindEvents() {
			const buttonClass = this.options.buttonClass;
			document.querySelectorAll(`.${buttonClass}`).forEach(button => {
				main_core.Event.bind(button, 'click', this.handleClickOnTemplate.bind(this));
			});
		}
		handleClickOnTemplate(event) {
			const templateId = event.currentTarget.dataset.templateId;
			main_core.Dom.clean(this.options.container);
			main_core.Dom.attr(this.options.container, {
				'aria-busy': 'true',
				tabindex: '-1'
			});
			this.options.container.focus();
			top.window.postMessage({
				type: 'selectedTemplate'
			}, '*');
			const loader = new BX.Loader({
				target: this.options.container
			});
			loader.show();
			main_core.ajax.runAction('disk.api.integration.messengerCall.createResumeByTemplate', {
				data: {
					callId: this.options.call.id,
					templateId: templateId
				}
			}).then(response => {
				if (response.data.document.urlToEdit) {
					document.location = response.data.document.urlToEdit;
				}
			});
		}
	}

	exports.Component = Component;

})(this.BX.Disk.EditorTemplates = this.BX.Disk.EditorTemplates || {}, BX);
//# sourceMappingURL=script.js.map
