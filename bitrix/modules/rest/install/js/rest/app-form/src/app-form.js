import { ConfigProvider } from './providers/config-provider';
import { EventType } from './providers/event-type';

const LOADER_SLIDER_URL = 'rest:app-form.loader';

export type FormConfig = {
	config: string
}

export class AppForm
{
	#url = '/marketplace/app/settings/';
	#width = 575;
	#options: FormConfig;

	constructor(options: FormConfig)
	{
		this.#options = options;
	}

	show(): void
	{
		top.BX.SidePanel.Instance.open(this.#url, {
			width: this.#width,
			requestMethod: 'post',
			requestParams: this.#options,
			allowChangeHistory: false,
		});
	}

	static sliderLoader()
	{
		top.BX.SidePanel.Instance.open(LOADER_SLIDER_URL, {
			width: 575,
			// The slider shows its own loader until the content promise settles; buildByAppWithLoader closes the
			// slider once the config request is over, so the promise never settles
			contentCallback: () => new Promise(() => {}),
			requestMethod: 'post',
			allowChangeHistory: false,
		});
	}

	static buildByApp(clientId: string, eventType: EventType): Promise
	{
		const provider = new ConfigProvider(clientId, eventType);

		return provider.fetch().then((response) => {
			return (new AppForm(response.data));
		});
	}

	static buildByAppWithLoader(clientId: string, eventType: EventType): Promise
	{
		const provider = new ConfigProvider(clientId, eventType);
		AppForm.sliderLoader();

		const closeLoader = () => {
			const slider = top.BX.SidePanel.Instance.getSlider(LOADER_SLIDER_URL);
			slider?.close(true, () => slider.destroy());
		};

		// ajax.runAction answers with the legacy BX.Promise, which has no finally
		return Promise.resolve(provider.fetch()).finally(closeLoader).then((response) => {
			return (new AppForm(response.data));
		});
	}
}

export {
	EventType,
};
