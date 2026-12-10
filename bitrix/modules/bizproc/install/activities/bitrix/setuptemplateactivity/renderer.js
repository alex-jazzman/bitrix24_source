/* eslint-disable */
(function (exports, main_core, ui_vue3, bizproc_setupTemplateActivity) {
	'use strict';

	const CUSTOM_TYPE = 'setupTemplateActivity';
	const normalizeBlocks = value => {
		const blocks = main_core.Type.isString(value) ? JSON.parse(value) : value ?? [];
		blocks.forEach(block => {
			block.id ??= bizproc_setupTemplateActivity.generateConstantId();
			(block.items ?? []).forEach(item => {
				item.id ??= bizproc_setupTemplateActivity.generateConstantId();
			});
		});
		return JSON.stringify(blocks);
	};
	class SetupTemplateActivityRenderer {
		#apps = [];
		getControlRenderers() {
			return {
				[CUSTOM_TYPE]: field => this.#renderBlocks(field)
			};
		}
		#renderBlocks(field) {
			const wrapper = main_core.Tag.render`<div class="bizproc-setuptemplateactivity-renderer"></div>`;
			const serializedBlocks = normalizeBlocks(field.value);
			const options = field.property.Options ?? {};
			const app = ui_vue3.BitrixVue.createApp(bizproc_setupTemplateActivity.BlocksAppComponent, {
				serializedBlocks,
				constantConfigurationList: options.constantConfigurationList ?? [],
				globalConstants: options.globalConstants ?? {}
			});
			app.mount(wrapper);
			this.#apps.push(app);
			return wrapper;
		}
		destroy() {
			this.#apps.forEach(app => app.unmount());
			this.#apps = [];
		}
	}

	exports.SetupTemplateActivityRenderer = SetupTemplateActivityRenderer;

})(this.window = this.window || {}, BX, BX.Vue3, BX.Bizproc);
//# sourceMappingURL=renderer.js.map
