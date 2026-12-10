import { Tag, Type } from 'main.core';
import { BitrixVue } from 'ui.vue3';

import { BlocksAppComponent } from '../component/app/app';
import { generateConstantId } from '../utils';

const CUSTOM_TYPE = 'setupTemplateActivity';

const normalizeBlocks = (value): string => {
	const blocks = Type.isString(value) ? JSON.parse(value) : (value ?? []);
	const normalized = blocks.map((block) => ({
		...block,
		id: block.id ?? generateConstantId(),
		items: (block.items ?? []).map((item) => ({ ...item, id: item.id ?? generateConstantId() })),
	}));

	return JSON.stringify(normalized);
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
		const valueInput = Tag.render`<input type="hidden">`;
		valueInput.name = field.fieldName;
		wrapper.append(valueInput);
		const serializedBlocks = normalizeBlocks(field.value);
		const options = field.property.Options ?? {};
		const app = BitrixVue.createApp(BlocksAppComponent, {
			serializedBlocks,
			constantConfigurationList: options.constantConfigurationList ?? [],
			globalConstants: window.arWorkflowConstants ?? {},
			onValueChange: (value) => {
				valueInput.value = value;
			},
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
