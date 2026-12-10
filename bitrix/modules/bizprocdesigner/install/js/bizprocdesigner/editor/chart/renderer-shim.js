(function ()
{
	const generateBlockId = () => `setup-template-${BX.util?.getRandomString?.(12) ?? Math.random().toString(36).slice(2)}`;
	const normalizeBlocks = (value) => {
		const blocks = typeof value === 'string' ? JSON.parse(value) : (value ?? []);
		blocks.forEach((block) => {
			block.id ??= generateBlockId();
			(block.items ?? []).forEach((item) => {
				item.id ??= generateBlockId();
			});
		});

		return JSON.stringify(blocks);
	};
	const publishRenderer = () => {
		const renderer = window.BX?.Bizproc?.SetupTemplateActivityRenderer
			?? window.SetupTemplateActivityRenderer
			?? (window.BX?.Bizproc?.BlocksAppComponent
				? class
				{
					#apps = [];

					getControlRenderers()
					{
						return {
							setupTemplateActivity: (field) => {
								const wrapper = BX.Tag.render`<div class="bizproc-setuptemplateactivity-renderer"></div>`;
								const valueInput = BX.Tag.render`<input type="hidden">`;
								valueInput.name = field.fieldName;
								wrapper.append(valueInput);
								const options = field.property.Options ?? {};
								const app = BX.Vue3.BitrixVue.createApp(BX.Bizproc.BlocksAppComponent, {
									serializedBlocks: normalizeBlocks(field.value),
									constantConfigurationList: options.constantConfigurationList ?? [],
									globalConstants: options.globalConstants ?? {},
									onValueChange: (value) => {
										valueInput.value = value;
									},
								});
								app.mount(wrapper);
								this.#apps.push(app);

								return wrapper;
							},
						};
					}

					destroy()
					{
						this.#apps.forEach((app) => app.unmount());
						this.#apps = [];
					}
				}
				: null);
		if (typeof renderer !== 'function')
		{
			return;
		}

		[
			'SetupTemplateActivity',
			'setupTemplateActivity',
			'setuptemplateactivity',
			'bitrix:SetupTemplateActivity',
			'bitrix:setuptemplateactivity',
			'CBPSetupTemplateActivity',
		].forEach((type) => {
			window[`${type}Renderer`] ??= renderer;
		});
	};
	let setupTemplateActivityExtensionPromise = null;
	const ensureSetupTemplateActivityExtension = () => {
		if (window.BX?.Bizproc?.BlocksAppComponent)
		{
			publishRenderer();

			return Promise.resolve();
		}

		if (!setupTemplateActivityExtensionPromise && window.BX?.Runtime?.loadExtension)
		{
			setupTemplateActivityExtensionPromise = window.BX.Runtime.loadExtension('bizproc.setup-template-activity')
				.then(() => publishRenderer())
				.catch((error) => {
					setupTemplateActivityExtensionPromise = null;
					console.error('Failed to load bizproc.setup-template-activity', error);

					throw error;
				});
		}

		return setupTemplateActivityExtensionPromise ?? Promise.resolve();
	};
	window.BizprocDesignerEnsureSetupTemplateActivity = ensureSetupTemplateActivityExtension;
	publishRenderer();
})();
