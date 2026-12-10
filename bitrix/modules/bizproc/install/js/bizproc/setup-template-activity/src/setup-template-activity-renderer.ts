import { Tag, Type } from 'main.core';
import { BitrixVue } from 'ui.vue3';
import { BlocksAppComponent } from './component/app/app';
import { generateConstantId } from './utils';

/**
 * @typedef {Object} RendererField
 * @property {string} fieldName
 * @property {string | Array<unknown> | null} value
 * @property {{Options?: {constantConfigurationList?: Array<unknown>}}} property
 */
const CUSTOM_TYPE = 'setupTemplateActivity';

/**
 * @param {string | Array<{id?: string | number, items?: Array<{id?: string | number}>}> | null} value
 * @returns {string}
 */
const normalizeBlocks = (value) => {
	const blocks = Type.isString(value) ? JSON.parse(value) : (value ?? []);

	const blockCount = blocks.length;
	for (let blockIndex = 0; blockIndex < blockCount; blockIndex++)
	{
		if (!(blockIndex in blocks))
		{
			continue;
		}

		const block = blocks[blockIndex];
		block.id ??= generateConstantId();
		const items = block.items ?? [];
		const itemCount = items.length;
		for (let itemIndex = 0; itemIndex < itemCount; itemIndex++)
		{
			if (itemIndex in items)
			{
				items[itemIndex].id ??= generateConstantId();
			}
		}
	}

	return JSON.stringify(blocks);
};

export class SetupTemplateActivityRenderer
{
	/** @type {Array<ReturnType<typeof BitrixVue.createApp>>} */
	#apps = [];

	/** @returns {Record<string, (field: RendererField) => HTMLElement>} */
	getControlRenderers()
	{
		return {
			[CUSTOM_TYPE]: (field) => this.#renderBlocks(field),
		};
	}

	/** @returns {HTMLElement} */
	#renderBlocks(field)
	{
		const wrapper = Tag.render`<div class="bizproc-setuptemplateactivity-renderer"></div>`;
		/** @type {HTMLInputElement} */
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

	/** @returns {void} */
	destroy()
	{
		this.#apps.forEach((app) => app.unmount());
		this.#apps = [];
	}
}
