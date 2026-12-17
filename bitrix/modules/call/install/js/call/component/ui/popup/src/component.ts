import { Event } from 'main.core';
import { type PopupOptions, type PopupTargetOptions } from 'main.popup';
import { defineComponent, type PropType } from 'ui.vue3';
import { Popup as UiPopup } from 'ui.vue3.components.popup';

export type CallPopupBindOptions = PopupTargetOptions;
export type CallPopupAngle = PopupOptions['angle'];
type CallPopupFocusTrap = PopupOptions['focusTrap'];

type UiPopupInstance = {
	// null once main.popup has destroyed the frame
	container: HTMLElement | null;
	adjustPosition: () => void;
};

type CallPopupState = {
	isDismissed: boolean;
	frameKey: number;
};

type CallPopupFrameListeners = {
	close: () => void;
};

// The guided tour of the portal draws its hints over the page, and a press on a hint is no press outside the popup
const TOUR_SELECTOR = '.popup-window-ui-tour';

export const CallPopup = defineComponent({
	name: 'CallPopup',
	components: { UiPopup },
	props: {
		open: {
			type: Boolean,
			default: false,
		},
		bindElement: {
			type: HTMLElement,
			default: null,
		},
		bindOptions: {
			type: Object as PropType<CallPopupBindOptions>,
			default: (): CallPopupBindOptions => ({}),
		},
		offsetLeft: {
			type: Number,
			default: 0,
		},
		angle: {
			type: [Boolean, Object] as PropType<CallPopupAngle>,
			default: false,
		},
		// The height in pixels past which the content scrolls
		maxHeight: {
			type: Number,
			default: null,
		},
		// main.popup settles the trap in its constructor, so a new trap of a shown popup takes a new frame
		focusTrap: {
			type: [Boolean, Object] as PropType<CallPopupFocusTrap>,
			default: false,
		},
		closeByEsc: {
			type: Boolean,
			default: true,
		},
		ariaLabel: {
			type: String,
			default: null,
		},
		className: {
			type: String,
			default: null,
		},
	},
	emits: ['hidden', 'pointer-enter', 'pointer-leave'],
	data(): CallPopupState
	{
		return {
			// main.popup closes itself by Escape and by a click outside while open stays true
			isDismissed: false,
			frameKey: 0,
		};
	},
	computed: {
		isShown(): boolean
		{
			return this.open && this.bindElement !== null && !this.isDismissed;
		},
		popupOptions(): PopupOptions
		{
			return {
				bindElement: this.bindElement,
				// adjustPosition() counts the position anew only when it is forced to
				bindOptions: { forceBindPosition: true, ...this.bindOptions },
				offsetLeft: this.offsetLeft,
				angle: this.angle,
				maxHeight: this.maxHeight,
				focusTrap: this.focusTrap,
				closeByEsc: this.closeByEsc,
				autoHideHandler: this.isPressOutside,
				ariaLabel: this.ariaLabel,
				className: this.className,
			};
		},
		// A replaced frame closes as it goes, and that closing is no dismissal: each frame tells its own key.
		frameListeners(): CallPopupFrameListeners
		{
			const frameKey = this.frameKey;

			return {
				close: (): void => this.handleFrameClose(frameKey),
			};
		},
	},
	watch: {
		open(): void
		{
			this.isDismissed = false;
		},
		bindElement(): void
		{
			this.isDismissed = false;
		},
		focusTrap(): void
		{
			if (this.isShown)
			{
				this.frameKey += 1;
			}
		},
		frameKey: {
			handler(): void
			{
				this.listenToFrame();
			},
			flush: 'post',
		},
		isShown: {
			handler(isShown: boolean): void
			{
				if (isShown)
				{
					this.listenToFrame();

					return;
				}

				this.$emit('hidden');
			},
			flush: 'post',
		},
	},
	mounted(): void
	{
		if (this.isShown)
		{
			this.listenToFrame();
		}
	},
	methods: {
		// main.popup does not watch its content, so a host whose content arrives after the opening asks for it
		adjustPosition(): void
		{
			this.getUiPopup()?.adjustPosition();
		},
		getUiPopup(): UiPopupInstance | null
		{
			return (this.$refs.popup as UiPopupInstance | undefined) ?? null;
		},
		contains(node: Node): boolean
		{
			return this.getUiPopup()?.container?.contains(node) ?? false;
		},
		// The bound element toggles the popup by itself: closed by its press first, the popup would open again.
		isPressOutside(event: MouseEvent): boolean
		{
			const target = event.target;

			if (!(target instanceof Element))
			{
				return true;
			}

			const isOnBoundElement = this.bindElement?.contains(target) ?? false;
			const isOnTour = target.closest(TOUR_SELECTOR) !== null;

			return !this.contains(target) && !isOnBoundElement && !isOnTour;
		},
		// The frame and not the content: the frame keeps an inset of its own around the content.
		// The listeners go with the frame when the popup is destroyed; a closing or a replaced frame stays silent
		// until then.
		listenToFrame(): void
		{
			const frame = this.getUiPopup()?.container ?? null;
			if (frame === null)
			{
				return;
			}

			Event.bind(frame, 'mouseenter', this.handleFramePointerEnter);
			Event.bind(frame, 'mouseleave', this.handleFramePointerLeave);
		},
		isCurrentFrame(frame: EventTarget | null): boolean
		{
			return this.isShown && frame !== null && frame === this.getUiPopup()?.container;
		},
		handleFramePointerEnter(event: MouseEvent): void
		{
			if (this.isCurrentFrame(event.currentTarget))
			{
				this.$emit('pointer-enter');
			}
		},
		handleFramePointerLeave(event: MouseEvent): void
		{
			if (this.isCurrentFrame(event.currentTarget))
			{
				this.$emit('pointer-leave');
			}
		},
		handleFrameClose(frameKey: number): void
		{
			if (frameKey === this.frameKey)
			{
				this.isDismissed = true;
			}
		},
	},
	template: /* HTML */ `
		<UiPopup v-if="isShown" :key="frameKey" ref="popup" :options="popupOptions" v-on="frameListeners">
			<slot/>
		</UiPopup>
	`,
});
