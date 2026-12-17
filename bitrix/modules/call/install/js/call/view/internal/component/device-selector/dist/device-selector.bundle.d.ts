/* eslint-disable */
type EnvironmentCall = {
	provider?: string;
	useMediaServer?: boolean;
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

type VideoQualityChange = {
	videoQuality: number;
	isCameraWasEnabledBeforeQualityChanged: boolean;
};

type DeviceSelectorElements = {
	root: HTMLElement | null;
	noiseSuppressionCheckbox: HTMLInputElement | null;
};

type DeviceMenuCallbacks = Pick<DeviceMenuOptions, 'onSwitch' | 'onSelect' | 'onChangeVideoQuality'>;

type DeviceMenuOptions = {
	testId?: string;
	blocked?: boolean;
	deviceList?: DeviceInfo[];
	selectedDevice?: string;
	deviceEnabled?: boolean;
	deviceLabel?: string | null;
	deviceListLabel?: string | null;
	icons?: string[];
	showVideoQuality?: boolean;
	reselectable?: boolean;
	onSwitch?: (deviceEnabled: boolean) => void;
	onSelect?: (deviceId: string) => void;
	onChangeVideoQuality?: (videoQuality: number) => void;
};

type DeviceInfo = {
	deviceId: string;
	label: string;
};

type DeviceMenuElements = {
	root: HTMLElement | null;
	switchIcon: HTMLElement | null;
};

type DeviceSwitchOptions = {
	switcher: BX.UI.Switcher;
	labelId?: string;
	blocked?: boolean;
};

type CreateDeviceFocusZone = (container: HTMLElement, focusInStrategy: () => HTMLElement | null) => DeviceFocusZone;

type DeviceFocusZone = {
	activate(): void;
	deactivate(): void;
};

type DeviceRadioGroupCallbacks = {
	onSelect: ((deviceId: string) => void) | null;
};

type DeviceRadioItem = {
	deviceId: string;
	root: HTMLElement;
	icon: HTMLElement;
};

type DeviceRadioGroupOptions = {
	deviceList?: DeviceInfo[];
	selectedDevice?: string;
	ariaLabel?: string | null;
	createFocusZone?: CreateDeviceFocusZone | null;
	reselectable?: boolean;
	onSelect?: ((deviceId: string) => void) | null;
};

type VideoQualityControllerCallbacks = {
	onChangeVideoQuality?: (videoQuality: number) => void;
};

type VideoQualityRangeInstance = {
	init(): void;
	setDisabled(value: boolean): void;
	setDefaultHeight(value: number): void;
	destroy(): void;
};

type VideoQualityControllerOptions = {
	isShowVideoQuality: boolean;
	menuBlocked: boolean;
	onChangeVideoQuality?: (videoQuality: number) => void;
};

type VideoQualityRangeExports = {
	VideoQualityRange: new (options: VideoQualityRangeOptions) => VideoQualityRangeInstance;
};

type VideoQualityRangeOptions = {
	container: HTMLElement;
	title: string | null | undefined;
	videoQualityList: Array<{
		label: string | null | undefined;
		height: number;
		value: number;
	}>;
	disabled: boolean;
	defaultHeight: number;
	onVideoQualityChanged: (videoQuality: number) => void;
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

declare namespace BX.Call.ViewInternal {
	class DeviceSelector {
		viewElement: HTMLElement | null;
		parentElement: HTMLElement | null;
		hasCurrentCall: boolean;
		currentCall: EnvironmentCall | null;
		zIndex: number | undefined;
		cameraEnabled: boolean;
		cameraId: string;
		microphoneEnabled: boolean;
		microphoneId: string;
		speakerEnabled: boolean;
		speakerId: string;
		switchCameraBlocked: boolean;
		switchMicrophoneBlocked: boolean;
		allowNoiseSuppression: boolean;
		faceImproveEnabled: boolean;
		allowFaceImprove: boolean;
		allowBackground: boolean;
		allowMask: boolean;
		allowAdvancedSettings: boolean;
		callbacks: DeviceSelectorCallbacks | null;
		isDestroyed: boolean;
		isCameraWasEnabledBeforeQualityChanged: boolean;
		popup: BX.Main.Popup | null;
		noiseSuppressionId: string;
		faceImproveId: string;
		elements: DeviceSelectorElements;
		microphoneContainer?: DeviceMenu | null;
		cameraContainer?: DeviceMenu | null;
		speakerContainer?: DeviceMenu | null;
		constructor(config: DeviceSelectorConfig);
		show(): void;
		onAfterPopupShow(): void;
		render(): HTMLElement;
		renderDeviceColumns(): HTMLElement;
		isVideoQualityAvailable(): boolean;
		renderSpeakerColumn(): HTMLElement | null;
		renderBottomPanel(): HTMLElement;
		renderNoiseSuppressionItem(): HTMLElement;
		renderFaceImproveItem(): HTMLElement | null;
		renderBackgroundItem(): HTMLElement | null;
		renderSelfTestItem(): HTMLElement;
		renderAdvancedSettingsItem(): HTMLElement | null;
		toggleCameraAvailability(available: boolean): void;
		toggleMicrophoneAvailability(available: boolean): void;
		onMicrophoneSwitch(): void;
		onMicrophoneSelect(deviceId: string): void;
		onCameraSwitch(): void;
		onCameraSelect(deviceId: string): void;
		onVideoQualityChanged(videoQuality: number): void;
		onSpeakerSwitch(): void;
		onSpeakerSelect(deviceId: string): void;
		confirmSpeakerSelection(deviceId: string): void;
		onAllowNoiseSuppression(e: Event): void;
		onNoiseSuppressionSwitched(event: BX.Event.BaseEvent): void;
		onFaceImproveChange(e: Event): void;
		destroy(): void;
	}

	class DeviceMenu {
		testId: string;
		menuBlocked: boolean;
		deviceEnabled: boolean;
		deviceLabel: string | null;
		icons: string[];
		callbacks: DeviceMenuCallbacks | null;
		isDestroyed: boolean;
		labelId: string;
		elements: DeviceMenuElements;
		switcher: BX.UI.Switcher | null;
		deviceSwitch: DeviceSwitch | null;
		deviceRadioGroup: DeviceRadioGroup | null;
		videoQualityController: VideoQualityController | null;
		constructor({ testId, blocked, deviceList, selectedDevice, deviceEnabled, deviceLabel, deviceListLabel, icons, showVideoQuality, reselectable, onSwitch, onSelect, onChangeVideoQuality, }: DeviceMenuOptions);
		static create(config: DeviceMenuOptions): DeviceMenu;
		render(): HTMLElement;
		activateFocusManagement(): void;
		block(): void;
		unblock(): void;
		getRootClassName(): string;
		getDeviceIconClass(): string;
		onSwitchToggled(): void;
		confirmSelection(deviceId: string): void;
		destroy(): void;
	}

	/**
	 * Switch semantics over the node of a third-party switcher widget: role, state, keyboard.
	 * The widget instance is owned by the column and comes in ready: the adapter neither creates
	 * nor looks it up. Keyboard activation goes through the same public method as a mouse click.
	 */
	class DeviceSwitch {
		switcher: BX.UI.Switcher | null;
		node: HTMLElement | null;
		keydownHandler: (event: KeyboardEvent) => void;
		constructor({ switcher, labelId, blocked }: DeviceSwitchOptions);
		getNode(): HTMLElement | null;
		onKeydown(event: KeyboardEvent): void;
		syncChecked(): void;
		setBlocked(value: boolean): void;
		destroy(): void;
	}

	/**
	 * Radio group semantics over the device list of a single column.
	 * Owns the selected state and the only entry point of its change:
	 * a user pick notifies the owner, an external confirmation stays silent.
	 * A reselectable group also notifies a pick of the device that is already selected: that is how the
	 * user applies again a device that came back under the same id.
	 *
	 * Focus movement inside the group belongs to the accessibility facade: the owner passes
	 * a factory, the group never sets tabindex on its items by itself.
	 *
	 * Blocking is not its concern: picking a device is not the same as turning it on, so the list
	 * stays alive while the column is blocked and the block stops at the switch and the slider.
	 *
	 * The name is a required input: the visible column label already names the switch, and one label
	 * cannot name two different controls. A group left unnamed is reported and still rendered - a
	 * nameless list is an accessibility defect, a missing device list is a broken call screen.
	 */
	class DeviceRadioGroup {
		deviceList: DeviceInfo[];
		selectedDevice: string;
		ariaLabel: string;
		createFocusZone: CreateDeviceFocusZone | null;
		reselectable: boolean;
		callbacks: DeviceRadioGroupCallbacks | null;
		itemClickHandler: (event: globalThis.Event) => void;
		container: HTMLElement | null;
		items: DeviceRadioItem[];
		focusZone: DeviceFocusZone | null;
		constructor({ deviceList, selectedDevice, ariaLabel, createFocusZone, reselectable, onSelect, }: DeviceRadioGroupOptions);
		render(): HTMLElement;
		renderDevice(deviceInfo: DeviceInfo): HTMLElement;
		onItemClick(event: globalThis.Event): void;
		onUserPick(deviceId: string): void;
		confirmSelection(deviceId: string): void;
		setChecked(deviceId: string, notifyOutside: boolean): void;
		getFocusEntryPoint(): HTMLElement | null;
		activateFocusZone(): void;
		deactivateFocusZone(): void;
		destroy(): void;
	}

	/**
	 * Lazily loads the video quality slider extension and renders it inside a device menu column.
	 * Everything it needs is passed explicitly by the owning DeviceMenu: whether the quality
	 * control should be shown at all, the initial blocked state of the column, and a callback
	 * invoked when the quality changes.
	 */
	class VideoQualityController {
		isShowVideoQuality: boolean;
		menuBlocked: boolean;
		callbacks: VideoQualityControllerCallbacks | null;
		instance: VideoQualityRangeInstance | null;
		container: HTMLElement | null;
		pendingDisabled: boolean | null;
		pendingDefaultHeight: number | null;
		constructor({ isShowVideoQuality, menuBlocked, onChangeVideoQuality }: VideoQualityControllerOptions);
		handleDefaultHeightChange(): void;
		render(): HTMLElement | null;
		loadSlider(): Promise<void>;
		buildSlider(exports: VideoQualityRangeExports): void;
		releaseInstance(): void;
		setDisabled(value: boolean): void;
		setDefaultHeight(value: number): void;
		destroy(): void;
	}
}
