import { type BaseEvent } from 'main.core.events';
import { ReactionPicker, ReactionPickerEvents } from 'ui.reaction.picker';

type ReactionPanelOptions = {
	onSelect: (reaction: string) => void,
};

export class MessageMenuReactionPanel
{
	#picker: ?ReactionPicker = null;
	#onSelect: (reaction: string) => void;

	constructor(options: ReactionPanelOptions)
	{
		this.#onSelect = options.onSelect;
	}

	show(target: HTMLElement): void
	{
		this.#picker = new ReactionPicker({
			target,
			alignTargetLeft: true,
			accessibilityTarget: null,
		});
		this.#picker.subscribe(ReactionPickerEvents.select, (event: BaseEvent<{ reaction: string }>) => {
			const { reaction } = event.getData();
			this.#onSelect(reaction);
		});

		this.#picker.show();
	}

	adjustPosition(): void
	{
		if (this.#picker?.isShown())
		{
			this.#picker.adjustPosition();
		}
	}

	destroy(): void
	{
		if (!this.#picker)
		{
			return;
		}

		this.#picker.hide();
		this.#picker = null;
	}
}
