import { Event, Page, Type } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { SidePanel, type MessageEvent, type Slider } from 'main.sidepanel';
import { type InjectionKey } from 'ui.vue3';

const SliderMessageEvent = 'SidePanel.Slider:onMessage';
const MailboxConnectedMessage = 'mail-mailbox-config-success';

type SliderMessageListener = (event: BaseEvent<[MessageEvent]>) => void;

type SliderMessageEmitter = {
	subscribe(eventName: string, listener: SliderMessageListener): void,
	unsubscribe(eventName: string, listener: SliderMessageListener): void,
};

type RootWindow = Window & {
	BX?: { Event?: { EventEmitter?: SliderMessageEmitter } },
};

/**
 * The sliders the sender selector of one form has opened itself: its showcase, the settings of a mailbox, the alias
 * editor. A closed slider is gone for good, so they are held weakly.
 */
export class SelectorSliders
{
	#sliders: WeakSet<Slider> = new WeakSet();

	add(slider: Slider): void
	{
		this.#sliders.add(slider);
	}

	has(slider: Slider | null): boolean
	{
		return slider !== null && this.#sliders.has(slider);
	}
}

export const selectorSlidersKey: InjectionKey<SelectorSliders> = Symbol('mail-compose-form-selector-sliders');

/**
 * The relay of the form itself and the repeat of its showcase are sent on behalf of the form slider. Of the rest,
 * the form takes only what a slider of its selector sends or is sent: another slider over the form, such as the
 * editor of templates, may run a showcase of its own and repeat its message on its own behalf. Such a message is
 * addressed to the form or to the slider right over it (the showcase, the alias editor); a form opened as a page
 * has no slider, and a message with no addressee is meant for the page. The form slider is never one of the
 * selector, so a message addressed to it is taken from a slider of the selector alone.
 */
function isAddressedToForm(message: MessageEvent, formWindow: Window, selectorSliders: SelectorSliders): boolean
{
	const formSlider = SidePanel.Instance.getSliderByWindow(formWindow);
	const sender = message.getSender();
	if (sender === formSlider)
	{
		return false;
	}

	const addressee = message.getSlider();
	const isAddresseeOfSelector = addressee !== formSlider && selectorSliders.has(addressee);
	if (!selectorSliders.has(sender) && !isAddresseeOfSelector)
	{
		return false;
	}

	if (addressee === null)
	{
		return formSlider === null;
	}

	return addressee === formSlider || SidePanel.Instance.getPreviousSlider(addressee) === formSlider;
}

/**
 * A mailbox connected from the showcase reports itself to the sliders of the root window only, never to the frame
 * of the form, so the form listens to the bus of the root window, as the showcase and the alias editor do. The
 * handler lives in that window, so it is taken away with the window of the form as well.
 */
export function subscribeConnectedMailbox(
	formWindow: Window,
	selectorSliders: SelectorSliders,
	handler: (mailboxId: number) => void,
): () => void
{
	const emitter = (Page.getRootWindow() as RootWindow).BX?.Event?.EventEmitter;
	if (!emitter)
	{
		return (): void => {};
	}

	const listener: SliderMessageListener = (event: BaseEvent<[MessageEvent]>): void => {
		const message = event.getData()?.[0];
		const mailboxId = Number(message?.getData()?.id ?? 0);
		if (
			message?.getEventId() === MailboxConnectedMessage
			&& Type.isInteger(mailboxId)
			&& mailboxId > 0
			&& isAddressedToForm(message, formWindow, selectorSliders)
		)
		{
			handler(mailboxId);
		}
	};

	let isSubscribed = true;
	const unsubscribe = (): void => {
		if (!isSubscribed)
		{
			return;
		}

		isSubscribed = false;
		emitter.unsubscribe(SliderMessageEvent, listener);
		Event.unbind(formWindow, 'pagehide', unsubscribe);
	};

	emitter.subscribe(SliderMessageEvent, listener);
	Event.bind(formWindow, 'pagehide', unsubscribe);

	return unsubscribe;
}
