import { Dom, Loc, Text } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { Popup, type PopupOptions } from 'main.popup';
import { Hardware } from 'call.core';

import { callCoreEnvironment } from './call-core-environment';
import { DeviceMenu } from './device-menu';
import { type DeviceSelectorEnvironment, type EnvironmentCall } from './device-selector-environment';

import './device-selector.css';

type VideoQualityChange = {
	videoQuality: number;
	isCameraWasEnabledBeforeQualityChanged: boolean;
};

type DeviceSelectorCallbacks = {
	onShow?: () => void;
	onMicrophoneSwitch?: (microphoneEnabled: boolean) => void;
	onMicrophoneSelect?: (deviceId: string) => void;
	onCameraSwitch?: (cameraEnabled: boolean) => void;
	onCameraSelect?: (deviceId: string) => void;
	onChangeVideoQuality?: (change: VideoQualityChange) => void;
	onSpeakerSwitch?: (speakerEnabled: boolean) => void;
	onSpeakerSelect?: (deviceId: string) => void;
	onChangeNoiseSuppression?: (allowNoiseSuppression: boolean) => void;
	onChangeFaceImprove?: (faceImproveEnabled: boolean) => void;
	onAdvancedSettingsClick?: () => void;
	onDestroy?: () => void;
};

type DeviceSelectorConfig = {
	viewElement?: HTMLElement | null;
	parentElement: HTMLElement;
	currentCall?: EnvironmentCall | null;
	zIndex?: number;
	cameraEnabled?: boolean;
	cameraId?: string;
	microphoneEnabled?: boolean;
	microphoneId?: string;
	speakerEnabled?: boolean;
	speakerId?: string;
	allowNoiseSuppression?: boolean;
	faceImproveEnabled?: boolean;
	allowFaceImprove?: boolean;
	allowBackground?: boolean;
	allowMask?: boolean;
	allowAdvancedSettings?: boolean;
	switchCameraBlocked?: boolean;
	switchMicrophoneBlocked?: boolean;
	callbacks?: DeviceSelectorCallbacks;
};

type DeviceSelectorElements = {
	root: HTMLElement | null;
	noiseSuppressionCheckbox: HTMLInputElement | null;
};

// Popup reads no zIndex; the selector passes it all the same
type DeviceSelectorPopupOptions = PopupOptions & { zIndex?: number };

export class DeviceSelector
{
	viewElement: HTMLElement | null;
	parentElement: HTMLElement | null;
	hasCurrentCall: boolean;
	currentCall: EnvironmentCall | null;
	zIndex: number | undefined;

	cameraEnabled!: boolean;
	cameraId!: string;
	microphoneEnabled!: boolean;
	microphoneId!: string;
	speakerEnabled!: boolean;
	speakerId!: string;
	switchCameraBlocked!: boolean;
	switchMicrophoneBlocked!: boolean;

	allowNoiseSuppression!: boolean;
	faceImproveEnabled!: boolean;
	allowFaceImprove!: boolean;
	allowBackground!: boolean;
	allowMask!: boolean;
	allowAdvancedSettings!: boolean;
	callbacks!: DeviceSelectorCallbacks | null;

	isDestroyed: boolean;
	isCameraWasEnabledBeforeQualityChanged: boolean;
	popup: Popup | null;
	noiseSuppressionId: string;
	faceImproveId: string;
	elements: DeviceSelectorElements;

	microphoneContainer?: DeviceMenu | null;
	cameraContainer?: DeviceMenu | null;
	speakerContainer?: DeviceMenu | null;

	#environment: DeviceSelectorEnvironment = callCoreEnvironment;

	constructor(config: DeviceSelectorConfig)
	{
		this.viewElement = config.viewElement || null;
		this.parentElement = config.parentElement;
		// An explicitly passed call wins over the global one, including an explicit null:
		// the lobby and ServerPlainCall have no current Bitrix call to fall back to
		this.hasCurrentCall = Object.prototype.hasOwnProperty.call(config, 'currentCall');
		this.currentCall = config.currentCall ?? null;
		this.zIndex = config.zIndex;

		this.#readDeviceState(config);
		this.#readOptions(config);

		this.isDestroyed = false;
		this.isCameraWasEnabledBeforeQualityChanged = false;

		this.popup = null;

		// Two consumers instantiate the selector, so checkbox ids are per instance:
		// a static id would break the label-to-checkbox link of the second one
		this.noiseSuppressionId = `bx-call-view-device-selector-noise-suppression-${Text.getRandom()}`;
		this.faceImproveId = `bx-call-view-device-selector-face-improve-${Text.getRandom()}`;

		this.elements = {
			root: null,
			noiseSuppressionCheckbox: null,
		};

		this.onNoiseSuppressionSwitched = this.onNoiseSuppressionSwitched.bind(this);
		Hardware.subscribe(Hardware.Events.onNoiseSuppressionSwitched, this.onNoiseSuppressionSwitched);
	}

	#readDeviceState(config: DeviceSelectorConfig): void
	{
		this.cameraEnabled = config.cameraEnabled ?? false;
		this.cameraId = config.cameraId ?? '';
		this.microphoneEnabled = config.microphoneEnabled ?? false;
		this.microphoneId = config.microphoneId ?? '';
		this.speakerEnabled = config.speakerEnabled ?? false;
		this.speakerId = config.speakerId ?? '';
		this.switchCameraBlocked = config.switchCameraBlocked || false;
		this.switchMicrophoneBlocked = config.switchMicrophoneBlocked || false;
	}

	#readOptions(config: DeviceSelectorConfig): void
	{
		this.allowNoiseSuppression = config.allowNoiseSuppression ?? false;
		this.faceImproveEnabled = config.faceImproveEnabled ?? false;
		this.allowFaceImprove = config.allowFaceImprove ?? false;
		this.allowBackground = config.allowBackground ?? true;
		this.allowMask = config.allowMask ?? true;
		this.allowAdvancedSettings = config.allowAdvancedSettings ?? false;

		const callbacks = config.callbacks ?? {};
		this.callbacks = {
			onShow: callbacks.onShow,
			onMicrophoneSwitch: callbacks.onMicrophoneSwitch,
			onMicrophoneSelect: callbacks.onMicrophoneSelect,
			onCameraSwitch: callbacks.onCameraSwitch,
			onCameraSelect: callbacks.onCameraSelect,
			onChangeVideoQuality: callbacks.onChangeVideoQuality,
			onSpeakerSwitch: callbacks.onSpeakerSwitch,
			onSpeakerSelect: callbacks.onSpeakerSelect,
			onChangeNoiseSuppression: callbacks.onChangeNoiseSuppression,
			onChangeFaceImprove: callbacks.onChangeFaceImprove,
			onAdvancedSettingsClick: callbacks.onAdvancedSettingsClick,
			onDestroy: callbacks.onDestroy,
		};
	}

	show(): void
	{
		// Destruction is terminal: the columns are released and never rebuilt,
		// so a second life of the instance would leak everything it creates here
		if (this.isDestroyed)
		{
			return;
		}

		this.isCameraWasEnabledBeforeQualityChanged = Hardware.isCameraOn;

		if (this.popup)
		{
			this.popup.show();

			return;
		}
		const popupOptions: DeviceSelectorPopupOptions = {
			id: 'call-view-device-selector',
			className: 'call-view-device-selector-popup',
			ariaLabel: Loc.getMessage('CALL_DEVICE_SELECTOR_POPUP_ARIA') ?? '',
			// The platform keeps the focus trap off by default, so the popup enables it
			// explicitly: nothing else moves keyboard focus into a non-modal dialog.
			// Looping is switched off - Tab must leave the popup back to the call screen
			focusTrap: {
				isolateOutside: false,
				looped: false,
			},
			background: '#00428F',
			contentBackground: '#00428F',
			darkMode: true,
			contentBorderRadius: '6px',
			borderRadius: '6px',
			bindElement: this.parentElement,
			targetContainer: this.viewElement ?? undefined,
			autoHide: true,
			zIndex: this.zIndex,
			closeByEsc: true,
			angle: false,
			overlay: {
				backgroundColor: '#22272B',
				opacity: 0,
			},
			content: this.render(),
			events: {
				onAfterPopupShow: () => this.onAfterPopupShow(),
				onPopupClose: () => this.popup!.destroy(),
				onPopupDestroy: () => this.destroy(),
			},
		};
		this.popup = new Popup(popupOptions);
		this.popup.show();

		this.callbacks!.onShow?.();
	}

	// Focus management is activated only after the popup is shown: before that the columns
	// live in a hidden subtree and the focusable set comes out empty
	onAfterPopupShow(): void
	{
		this.microphoneContainer?.activateFocusManagement();
		this.cameraContainer?.activateFocusManagement();
		this.speakerContainer?.activateFocusManagement();
	}

	render(): HTMLElement
	{
		// The columns are built as a side effect of the markup, so the result is cached:
		// a second render would replace them with a fresh set and drop the previous one unreleased
		if (this.elements.root)
		{
			return this.elements.root;
		}

		this.elements.root = Dom.create('div', {
			props: { className: 'bx-call-view-device-selector' },
			attrs: { 'data-testid': 'device-selector-popup' },
			children: [
				this.renderDeviceColumns(),
				this.renderBottomPanel(),
			],
		});

		return this.elements.root;
	}

	renderDeviceColumns(): HTMLElement
	{
		this.microphoneContainer = DeviceMenu.create({
			testId: 'device-selector-column-microphone',
			blocked: this.switchMicrophoneBlocked,
			deviceLabel: Loc.getMessage('IM_M_CALL_BTN_MIC'),
			deviceListLabel: Loc.getMessage('CALL_VIEW_MIC_DEVICE_ARIA'),
			deviceList: Hardware.getMicrophoneList(),
			selectedDevice: this.microphoneId,
			deviceEnabled: this.microphoneEnabled,
			icons: ['microphone', 'microphone-off'],
			onSwitch: this.onMicrophoneSwitch.bind(this),
			onSelect: this.onMicrophoneSelect.bind(this),
		});

		this.cameraContainer = DeviceMenu.create({
			testId: 'device-selector-column-camera',
			blocked: this.switchCameraBlocked,
			deviceLabel: Loc.getMessage('IM_M_CALL_BTN_CAMERA'),
			deviceListLabel: Loc.getMessage('CALL_VIEW_CAMERA_DEVICE_ARIA'),
			deviceList: Hardware.getCameraList(),
			selectedDevice: this.cameraId,
			deviceEnabled: this.cameraEnabled,
			icons: ['camera', 'camera-off'],
			showVideoQuality: this.isVideoQualityAvailable(),
			onSwitch: this.onCameraSwitch.bind(this),
			onSelect: this.onCameraSelect.bind(this),
			onChangeVideoQuality: this.onVideoQualityChanged.bind(this),
		});

		return Dom.create('div', {
			props: { className: 'bx-call-view-device-selector-top' },
			children: [
				this.microphoneContainer.render(),
				this.cameraContainer.render(),
				this.renderSpeakerColumn(),
			].filter((column) => column !== null),
		});
	}

	// The slider lives in the camera column, but whether it is offered at all depends on the
	// current call: a column knows nothing about that and must be told
	isVideoQualityAvailable(): boolean
	{
		const currentCall = this.hasCurrentCall ? this.currentCall : this.#environment.getCurrentCall();

		return this.#environment.isVideoQualityAvailable(currentCall);
	}

	renderSpeakerColumn(): HTMLElement | null
	{
		if (!Hardware.canSelectSpeaker())
		{
			return null;
		}

		this.speakerContainer = DeviceMenu.create({
			testId: 'device-selector-column-speaker',
			deviceLabel: Loc.getMessage('IM_M_CALL_BTN_SPEAKER'),
			deviceListLabel: Loc.getMessage('CALL_VIEW_SPEAKER_DEVICE_ARIA'),
			deviceList: Hardware.getSpeakerList(),
			selectedDevice: this.speakerId,
			deviceEnabled: this.speakerEnabled,
			icons: ['speaker', 'speaker-off'],
			reselectable: true,
			onSwitch: this.onSpeakerSwitch.bind(this),
			onSelect: this.onSpeakerSelect.bind(this),
		});

		return this.speakerContainer.render();
	}

	renderBottomPanel(): HTMLElement
	{
		return Dom.create('div', {
			props: { className: 'bx-call-view-device-selector-bottom' },
			children: [
				this.renderNoiseSuppressionItem(),
				this.renderFaceImproveItem(),
				this.renderBackgroundItem(),
				this.renderSelfTestItem(),
				this.renderAdvancedSettingsItem(),
			].filter((item) => item !== null),
		});
	}

	renderNoiseSuppressionItem(): HTMLElement
	{
		this.elements.noiseSuppressionCheckbox = Dom.create('input', {
			props: {
				id: this.noiseSuppressionId,
				className: 'bx-call-view-device-selector-bottom-item-checkbox',
			},
			attrs: {
				type: 'checkbox',
				checked: this.allowNoiseSuppression ? 'true' : '',
				'data-testid': 'device-selector-noise-suppression',
			},
			events: {
				change: this.onAllowNoiseSuppression.bind(this),
			},
		}) as HTMLInputElement;

		return Dom.create('div', {
			props: { className: 'bx-call-view-device-selector-bottom-item' },
			children: [
				this.elements.noiseSuppressionCheckbox,
				Dom.create('div', {
					props: { className: 'bx-call-view-device-selector-bottom-item-checkbox-checked' },
				}),
				Dom.create('label', {
					props: { className: 'bx-call-view-device-selector-bottom-item-label' },
					attrs: { for: this.noiseSuppressionId },
					text: Loc.getMessage('CALL_NOISE_SUPPRESSION') ?? '',
				}),
			],
		});
	}

	renderFaceImproveItem(): HTMLElement | null
	{
		if (!this.allowFaceImprove)
		{
			return null;
		}

		return Dom.create('div', {
			props: { className: 'bx-call-view-device-selector-bottom-item' },
			children: [
				Dom.create('input', {
					props: {
						id: this.faceImproveId,
						className: 'bx-call-view-device-selector-bottom-item-checkbox',
					},
					attrs: {
						type: 'checkbox',
						checked: this.faceImproveEnabled ? 'true' : '',
						'data-testid': 'device-selector-face-improve',
					},
					events: {
						change: this.onFaceImproveChange.bind(this),
					},
				}),
				Dom.create('label', {
					props: { className: 'bx-call-view-device-selector-bottom-item-label' },
					attrs: { for: this.faceImproveId },
					text: Loc.getMessage('IM_SETTINGS_HARDWARE_CAMERA_FACE_IMPROVE') ?? '',
				}),
			],
		});
	}

	renderBackgroundItem(): HTMLElement | null
	{
		if (!this.allowBackground)
		{
			return null;
		}

		const label = this.allowMask
			? Loc.getMessage('IM_M_CALL_BG_MASK_CHANGE')
			: Loc.getMessage('IM_M_CALL_BACKGROUND_CHANGE')
		;

		return Dom.create('div', {
			props: { className: 'bx-call-view-device-selector-bottom-item' },
			children: [
				Dom.create('button', {
					props: { className: 'bx-call-view-device-selector-bottom-item-action' },
					attrs: { type: 'button', 'data-testid': 'device-selector-background' },
					text: label ?? '',
					events: {
						click: () => {
							this.#environment.openBackgroundDialog();
							this.popup?.close();
						},
					},
				}),
			],
		});
	}

	renderSelfTestItem(): HTMLElement
	{
		return Dom.create('div', {
			props: { className: 'bx-call-view-device-selector-bottom-item' },
			children: [
				Dom.create('button', {
					props: { className: 'bx-call-view-device-selector-bottom-item-action' },
					attrs: { type: 'button', 'data-testid': 'device-selector-self-test' },
					text: Loc.getMessage('CALL_RUN_SELF_TEST') ?? '',
					events: {
						click: () => {
							this.#environment.startSelfTest();
							this.popup?.close();
						},
					},
				}),
			],
		});
	}

	renderAdvancedSettingsItem(): HTMLElement | null
	{
		// BX.MessengerCommon is required by the handler itself: BX.IM.openSettings() calls
		// isPage()/isDesktop() on it, so without the legacy bundle the action just throws
		const isAdvancedSettingsAvailable = this.allowAdvancedSettings && Boolean(BX.MessengerCommon);
		if (!isAdvancedSettingsAvailable)
		{
			return null;
		}

		return Dom.create('div', {
			props: { className: 'bx-call-view-device-selector-bottom-item' },
			children: [
				Dom.create('button', {
					props: { className: 'bx-call-view-device-selector-bottom-item-action' },
					attrs: { type: 'button', 'data-testid': 'device-selector-advanced-settings' },
					text: Loc.getMessage('IM_M_CALL_ADVANCED_SETTINGS') ?? '',
					events: {
						click: (e) => {
							// to prevent BX.IM.autoHide
							e.stopPropagation();
							this.callbacks?.onAdvancedSettingsClick?.();
							this.popup?.close();
						},
					},
				}),
			],
		});
	}

	toggleCameraAvailability(available: boolean): void
	{
		if (available)
		{
			this.cameraContainer?.unblock();

			return;
		}

		this.cameraContainer?.block();
	}

	toggleMicrophoneAvailability(available: boolean): void
	{
		if (available)
		{
			this.microphoneContainer?.unblock();

			return;
		}

		this.microphoneContainer?.block();
	}

	// The columns report to the methods below, and destroy() drops the callbacks they read,
	// so each of them is a no-op after the release: the same rule the columns follow
	onMicrophoneSwitch(): void
	{
		if (this.isDestroyed)
		{
			return;
		}

		this.microphoneEnabled = !this.microphoneEnabled;
		this.callbacks!.onMicrophoneSwitch?.(this.microphoneEnabled);
	}

	onMicrophoneSelect(deviceId: string): void
	{
		if (this.isDestroyed)
		{
			return;
		}

		this.callbacks!.onMicrophoneSelect?.(deviceId);
	}

	onCameraSwitch(): void
	{
		if (this.isDestroyed)
		{
			return;
		}

		this.cameraEnabled = !this.cameraEnabled;
		this.callbacks!.onCameraSwitch?.(this.cameraEnabled);
	}

	onCameraSelect(deviceId: string): void
	{
		if (this.isDestroyed)
		{
			return;
		}

		this.callbacks!.onCameraSelect?.(deviceId);
	}

	onVideoQualityChanged(videoQuality: number): void
	{
		if (this.isDestroyed)
		{
			return;
		}

		this.callbacks!.onChangeVideoQuality?.({
			videoQuality,
			isCameraWasEnabledBeforeQualityChanged: this.isCameraWasEnabledBeforeQualityChanged,
		});
	}

	onSpeakerSwitch(): void
	{
		if (this.isDestroyed)
		{
			return;
		}

		this.speakerEnabled = !this.speakerEnabled;
		this.callbacks!.onSpeakerSwitch?.(this.speakerEnabled);
	}

	onSpeakerSelect(deviceId: string): void
	{
		if (this.isDestroyed)
		{
			return;
		}

		this.callbacks!.onSpeakerSelect?.(deviceId);
	}

	confirmSpeakerSelection(deviceId: string): void
	{
		this.speakerContainer?.confirmSelection(deviceId);
	}

	onAllowNoiseSuppression(e: Event): void
	{
		if (this.isDestroyed)
		{
			return;
		}

		this.allowNoiseSuppression = (e.currentTarget as HTMLInputElement).checked;
		this.callbacks!.onChangeNoiseSuppression?.(this.allowNoiseSuppression);
	}

	onNoiseSuppressionSwitched(event: BaseEvent): void
	{
		if (this.isDestroyed)
		{
			return;
		}

		this.allowNoiseSuppression = event.getData().enable;
		if (this.elements.noiseSuppressionCheckbox)
		{
			this.elements.noiseSuppressionCheckbox.checked = this.allowNoiseSuppression;
		}
	}

	onFaceImproveChange(e: Event): void
	{
		if (this.isDestroyed)
		{
			return;
		}

		this.faceImproveEnabled = (e.currentTarget as HTMLInputElement).checked;
		this.callbacks!.onChangeFaceImprove?.(this.faceImproveEnabled);
	}

	destroy(): void
	{
		if (this.isDestroyed)
		{
			return;
		}

		this.isDestroyed = true;
		Hardware.unsubscribe(Hardware.Events.onNoiseSuppressionSwitched, this.onNoiseSuppressionSwitched);

		this.microphoneContainer?.destroy();
		this.cameraContainer?.destroy();
		this.speakerContainer?.destroy();

		if (this.popup)
		{
			this.popup.destroy();
			this.popup = null;
		}
		this.callbacks!.onDestroy?.();

		// The callbacks are closed over the call screen, so they are dropped only after
		// the owner has been notified: a column left here would keep that screen alive
		this.microphoneContainer = null;
		this.cameraContainer = null;
		this.speakerContainer = null;
		this.callbacks = null;

		// The detached popup subtree outlives the release, so the nodes it was bound to are
		// dropped as well: the call screen root is one of them
		this.viewElement = null;
		this.parentElement = null;
		this.elements.root = null;
		this.elements.noiseSuppressionCheckbox = null;
	}
}
