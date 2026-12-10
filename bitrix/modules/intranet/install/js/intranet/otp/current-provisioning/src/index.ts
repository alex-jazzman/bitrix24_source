import { BaseEvent, EventEmitter } from 'main.core.events';
import { type SliderEvent } from 'main.sidepanel';

import { CurrentProvisioning as Application } from './application/current-provisioning';
import { ProvisioningService } from './infrastructure/service/provisioning-service';

import './application/current-provisioning.css';

export class CurrentProvisioning
{
	static #instances: WeakMap<HTMLElement, CurrentProvisioning> = new WeakMap();

	#container: HTMLElement;
	#application: Application | null = null;
	#observer: MutationObserver;
	#destroyed: boolean = false;

	constructor({ container }: { container: HTMLElement })
	{
		CurrentProvisioning.#instances.get(container)?.destroy();
		this.#container = container;
		this.#mount();
		CurrentProvisioning.#instances.set(container, this);
		this.#observer = new MutationObserver(() => {
			if (!container.isConnected)
			{
				this.destroy();
			}
		});
		this.#observer.observe(container.ownerDocument.documentElement, { childList: true, subtree: true });
		EventEmitter.subscribe('SidePanel.Slider:onCloseStart', this.#handleSliderClose);
		EventEmitter.subscribe('SidePanel.Slider:onOpenComplete', this.#handleSliderOpen);
	}

	#mount(): void
	{
		const service = new ProvisioningService();
		this.#application = new Application({ container: this.#container, load: () => service.load() });
	}

	#ownsSlider(event: BaseEvent): boolean
	{
		const [sliderEvent]: [SliderEvent] = event.getData();
		const slider = sliderEvent.getSlider();

		return slider?.getFrameWindow() === this.#container.ownerDocument.defaultView
			|| slider?.getContainer().contains(this.#container) === true;
	}

	#handleSliderClose = (event: BaseEvent): void => {
		if (this.#ownsSlider(event))
		{
			this.#application?.destroy();
			this.#application = null;
		}
	};

	#handleSliderOpen = (event: BaseEvent): void => {
		if (!this.#destroyed && this.#container.isConnected && this.#application === null && this.#ownsSlider(event))
		{
			this.#mount();
		}
	};

	destroy(): void
	{
		if (this.#destroyed)
		{
			return;
		}

		this.#destroyed = true;
		this.#observer.disconnect();
		EventEmitter.unsubscribe('SidePanel.Slider:onCloseStart', this.#handleSliderClose);
		EventEmitter.unsubscribe('SidePanel.Slider:onOpenComplete', this.#handleSliderOpen);
		CurrentProvisioning.#instances.delete(this.#container);
		this.#application?.destroy();
		this.#application = null;
	}
}
