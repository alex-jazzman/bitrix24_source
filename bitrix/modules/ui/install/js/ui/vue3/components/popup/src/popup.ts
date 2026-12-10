import { Text } from 'main.core';
import { Popup as MainPopup, PopupManager, type PopupOptions } from 'main.popup';
import { defineComponent, type PropType } from 'ui.vue3';
import { SidePanelIntegration } from './side-panel-integration';

type PopupSetup = {
	instance: MainPopup | null;
	popupHTML: string | null;
	freezeOwners: Set<string>;
};

// The owner of the freeze the consumer asks for through the slot or the ref.
const CONSUMER_FREEZE = 'consumer';

// @vue/component
export const Popup = defineComponent({
	name: 'UiPopup',
	props: {
		id: {
			type: String,
			default: (): string => `ui-vue3-popup-${Text.getRandom()}`,
		},
		options: {
			type: Object as PropType<PopupOptions | null>,
			default: null,
		},
	},
	emits: ['close'],
	setup(): PopupSetup
	{
		// The popup lives outside the reactive data: a reactive proxy would hide the private fields of main.popup.
		return { instance: null, popupHTML: null, freezeOwners: new Set() };
	},
	computed: {
		popupContainer(): string
		{
			return `#${this.popupOptions.id}`;
		},
		container(): HTMLElement
		{
			return this.getPopupInstance().getPopupContainer();
		},
		popupOptions(): PopupOptions & { id: string }
		{
			// An id the options leave unset, even explicitly, falls back to the prop: the slot is teleported by it.
			return { ...this.defaultOptions, ...this.options, id: this.options?.id ?? this.id };
		},
		defaultOptions(): PopupOptions
		{
			return {
				id: this.id,
				cacheable: false,
				autoHide: true,
				autoHideHandler: this.autoHideHandler,
				closeByEsc: true,
				animation: 'fading',
				bindOptions: {
					forceBindPosition: true,
				},
				events: {
					onPopupClose: this.closePopup,
					onPopupDestroy: this.closePopup,
				},
			};
		},
	},
	created(): void
	{
		new SidePanelIntegration(this);
	},
	beforeMount(): void
	{
		this.getPopupInstance().show();
	},
	mounted(): void
	{
		this.adjustPosition();
		this.getPopupInstance().getContentContainer().remove();
	},
	beforeUnmount(): void
	{
		this.popupHTML = this.instance?.getPopupContainer()?.innerHTML ?? null;
	},
	unmounted(): void
	{
		if (this.popupHTML && this.instance)
		{
			this.instance.getPopupContainer().innerHTML = this.popupHTML;
		}

		this.instance?.close();
	},
	methods: {
		contains(element: HTMLElement): boolean
		{
			return this.container.contains(element) ?? false;
		},
		adjustPosition(): void
		{
			this.getPopupInstance().adjustPosition(this.popupOptions.bindOptions);
		},
		freeze(): void
		{
			this.freezeBy(CONSUMER_FREEZE);
		},
		unfreeze(): void
		{
			this.unfreezeBy(CONSUMER_FREEZE);
		},
		// The consumer and the slider integration freeze the popup each for its own reason: the popup stays frozen
		// until every owner lets it go, so one of them never hands the auto hide back while the other still holds it.
		freezeBy(owner: string): void
		{
			this.freezeOwners.add(owner);
			this.getPopupInstance().setAutoHide(false);
			this.getPopupInstance().setClosingByEsc(false);
		},
		unfreezeBy(owner: string): void
		{
			this.freezeOwners.delete(owner);
			if (this.freezeOwners.size > 0)
			{
				return;
			}

			// main.popup opens with these on for true only, while its setters turn them on for any non-boolean.
			this.getPopupInstance().setAutoHide(this.popupOptions.autoHide === true);
			this.getPopupInstance().setClosingByEsc(this.popupOptions.closeByEsc === true);
		},
		getPopupInstance(): MainPopup
		{
			if (!this.instance)
			{
				PopupManager.getPopupById(this.popupOptions.id)?.destroy();

				this.instance = new MainPopup(this.popupOptions);
			}

			return this.instance;
		},
		autoHideHandler({ target }: MouseEvent): boolean
		{
			const element = target as HTMLElement;
			const parentAutoHide = element !== this.container && !this.container.contains(element);
			const isAhaMoment = element.closest('.popup-window-ui-tour');

			return parentAutoHide && !isAhaMoment;
		},
		closePopup(): void
		{
			this.$emit('close');
		},
	},
	template: `
		<Teleport :to="popupContainer">
			<slot :adjustPosition="adjustPosition" :freeze="freeze" :unfreeze="unfreeze"></slot>
		</Teleport>
	`,
});
