/* eslint-disable */
this.BX = this.BX || {};
this.BX.Call = this.BX.Call || {};
(function (exports, main_core, main_popup, call_core, call_lib_backgroundDialog, ui_a11y, ui_switcher) {
	'use strict';

	const callCoreEnvironment = {
		getCurrentCall() {
			return call_core.Util.getCurrentBitrixCall() || null;
		},
		isVideoQualityAvailable(call) {
			const isFeatureEnabled = call_core.Util.isStreamQualityFeatureEnabled();
			const isBitrixCall = call?.provider === call_core.Provider.Bitrix;
			const isPlainCallThroughMediaServer = call?.provider === call_core.Provider.Plain && call.useMediaServer === true;
			return isFeatureEnabled && (isBitrixCall || isPlainCallThroughMediaServer);
		},
		startSelfTest() {
			call_core.Util.startSelfTest();
		},
		openBackgroundDialog() {
			call_lib_backgroundDialog.BackgroundDialog.open();
		}
	};

	class DeviceRadioGroup {
		deviceList;
		selectedDevice;
		ariaLabel;
		createFocusZone;
		reselectable;
		callbacks;
		itemClickHandler;
		container;
		items;
		focusZone;
		constructor({
			deviceList = [],
			selectedDevice = '',
			ariaLabel,
			createFocusZone = null,
			reselectable = false,
			onSelect = null
		}) {
			if (!ariaLabel) {
				console.error('DeviceRadioGroup: ariaLabel is required, the device list stays unnamed without it');
			}
			this.deviceList = deviceList;
			this.selectedDevice = selectedDevice;
			this.ariaLabel = ariaLabel ?? '';
			this.createFocusZone = createFocusZone;
			this.reselectable = reselectable;
			this.callbacks = {
				onSelect
			};
			this.itemClickHandler = this.onItemClick.bind(this);
			this.container = null;
			this.items = [];
			this.focusZone = null;
		}
		render() {
			if (this.container) {
				return this.container;
			}
			this.container = main_core.Dom.create('div', {
				props: {
					className: 'bx-call-view-device-selector-menu-inner'
				},
				attrs: {
					role: 'radiogroup',
					'aria-label': this.ariaLabel,
					'data-testid': 'device-selector-device-list'
				},
				children: this.deviceList.map(deviceInfo => this.renderDevice(deviceInfo))
			});
			return this.container;
		}
		renderDevice(deviceInfo) {
			const checked = deviceInfo.deviceId === this.selectedDevice;
			const icon = main_core.Dom.create('div', {
				props: {
					className: `bx-call-view-device-selector-menu-item-icon ${checked ? 'selected' : ''}`
				},
				attrs: {
					'aria-hidden': 'true'
				}
			});
			const root = main_core.Dom.create('button', {
				props: {
					className: 'bx-call-view-device-selector-menu-item'
				},
				attrs: {
					type: 'button',
					role: 'radio',
					'aria-checked': String(checked),
					'data-testid': 'device-selector-device-item'
				},
				dataset: {
					deviceId: deviceInfo.deviceId
				},
				children: [icon, main_core.Dom.create('div', {
					props: {
						className: 'bx-call-view-device-selector-menu-item-text'
					},
					text: deviceInfo.label || `(${main_core.Loc.getMessage('IM_M_CALL_DEVICE_NO_NAME')})`
				})],
				events: {
					click: this.itemClickHandler
				}
			});
			this.items.push({
				deviceId: deviceInfo.deviceId,
				root,
				icon
			});
			return root;
		}
		onItemClick(event) {
			this.onUserPick(event.currentTarget.dataset.deviceId);
		}
		onUserPick(deviceId) {
			if (this.reselectable && deviceId === this.selectedDevice) {
				this.callbacks?.onSelect?.(deviceId);
				return;
			}
			this.setChecked(deviceId, true);
		}
		confirmSelection(deviceId) {
			this.setChecked(deviceId, false);
		}
		setChecked(deviceId, notifyOutside) {
			if (deviceId === this.selectedDevice) {
				return;
			}
			this.selectedDevice = deviceId;
			this.items.forEach(item => {
				const checked = item.deviceId === this.selectedDevice;
				main_core.Dom.attr(item.root, 'aria-checked', String(checked));
				if (checked) {
					main_core.Dom.addClass(item.icon, 'selected');
				} else {
					main_core.Dom.removeClass(item.icon, 'selected');
				}
			});
			if (notifyOutside) {
				this.callbacks.onSelect?.(this.selectedDevice);
			}
		}
		getFocusEntryPoint() {
			const selected = this.items.find(item => item.deviceId === this.selectedDevice);
			return (selected ?? this.items[0])?.root ?? null;
		}
		activateFocusZone() {
			if (this.items.length === 0 || !this.createFocusZone) {
				return;
			}
			if (!this.focusZone) {
				this.focusZone = this.createFocusZone(this.container, () => this.getFocusEntryPoint());
			}
			this.focusZone.activate();
		}
		deactivateFocusZone() {
			this.focusZone?.deactivate();
		}
		destroy() {
			this.items.forEach(item => main_core.Event.unbind(item.root, 'click', this.itemClickHandler));
			this.deactivateFocusZone();
			this.focusZone = null;
			this.items = [];
			this.container = null;
			this.callbacks = null;
		}
	}

	class DeviceSwitch {
		switcher;
		node;
		keydownHandler;
		constructor({
			switcher,
			labelId = '',
			blocked = false
		}) {
			this.switcher = switcher;
			this.node = switcher.getNode();
			this.keydownHandler = this.onKeydown.bind(this);
			main_core.Dom.attr(this.node, {
				role: 'switch',
				tabindex: '0',
				'aria-checked': String(this.switcher.isChecked()),
				'aria-disabled': String(blocked),
				'aria-labelledby': labelId,
				'data-testid': 'device-selector-switcher'
			});
			main_core.Event.bind(this.node, 'keydown', this.keydownHandler);
		}
		getNode() {
			return this.node;
		}
		onKeydown(event) {
			const isEnter = event.key === 'Enter';
			const isSpace = event.key === ' ';
			if (!isEnter && !isSpace) {
				return;
			}
			if (isSpace) {
				event.preventDefault();
			}
			this.switcher.toggle(event);
		}
		syncChecked() {
			if (!this.node) {
				return;
			}
			main_core.Dom.attr(this.node, 'aria-checked', String(this.switcher.isChecked()));
		}
		setBlocked(value) {
			if (!this.node) {
				return;
			}
			main_core.Dom.attr(this.node, 'aria-disabled', String(value));
			this.switcher.disable(value, false);
		}
		destroy() {
			if (!this.node) {
				return;
			}
			main_core.Event.unbind(this.node, 'keydown', this.keydownHandler);
			this.node = null;
			this.switcher = null;
		}
	}

	class VideoQualityController {
		isShowVideoQuality;
		menuBlocked;
		callbacks;
		instance;
		container;
		pendingDisabled;
		pendingDefaultHeight;
		constructor({
			isShowVideoQuality,
			menuBlocked,
			onChangeVideoQuality
		}) {
			this.isShowVideoQuality = isShowVideoQuality;
			this.menuBlocked = menuBlocked;
			this.callbacks = {
				onChangeVideoQuality
			};
			this.instance = null;
			this.container = null;
			this.pendingDisabled = null;
			this.pendingDefaultHeight = null;
			this.handleDefaultHeightChange = this.handleDefaultHeightChange.bind(this);
			call_core.Hardware.subscribe(call_core.Hardware.Events.onChangeMaxLocalStreamQualityHeight, this.handleDefaultHeightChange);
		}
		handleDefaultHeightChange() {
			this.setDefaultHeight(call_core.Hardware.maxLocalStreamQualityHeight);
		}
		render() {
			if (!this.isShowVideoQuality) {
				return null;
			}
			if (this.container) {
				return this.container;
			}
			this.container = main_core.Dom.create('div', {
				props: {
					className: 'bx-call-view-device-selector-quality'
				},
				attrs: {
					'data-testid': 'device-selector-quality'
				}
			});
			this.loadSlider().catch(error => console.error(error));
			return this.container;
		}
		async loadSlider() {
			let exports = null;
			try {
				exports = await main_core.Runtime.loadExtension('call.legacy.component.video-quality-range');
			} catch (error) {
				void console.error(error);
				this.container = null;
				return;
			}
			this.buildSlider(exports);
		}
		buildSlider(exports) {
			if (this.container === null) {
				return;
			}
			try {
				const {
					VideoQualityRange
				} = exports;
				this.instance = new VideoQualityRange({
					container: this.container,
					title: main_core.Loc.getMessage('CALL_VIDEO_QUALITY_TITLE'),
					videoQualityList: [{
						label: main_core.Loc.getMessage('CALL_VIDEO_QUALITY_WITHOUT_VIDEO'),
						height: 0,
						value: call_core.STREAM_QUALITY.NO_VIDEO
					}, {
						label: '180p',
						height: 180,
						value: call_core.STREAM_QUALITY.LOW
					}, {
						label: '360p',
						height: 360,
						value: call_core.STREAM_QUALITY.MEDIUM
					}, {
						label: '720p',
						height: 720,
						value: call_core.STREAM_QUALITY.HIGH
					}],
					disabled: this.menuBlocked,
					defaultHeight: call_core.Hardware.maxLocalStreamQualityHeight,
					onVideoQualityChanged: videoQuality => {
						this.callbacks?.onChangeVideoQuality?.(videoQuality);
					}
				});
				this.instance.init();
				if (this.pendingDisabled !== null) {
					this.instance.setDisabled(this.pendingDisabled);
					this.pendingDisabled = null;
				}
				if (this.pendingDefaultHeight !== null) {
					this.instance.setDefaultHeight(this.pendingDefaultHeight);
					this.pendingDefaultHeight = null;
				}
			} catch (error) {
				void console.error(error);
				this.releaseInstance();
			}
		}
		releaseInstance() {
			try {
				this.instance?.destroy();
			} catch (error) {
				void console.error(error);
			}
			this.instance = null;
		}
		setDisabled(value) {
			this.menuBlocked = value;
			if (this.instance) {
				this.instance.setDisabled(value);
			} else {
				this.pendingDisabled = value;
			}
		}
		setDefaultHeight(value) {
			if (this.instance) {
				this.instance.setDefaultHeight(value);
			} else {
				this.pendingDefaultHeight = value;
			}
		}
		destroy() {
			call_core.Hardware.unsubscribe(call_core.Hardware.Events.onChangeMaxLocalStreamQualityHeight, this.handleDefaultHeightChange);
			this.releaseInstance();
			this.container = null;
			this.pendingDisabled = null;
			this.pendingDefaultHeight = null;
			this.callbacks = null;
		}
	}

	const CONTAINER_CLASS = 'bx-call-view-device-selector-menu-container';
	const CONTAINER_BLOCKED_CLASS = `${CONTAINER_CLASS}-blocked`;
	class DeviceMenu {
		testId;
		menuBlocked;
		deviceEnabled;
		deviceLabel;
		icons;
		callbacks;
		isDestroyed;
		labelId;
		elements;
		switcher;
		deviceSwitch;
		deviceRadioGroup;
		videoQualityController;
		constructor({
			testId = '',
			blocked = false,
			deviceList = [],
			selectedDevice = '',
			deviceEnabled = false,
			deviceLabel = '',
			deviceListLabel = '',
			icons = [],
			showVideoQuality = false,
			reselectable = false,
			onSwitch,
			onSelect,
			onChangeVideoQuality
		}) {
			this.testId = testId;
			this.menuBlocked = blocked;
			this.deviceEnabled = deviceEnabled;
			this.deviceLabel = deviceLabel;
			this.icons = icons;
			this.callbacks = {
				onSwitch,
				onSelect,
				onChangeVideoQuality
			};
			this.isDestroyed = false;
			this.labelId = `bx-call-view-device-selector-label-${main_core.Text.getRandom()}`;
			this.elements = {
				root: null,
				switchIcon: null
			};
			this.switcher = new ui_switcher.Switcher({
				size: 'small',
				checked: this.deviceEnabled,
				handlers: {
					toggled: this.onSwitchToggled.bind(this)
				},
				disabled: this.menuBlocked
			});
			this.deviceSwitch = new DeviceSwitch({
				switcher: this.switcher,
				labelId: this.labelId,
				blocked: this.menuBlocked
			});
			this.deviceRadioGroup = new DeviceRadioGroup({
				deviceList,
				selectedDevice,
				ariaLabel: deviceListLabel,
				reselectable,
				createFocusZone: (container, focusInStrategy) => new ui_a11y.FocusZone(container, {
					bindKeys: ui_a11y.FocusKeys.ArrowAll | ui_a11y.FocusKeys.HomeAndEnd,
					focusOutBehavior: 'wrap',
					focusInStrategy
				}),
				onSelect: deviceId => this.callbacks?.onSelect?.(deviceId)
			});
			this.videoQualityController = new VideoQualityController({
				isShowVideoQuality: showVideoQuality,
				menuBlocked: this.menuBlocked,
				onChangeVideoQuality: videoQuality => this.callbacks?.onChangeVideoQuality?.(videoQuality)
			});
		}
		static create(config) {
			return new DeviceMenu(config);
		}
		render() {
			if (this.elements.root) {
				return this.elements.root;
			}
			this.elements.root = main_core.Dom.create('div', {
				props: {
					className: this.getRootClassName()
				},
				attrs: {
					'data-testid': this.testId
				},
				children: [main_core.Dom.create('div', {
					props: {
						className: 'bx-call-view-device-selector-switch-wrapper'
					},
					children: [this.elements.switchIcon = main_core.Dom.create('div', {
						props: {
							className: `bx-call-view-device-selector-device-icon ${this.getDeviceIconClass()}`
						}
					}), main_core.Dom.create('span', {
						props: {
							className: 'bx-call-view-device-selector-device-text'
						},
						attrs: {
							id: this.labelId
						},
						text: this.deviceLabel ?? ''
					}), main_core.Dom.create('div', {
						props: {
							className: 'bx-call-view-device-selector-device-switch'
						},
						attrs: {
							'data-testid': 'device-selector-device-switch'
						},
						children: [this.deviceSwitch.getNode()]
					})]
				}), this.deviceRadioGroup.render(), this.videoQualityController.render()].filter(child => child !== null)
			});
			return this.elements.root;
		}
		activateFocusManagement() {
			if (this.isDestroyed) {
				return;
			}
			this.deviceRadioGroup.activateFocusZone();
		}
		block() {
			if (this.isDestroyed || this.menuBlocked) {
				return;
			}
			this.menuBlocked = true;
			main_core.Dom.addClass(this.elements.root, CONTAINER_BLOCKED_CLASS);
			this.deviceSwitch.setBlocked(true);
			this.videoQualityController.setDisabled(true);
		}
		unblock() {
			if (this.isDestroyed || !this.menuBlocked) {
				return;
			}
			this.menuBlocked = false;
			main_core.Dom.removeClass(this.elements.root, CONTAINER_BLOCKED_CLASS);
			this.deviceSwitch.setBlocked(false);
			this.videoQualityController.setDisabled(false);
		}
		getRootClassName() {
			return this.menuBlocked ? `${CONTAINER_CLASS} ${CONTAINER_BLOCKED_CLASS}` : CONTAINER_CLASS;
		}
		getDeviceIconClass() {
			let result = '';
			if (this.deviceEnabled && this.icons.length > 0) {
				result = this.icons[0];
			} else if (!this.deviceEnabled && this.icons.length > 1) {
				result = this.icons[1];
			}
			return result;
		}
		onSwitchToggled() {
			if (this.isDestroyed || this.menuBlocked) {
				return;
			}
			this.deviceEnabled = !this.deviceEnabled;
			this.elements.switchIcon.className = `bx-call-view-device-selector-device-icon ${this.getDeviceIconClass()}`;
			this.deviceSwitch.syncChecked();
			this.callbacks.onSwitch?.(this.deviceEnabled);
		}
		confirmSelection(deviceId) {
			if (this.isDestroyed) {
				return;
			}
			this.deviceRadioGroup.confirmSelection(deviceId);
		}
		destroy() {
			if (this.isDestroyed) {
				return;
			}
			this.isDestroyed = true;
			this.deviceSwitch.destroy();
			this.deviceRadioGroup.destroy();
			this.videoQualityController.destroy();
			this.switcher = null;
			this.deviceSwitch = null;
			this.deviceRadioGroup = null;
			this.videoQualityController = null;
			this.callbacks = null;
			this.elements.root = null;
			this.elements.switchIcon = null;
		}
	}

	class DeviceSelector {
		viewElement;
		parentElement;
		hasCurrentCall;
		currentCall;
		zIndex;
		cameraEnabled;
		cameraId;
		microphoneEnabled;
		microphoneId;
		speakerEnabled;
		speakerId;
		switchCameraBlocked;
		switchMicrophoneBlocked;
		allowNoiseSuppression;
		faceImproveEnabled;
		allowFaceImprove;
		allowBackground;
		allowMask;
		allowAdvancedSettings;
		callbacks;
		isDestroyed;
		isCameraWasEnabledBeforeQualityChanged;
		popup;
		noiseSuppressionId;
		faceImproveId;
		elements;
		microphoneContainer;
		cameraContainer;
		speakerContainer;
		#environment = callCoreEnvironment;
		constructor(config) {
			this.viewElement = config.viewElement || null;
			this.parentElement = config.parentElement;
			this.hasCurrentCall = Object.prototype.hasOwnProperty.call(config, 'currentCall');
			this.currentCall = config.currentCall ?? null;
			this.zIndex = config.zIndex;
			this.#readDeviceState(config);
			this.#readOptions(config);
			this.isDestroyed = false;
			this.isCameraWasEnabledBeforeQualityChanged = false;
			this.popup = null;
			this.noiseSuppressionId = `bx-call-view-device-selector-noise-suppression-${main_core.Text.getRandom()}`;
			this.faceImproveId = `bx-call-view-device-selector-face-improve-${main_core.Text.getRandom()}`;
			this.elements = {
				root: null,
				noiseSuppressionCheckbox: null
			};
			this.onNoiseSuppressionSwitched = this.onNoiseSuppressionSwitched.bind(this);
			call_core.Hardware.subscribe(call_core.Hardware.Events.onNoiseSuppressionSwitched, this.onNoiseSuppressionSwitched);
		}
		#readDeviceState(config) {
			this.cameraEnabled = config.cameraEnabled ?? false;
			this.cameraId = config.cameraId ?? '';
			this.microphoneEnabled = config.microphoneEnabled ?? false;
			this.microphoneId = config.microphoneId ?? '';
			this.speakerEnabled = config.speakerEnabled ?? false;
			this.speakerId = config.speakerId ?? '';
			this.switchCameraBlocked = config.switchCameraBlocked || false;
			this.switchMicrophoneBlocked = config.switchMicrophoneBlocked || false;
		}
		#readOptions(config) {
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
				onDestroy: callbacks.onDestroy
			};
		}
		show() {
			if (this.isDestroyed) {
				return;
			}
			this.isCameraWasEnabledBeforeQualityChanged = call_core.Hardware.isCameraOn;
			if (this.popup) {
				this.popup.show();
				return;
			}
			const popupOptions = {
				id: 'call-view-device-selector',
				className: 'call-view-device-selector-popup',
				ariaLabel: main_core.Loc.getMessage('CALL_DEVICE_SELECTOR_POPUP_ARIA') ?? '',
				focusTrap: {
					isolateOutside: false,
					looped: false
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
					opacity: 0
				},
				content: this.render(),
				events: {
					onAfterPopupShow: () => this.onAfterPopupShow(),
					onPopupClose: () => this.popup.destroy(),
					onPopupDestroy: () => this.destroy()
				}
			};
			this.popup = new main_popup.Popup(popupOptions);
			this.popup.show();
			this.callbacks.onShow?.();
		}
		onAfterPopupShow() {
			this.microphoneContainer?.activateFocusManagement();
			this.cameraContainer?.activateFocusManagement();
			this.speakerContainer?.activateFocusManagement();
		}
		render() {
			if (this.elements.root) {
				return this.elements.root;
			}
			this.elements.root = main_core.Dom.create('div', {
				props: {
					className: 'bx-call-view-device-selector'
				},
				attrs: {
					'data-testid': 'device-selector-popup'
				},
				children: [this.renderDeviceColumns(), this.renderBottomPanel()]
			});
			return this.elements.root;
		}
		renderDeviceColumns() {
			this.microphoneContainer = DeviceMenu.create({
				testId: 'device-selector-column-microphone',
				blocked: this.switchMicrophoneBlocked,
				deviceLabel: main_core.Loc.getMessage('IM_M_CALL_BTN_MIC'),
				deviceListLabel: main_core.Loc.getMessage('CALL_VIEW_MIC_DEVICE_ARIA'),
				deviceList: call_core.Hardware.getMicrophoneList(),
				selectedDevice: this.microphoneId,
				deviceEnabled: this.microphoneEnabled,
				icons: ['microphone', 'microphone-off'],
				onSwitch: this.onMicrophoneSwitch.bind(this),
				onSelect: this.onMicrophoneSelect.bind(this)
			});
			this.cameraContainer = DeviceMenu.create({
				testId: 'device-selector-column-camera',
				blocked: this.switchCameraBlocked,
				deviceLabel: main_core.Loc.getMessage('IM_M_CALL_BTN_CAMERA'),
				deviceListLabel: main_core.Loc.getMessage('CALL_VIEW_CAMERA_DEVICE_ARIA'),
				deviceList: call_core.Hardware.getCameraList(),
				selectedDevice: this.cameraId,
				deviceEnabled: this.cameraEnabled,
				icons: ['camera', 'camera-off'],
				showVideoQuality: this.isVideoQualityAvailable(),
				onSwitch: this.onCameraSwitch.bind(this),
				onSelect: this.onCameraSelect.bind(this),
				onChangeVideoQuality: this.onVideoQualityChanged.bind(this)
			});
			return main_core.Dom.create('div', {
				props: {
					className: 'bx-call-view-device-selector-top'
				},
				children: [this.microphoneContainer.render(), this.cameraContainer.render(), this.renderSpeakerColumn()].filter(column => column !== null)
			});
		}
		isVideoQualityAvailable() {
			const currentCall = this.hasCurrentCall ? this.currentCall : this.#environment.getCurrentCall();
			return this.#environment.isVideoQualityAvailable(currentCall);
		}
		renderSpeakerColumn() {
			if (!call_core.Hardware.canSelectSpeaker()) {
				return null;
			}
			this.speakerContainer = DeviceMenu.create({
				testId: 'device-selector-column-speaker',
				deviceLabel: main_core.Loc.getMessage('IM_M_CALL_BTN_SPEAKER'),
				deviceListLabel: main_core.Loc.getMessage('CALL_VIEW_SPEAKER_DEVICE_ARIA'),
				deviceList: call_core.Hardware.getSpeakerList(),
				selectedDevice: this.speakerId,
				deviceEnabled: this.speakerEnabled,
				icons: ['speaker', 'speaker-off'],
				reselectable: true,
				onSwitch: this.onSpeakerSwitch.bind(this),
				onSelect: this.onSpeakerSelect.bind(this)
			});
			return this.speakerContainer.render();
		}
		renderBottomPanel() {
			return main_core.Dom.create('div', {
				props: {
					className: 'bx-call-view-device-selector-bottom'
				},
				children: [this.renderNoiseSuppressionItem(), this.renderFaceImproveItem(), this.renderBackgroundItem(), this.renderSelfTestItem(), this.renderAdvancedSettingsItem()].filter(item => item !== null)
			});
		}
		renderNoiseSuppressionItem() {
			this.elements.noiseSuppressionCheckbox = main_core.Dom.create('input', {
				props: {
					id: this.noiseSuppressionId,
					className: 'bx-call-view-device-selector-bottom-item-checkbox'
				},
				attrs: {
					type: 'checkbox',
					checked: this.allowNoiseSuppression ? 'true' : '',
					'data-testid': 'device-selector-noise-suppression'
				},
				events: {
					change: this.onAllowNoiseSuppression.bind(this)
				}
			});
			return main_core.Dom.create('div', {
				props: {
					className: 'bx-call-view-device-selector-bottom-item'
				},
				children: [this.elements.noiseSuppressionCheckbox, main_core.Dom.create('div', {
					props: {
						className: 'bx-call-view-device-selector-bottom-item-checkbox-checked'
					}
				}), main_core.Dom.create('label', {
					props: {
						className: 'bx-call-view-device-selector-bottom-item-label'
					},
					attrs: {
						for: this.noiseSuppressionId
					},
					text: main_core.Loc.getMessage('CALL_NOISE_SUPPRESSION') ?? ''
				})]
			});
		}
		renderFaceImproveItem() {
			if (!this.allowFaceImprove) {
				return null;
			}
			return main_core.Dom.create('div', {
				props: {
					className: 'bx-call-view-device-selector-bottom-item'
				},
				children: [main_core.Dom.create('input', {
					props: {
						id: this.faceImproveId,
						className: 'bx-call-view-device-selector-bottom-item-checkbox'
					},
					attrs: {
						type: 'checkbox',
						checked: this.faceImproveEnabled ? 'true' : '',
						'data-testid': 'device-selector-face-improve'
					},
					events: {
						change: this.onFaceImproveChange.bind(this)
					}
				}), main_core.Dom.create('label', {
					props: {
						className: 'bx-call-view-device-selector-bottom-item-label'
					},
					attrs: {
						for: this.faceImproveId
					},
					text: main_core.Loc.getMessage('IM_SETTINGS_HARDWARE_CAMERA_FACE_IMPROVE') ?? ''
				})]
			});
		}
		renderBackgroundItem() {
			if (!this.allowBackground) {
				return null;
			}
			const label = this.allowMask ? main_core.Loc.getMessage('IM_M_CALL_BG_MASK_CHANGE') : main_core.Loc.getMessage('IM_M_CALL_BACKGROUND_CHANGE');
			return main_core.Dom.create('div', {
				props: {
					className: 'bx-call-view-device-selector-bottom-item'
				},
				children: [main_core.Dom.create('button', {
					props: {
						className: 'bx-call-view-device-selector-bottom-item-action'
					},
					attrs: {
						type: 'button',
						'data-testid': 'device-selector-background'
					},
					text: label ?? '',
					events: {
						click: () => {
							this.#environment.openBackgroundDialog();
							this.popup?.close();
						}
					}
				})]
			});
		}
		renderSelfTestItem() {
			return main_core.Dom.create('div', {
				props: {
					className: 'bx-call-view-device-selector-bottom-item'
				},
				children: [main_core.Dom.create('button', {
					props: {
						className: 'bx-call-view-device-selector-bottom-item-action'
					},
					attrs: {
						type: 'button',
						'data-testid': 'device-selector-self-test'
					},
					text: main_core.Loc.getMessage('CALL_RUN_SELF_TEST') ?? '',
					events: {
						click: () => {
							this.#environment.startSelfTest();
							this.popup?.close();
						}
					}
				})]
			});
		}
		renderAdvancedSettingsItem() {
			const isAdvancedSettingsAvailable = this.allowAdvancedSettings && Boolean(BX.MessengerCommon);
			if (!isAdvancedSettingsAvailable) {
				return null;
			}
			return main_core.Dom.create('div', {
				props: {
					className: 'bx-call-view-device-selector-bottom-item'
				},
				children: [main_core.Dom.create('button', {
					props: {
						className: 'bx-call-view-device-selector-bottom-item-action'
					},
					attrs: {
						type: 'button',
						'data-testid': 'device-selector-advanced-settings'
					},
					text: main_core.Loc.getMessage('IM_M_CALL_ADVANCED_SETTINGS') ?? '',
					events: {
						click: e => {
							e.stopPropagation();
							this.callbacks?.onAdvancedSettingsClick?.();
							this.popup?.close();
						}
					}
				})]
			});
		}
		toggleCameraAvailability(available) {
			if (available) {
				this.cameraContainer?.unblock();
				return;
			}
			this.cameraContainer?.block();
		}
		toggleMicrophoneAvailability(available) {
			if (available) {
				this.microphoneContainer?.unblock();
				return;
			}
			this.microphoneContainer?.block();
		}
		onMicrophoneSwitch() {
			if (this.isDestroyed) {
				return;
			}
			this.microphoneEnabled = !this.microphoneEnabled;
			this.callbacks.onMicrophoneSwitch?.(this.microphoneEnabled);
		}
		onMicrophoneSelect(deviceId) {
			if (this.isDestroyed) {
				return;
			}
			this.callbacks.onMicrophoneSelect?.(deviceId);
		}
		onCameraSwitch() {
			if (this.isDestroyed) {
				return;
			}
			this.cameraEnabled = !this.cameraEnabled;
			this.callbacks.onCameraSwitch?.(this.cameraEnabled);
		}
		onCameraSelect(deviceId) {
			if (this.isDestroyed) {
				return;
			}
			this.callbacks.onCameraSelect?.(deviceId);
		}
		onVideoQualityChanged(videoQuality) {
			if (this.isDestroyed) {
				return;
			}
			this.callbacks.onChangeVideoQuality?.({
				videoQuality,
				isCameraWasEnabledBeforeQualityChanged: this.isCameraWasEnabledBeforeQualityChanged
			});
		}
		onSpeakerSwitch() {
			if (this.isDestroyed) {
				return;
			}
			this.speakerEnabled = !this.speakerEnabled;
			this.callbacks.onSpeakerSwitch?.(this.speakerEnabled);
		}
		onSpeakerSelect(deviceId) {
			if (this.isDestroyed) {
				return;
			}
			this.callbacks.onSpeakerSelect?.(deviceId);
		}
		confirmSpeakerSelection(deviceId) {
			this.speakerContainer?.confirmSelection(deviceId);
		}
		onAllowNoiseSuppression(e) {
			if (this.isDestroyed) {
				return;
			}
			this.allowNoiseSuppression = e.currentTarget.checked;
			this.callbacks.onChangeNoiseSuppression?.(this.allowNoiseSuppression);
		}
		onNoiseSuppressionSwitched(event) {
			if (this.isDestroyed) {
				return;
			}
			this.allowNoiseSuppression = event.getData().enable;
			if (this.elements.noiseSuppressionCheckbox) {
				this.elements.noiseSuppressionCheckbox.checked = this.allowNoiseSuppression;
			}
		}
		onFaceImproveChange(e) {
			if (this.isDestroyed) {
				return;
			}
			this.faceImproveEnabled = e.currentTarget.checked;
			this.callbacks.onChangeFaceImprove?.(this.faceImproveEnabled);
		}
		destroy() {
			if (this.isDestroyed) {
				return;
			}
			this.isDestroyed = true;
			call_core.Hardware.unsubscribe(call_core.Hardware.Events.onNoiseSuppressionSwitched, this.onNoiseSuppressionSwitched);
			this.microphoneContainer?.destroy();
			this.cameraContainer?.destroy();
			this.speakerContainer?.destroy();
			if (this.popup) {
				this.popup.destroy();
				this.popup = null;
			}
			this.callbacks.onDestroy?.();
			this.microphoneContainer = null;
			this.cameraContainer = null;
			this.speakerContainer = null;
			this.callbacks = null;
			this.viewElement = null;
			this.parentElement = null;
			this.elements.root = null;
			this.elements.noiseSuppressionCheckbox = null;
		}
	}

	exports.DeviceSelector = DeviceSelector;

})(this.BX.Call.ViewInternal = this.BX.Call.ViewInternal || {}, BX, BX.Main, BX.Call, BX.Call.Lib, BX.UI.Accessibility, BX.UI);
//# sourceMappingURL=device-selector.bundle.js.map
