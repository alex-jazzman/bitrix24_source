import { Tag, Type } from 'main.core';
import { BitrixVue } from 'ui.vue3';

import { BlocksAppComponent, generateConstantId } from 'bizproc.setup-template-activity';

const CUSTOM_TYPE = 'setupTemplateActivity';

const normalizeBlocks = (value): string => {
	const blocks = Type.isString(value) ? JSON.parse(value) : (value ?? []);

	blocks.forEach((block) => {
		block.id ??= generateConstantId();
		(block.items ?? []).forEach((item) => {
			item.id ??= generateConstantId();
		});
	});

	return JSON.stringify(blocks);
};

export class SetupTemplateActivityRenderer
{
	#apps: Array<Object> = [];

	getControlRenderers(): Object
	{
		return {
			[CUSTOM_TYPE]: (field) => this.#renderBlocks(field),
		};
	}

	#renderBlocks(field): HTMLElement
	{
		const wrapper = Tag.render`<div class="bizproc-setuptemplateactivity-renderer"></div>`;
		const serializedBlocks = normalizeBlocks(field.value);
		const options = field.property.Options ?? {};
		const app = BitrixVue.createApp(BlocksAppComponent, {
			serializedBlocks,
			constantConfigurationList: options.constantConfigurationList ?? [],
			globalConstants: options.globalConstants ?? {},
		});

		app.mount(wrapper);
		this.#apps.push(app);

		return wrapper;
	}

	destroy(): void
	{
		this.#apps.forEach((app) => app.unmount());
		this.#apps = [];
	}
}
