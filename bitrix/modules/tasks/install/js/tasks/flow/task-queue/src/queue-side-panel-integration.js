import { type Popup } from 'main.popup';
import { SidePanelIntegration } from 'tasks.side-panel-integration';

export class QueueSidePanelIntegration extends SidePanelIntegration
{
	#popup: Popup;
	#previousLooped: ?boolean = null;

	constructor(popup: Popup)
	{
		super(popup);
		this.#popup = popup;
	}

	freeze(): void
	{
		super.freeze();
		const focusTrap = this.#popup.getFocusTrap();
		if (focusTrap && this.#previousLooped === null)
		{
			this.#previousLooped = focusTrap.isLooped();
			focusTrap.setLooped(false);
		}
	}

	unfreeze(): void
	{
		super.unfreeze();
		if (this.#previousLooped !== null)
		{
			this.#popup.getFocusTrap()?.setLooped(this.#previousLooped);
			this.#previousLooped = null;
		}
	}
}
