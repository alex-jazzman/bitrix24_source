/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
(function (exports, pull_client, main_core, main_core_events, ui_notification, ui_buttons) {
	'use strict';

	class Uuid {
		static getV4() {
			return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replaceAll(/[xy]/g, char => {
				const random = Math.trunc(Math.random() * 16);
				const value = char === 'x' ? random : random % 4 + 8;
				return value.toString(16);
			});
		}
	}

	class Notification {
		static SEPARATOR = 'u1F9D1';
		uid = '';
		category = '';
		title = '';
		text = '';
		icon = '';
		inputPlaceholderText;
		button1Text;
		button2Text;
		constructor(options) {
			this.setUid(options.id);
			this.setCategory(options.category);
			this.setTitle(options.title);
			this.setText(options.text);
			this.setIcon(options.icon);
			this.setInputPlaceholderText(options.inputPlaceholderText);
			this.createButtons(options.button1Text, options.button2Text);
		}
		static encodeIdToUid(id) {
			return id + Notification.SEPARATOR + Uuid.getV4();
		}
		static decodeUidToId(uid) {
			const id = uid.split(Notification.SEPARATOR);
			id.pop();
			return id.join(Notification.SEPARATOR);
		}
		setUid(id) {
			if (!main_core.Type.isStringFilled(id)) {
				throw new Error('NotificationManager: Cannot create a notification without an ID');
			}
			this.uid = Notification.encodeIdToUid(id);
		}
		getUid() {
			return this.uid;
		}
		getId() {
			return Notification.decodeUidToId(this.uid);
		}
		setCategory(category) {
			this.category = main_core.Type.isStringFilled(category) ? category : '';
		}
		getCategory() {
			return this.category;
		}
		setTitle(title) {
			this.title = main_core.Type.isStringFilled(title) ? title : '';
		}
		getTitle() {
			return this.title;
		}
		setText(text) {
			this.text = main_core.Type.isStringFilled(text) ? text : '';
		}
		getText() {
			return this.text;
		}
		setIcon(icon) {
			this.icon = main_core.Type.isStringFilled(icon) ? icon : '';
		}
		getIcon() {
			return this.icon;
		}
		setInputPlaceholderText(inputPlaceholderText) {
			if (main_core.Type.isString(inputPlaceholderText)) {
				this.inputPlaceholderText = inputPlaceholderText;
			}
		}
		getInputPlaceholderText() {
			return this.inputPlaceholderText;
		}
		createButtons(button1Text, button2Text) {
			if (this.getInputPlaceholderText()) {
				this.setButton1Text(main_core.Loc.getMessage('UI_NOTIFICATION_MANAGER_REPLY'));
				this.setButton2Text(main_core.Loc.getMessage('UI_NOTIFICATION_MANAGER_CLOSE'));
			} else {
				this.setButton1Text(button1Text);
				this.setButton2Text(button2Text);
			}
		}
		setButton1Text(button1Text) {
			if (main_core.Type.isStringFilled(button1Text)) {
				this.button1Text = button1Text;
			}
		}
		getButton1Text() {
			return this.button1Text;
		}
		setButton2Text(button2Text) {
			if (main_core.Type.isStringFilled(button2Text)) {
				this.button2Text = button2Text;
			}
		}
		getButton2Text() {
			return this.button2Text;
		}
	}

	class PushNotification extends Notification {
		setUid(id) {
			if (!main_core.Type.isStringFilled(id)) {
				throw new Error('NotificationManager: Cannot create a notification without an ID');
			}
			this.uid = id;
		}
	}

	class PullHandler {
		#notifier;
		constructor(notifier) {
			this.#notifier = notifier;
		}
		getModuleId() {
			return 'ui';
		}
		handleNotify(params) {
			const notification = params.notification;
			if (!notification) {
				throw new Error('NotificationManager: Incorrect notification format');
			}
			this.#notifier.sendNotification(new PushNotification(notification));
		}
	}

	class DesktopHelper {
		static isSupportedDesktopApp() {
			return DesktopHelper.isBitrixDesktop() && DesktopHelper.getApiVersion() >= 67;
		}
		static isBitrixDesktop() {
			return navigator.userAgent.toLowerCase().includes('bitrixdesktop');
		}
		static getApiVersion() {
			if (typeof BXDesktopSystem === 'undefined') {
				return 0;
			}
			return Number(BXDesktopSystem.GetProperty('versionParts')[3]);
		}
		static isMainTab() {
			if (typeof BXDesktopSystem === 'undefined') {
				return false;
			}
			return !main_core.Type.isUndefined(BX.desktop) && Boolean(BX.desktop.apiReady);
		}
		static isMac() {
			return main_core.Browser.isMac();
		}
		static isLinux() {
			return main_core.Browser.isLinux();
		}
		static isWindows() {
			return main_core.Browser.isWin() || !main_core.Browser.isMac() && !main_core.Browser.isLinux();
		}
		static isRunningOnAnyDevice() {
			return typeof BXIM !== 'undefined' && Boolean(BXIM?.desktopStatus);
		}
		static checkRunningOnThisDevice() {
			return new Promise(resolve => {
				const turnedOnCallback = () => {
					resolve(true);
				};
				const turnedOffCallback = () => {
					resolve(false);
				};
				BX.desktopUtils.runningCheck(turnedOnCallback, turnedOffCallback);
			});
		}
	}

	class BrowserHelper {
		static isSupportedBrowser() {
			return BrowserHelper.isChrome() || BrowserHelper.isFirefox() || BrowserHelper.isSafari();
		}
		static isNativeNotificationAllowed() {
			return window.Notification && window.Notification.permission && window.Notification.permission.toLowerCase() === 'granted';
		}
		static isSafari() {
			if (BrowserHelper.isChrome()) {
				return false;
			}
			if (!navigator.userAgent.toLowerCase().includes('safari')) {
				return false;
			}
			return !BrowserHelper.isSafariBased();
		}
		static isSafariBased() {
			if (!navigator.userAgent.toLowerCase().includes('applewebkit')) {
				return false;
			}
			return navigator.userAgent.toLowerCase().includes('yabrowser') || navigator.userAgent.toLowerCase().includes('yaapp_ios_browser') || navigator.userAgent.toLowerCase().includes('crios');
		}
		static isChrome() {
			return navigator.userAgent.toLowerCase().includes('chrome');
		}
		static isFirefox() {
			return navigator.userAgent.toLowerCase().includes('firefox');
		}
	}

	class NotificationEvent extends main_core_events.BaseEvent {
		static CLICK = 'click';
		static ACTION = 'action';
		static CLOSE = 'close';
		static getTypes() {
			return [NotificationEvent.CLICK, NotificationEvent.ACTION, NotificationEvent.CLOSE];
		}
		static isSupported(eventType) {
			return NotificationEvent.getTypes().includes(eventType);
		}
	}

	class NotificationAction {
		static BUTTON_1 = 'button_1';
		static BUTTON_2 = 'button_2';
		static USER_INPUT = 'user_input';
		static getTypes() {
			return [NotificationAction.BUTTON_1, NotificationAction.BUTTON_2, NotificationAction.USER_INPUT];
		}
		static isSupported(action) {
			return NotificationAction.getTypes().includes(action);
		}
	}

	class NotificationCloseReason {
		static CLOSED_BY_USER = 'closed_by_user';
		static EXPIRED = 'expired';
		static getTypes() {
			return [NotificationCloseReason.CLOSED_BY_USER, NotificationCloseReason.EXPIRED];
		}
		static isSupported(closeReason) {
			return NotificationCloseReason.getTypes().includes(closeReason);
		}
	}

	class BaseProvider extends main_core_events.EventEmitter {
		static NOTIFICATION_LIFETIME = 14_400_000;
		constructor(options = {}) {
			super();
			if (main_core.Type.isStringFilled(options.eventNamespace)) {
				this.setEventNamespace(options.eventNamespace);
			}
		}
		convertNotificationToNative(notification) {
			throw new Error('convertNotificationToNative() method must be implemented.');
		}
		sendNotification(nativeNotification) {
			throw new Error('sendNotification() method must be implemented.');
		}
		canSendNotification(notification) {
			return true;
		}
		notify(notification) {
			if (!this.canSendNotification(notification)) {
				return;
			}
			const nativeNotification = this.convertNotificationToNative(notification);
			this.sendNotification(nativeNotification);
		}
		notificationClick(uid = '') {
			const data = {
				id: Notification.decodeUidToId(uid)
			};
			this.emit(NotificationEvent.CLICK, new NotificationEvent({
				data
			}));
		}
		notificationAction(uid = '', action = '', userInput = null) {
			if (!NotificationAction.isSupported(action)) {
				console.warn(`NotificationManager: Unknown notification action "${action}".`);
			}
			const data = {
				id: Notification.decodeUidToId(uid),
				action
			};
			if (userInput) {
				data.userInput = userInput;
			}
			this.emit(NotificationEvent.ACTION, new NotificationEvent({
				data
			}));
		}
		notificationClose(uid = '', reason = '') {
			if (!NotificationCloseReason.isSupported(reason)) {
				console.warn(`NotificationManager: Unknown notification close reason "${reason}".`);
			}
			const data = {
				id: Notification.decodeUidToId(uid),
				reason
			};
			this.emit(NotificationEvent.CLOSE, new NotificationEvent({
				data
			}));
		}
	}

	class DesktopProvider extends BaseProvider {
		constructor(options = {}) {
			super(options);
			if (this.getEventNamespace()) {
				this.registerEvents();
			}
		}
		convertNotificationToNative(notification) {
			throw new Error('convertNotificationToNative() method must be implemented.');
		}
		canSendNotification(notification) {
			return DesktopHelper.isMainTab() || !(notification instanceof PushNotification);
		}
		sendNotification(notificationUid) {
			BXDesktopSystem.NotificationShow(notificationUid);
		}
		registerEvents() {
			main_core.Event.bind(window, 'BXNotificationClick', event => {
				this.onNotificationClick(event);
			});
			main_core.Event.bind(window, 'BXNotificationAction', event => {
				this.onNotificationAction(event);
			});
			main_core.Event.bind(window, 'BXNotificationDismissed', event => {
				this.onNotificationClose(event);
			});
		}
		onNotificationClick(event) {
			const [id] = event.detail;
			this.notificationClick(id);
		}
		onNotificationAction(event) {
			const [id, action, userInput] = event.detail;
			this.notificationAction(id, action, userInput);
		}
		onNotificationClose(event) {
			const [id, reason] = event.detail;
			this.notificationClose(id, reason);
		}
	}

	class MacProvider extends DesktopProvider {
		convertNotificationToNative(notification) {
			if (!main_core.Type.isStringFilled(notification.getId())) {
				throw new Error('NotificationManager: You cannot send a notification without an ID.');
			}
			const notificationUid = notification.getUid();
			BXDesktopSystem.NotificationCreate(notificationUid);
			if (main_core.Type.isStringFilled(notification.getTitle())) {
				BXDesktopSystem.NotificationAddText(notificationUid, notification.getTitle());
			}
			if (main_core.Type.isStringFilled(notification.getText())) {
				BXDesktopSystem.NotificationAddText(notificationUid, notification.getText());
			}
			if (main_core.Type.isStringFilled(notification.getIcon())) {
				BXDesktopSystem.NotificationAddImage(notificationUid, notification.getIcon());
			}
			const inputPlaceholderText = notification.getInputPlaceholderText();
			if (main_core.Type.isStringFilled(inputPlaceholderText)) {
				BXDesktopSystem.NotificationAddInput(notificationUid, inputPlaceholderText, NotificationAction.USER_INPUT);
			}
			const button1Text = notification.getButton1Text();
			if (main_core.Type.isStringFilled(button1Text)) {
				BXDesktopSystem.NotificationAddAction(notificationUid, button1Text, NotificationAction.BUTTON_1);
			}
			if (main_core.Type.isStringFilled(notification.getButton2Text())) {
				BXDesktopSystem.NotificationAddAction(notificationUid, main_core.Loc.getMessage('UI_NOTIFICATION_MANAGER_CLOSE') ?? '', NotificationAction.BUTTON_2);
			}
			BXDesktopSystem.NotificationSetExpiration(notificationUid, BaseProvider.NOTIFICATION_LIFETIME);
			return notificationUid;
		}
		addTextToNotification(notificationUid, text) {
			if (text.trim() === '') {
				return;
			}
			const languageSafeRowLength = 44;
			if (text.length <= languageSafeRowLength) {
				BXDesktopSystem.NotificationAddText(notificationUid, text);
				return;
			}
			const space = ' ';
			let firstRow = '';
			const words = text.split(space);
			while (words.length > 0) {
				if (firstRow.length + words[0].length + 1 > languageSafeRowLength) {
					break;
				}
				firstRow += words.shift() + space;
			}
			BXDesktopSystem.NotificationAddText(notificationUid, firstRow);
			const secondRow = words.join(space);
			if (secondRow !== '') {
				BXDesktopSystem.NotificationAddText(notificationUid, secondRow);
			}
		}
	}

	class WindowsProvider extends DesktopProvider {
		convertNotificationToNative(notification) {
			if (!main_core.Type.isStringFilled(notification.getId())) {
				throw new Error('NotificationManager: You cannot send a notification without an ID.');
			}
			const notificationUid = notification.getUid();
			BXDesktopSystem.NotificationCreate(notificationUid);
			if (main_core.Type.isStringFilled(notification.getTitle())) {
				BXDesktopSystem.NotificationAddText(notificationUid, notification.getTitle());
			}
			if (main_core.Type.isStringFilled(notification.getText())) {
				BXDesktopSystem.NotificationAddText(notificationUid, notification.getText());
			}
			if (main_core.Type.isStringFilled(notification.getIcon())) {
				BXDesktopSystem.NotificationAddImage(notificationUid, notification.getIcon());
			}
			const inputPlaceholderText = notification.getInputPlaceholderText();
			if (main_core.Type.isStringFilled(inputPlaceholderText)) {
				BXDesktopSystem.NotificationAddInput(notificationUid, inputPlaceholderText, NotificationAction.USER_INPUT);
			}
			const button1Text = notification.getButton1Text();
			if (main_core.Type.isStringFilled(button1Text)) {
				BXDesktopSystem.NotificationAddAction(notificationUid, button1Text, NotificationAction.BUTTON_1);
			}
			const button2Text = notification.getButton2Text();
			if (main_core.Type.isStringFilled(button2Text)) {
				BXDesktopSystem.NotificationAddAction(notificationUid, button2Text, NotificationAction.BUTTON_2);
			}
			BXDesktopSystem.NotificationSetExpiration(notificationUid, BaseProvider.NOTIFICATION_LIFETIME);
			return notificationUid;
		}
	}

	class LinuxProvider extends DesktopProvider {
		convertNotificationToNative(notification) {
			if (!main_core.Type.isStringFilled(notification.getId())) {
				throw new Error('NotificationManager: You cannot send a notification without an ID.');
			}
			const notificationUid = notification.getUid();
			BXDesktopSystem.NotificationCreate(notificationUid);
			if (main_core.Type.isStringFilled(notification.getTitle())) {
				BXDesktopSystem.NotificationAddText(notificationUid, notification.getTitle());
			}
			if (main_core.Type.isStringFilled(notification.getText())) {
				BXDesktopSystem.NotificationAddText(notificationUid, notification.getText());
			}
			if (main_core.Type.isStringFilled(notification.getIcon())) {
				BXDesktopSystem.NotificationAddImage(notificationUid, notification.getIcon());
			}
			const inputPlaceholderText = notification.getInputPlaceholderText();
			if (main_core.Type.isStringFilled(inputPlaceholderText)) {
				BXDesktopSystem.NotificationAddInput(notificationUid, inputPlaceholderText, NotificationAction.USER_INPUT);
			}
			const button1Text = notification.getButton1Text();
			if (main_core.Type.isStringFilled(button1Text)) {
				BXDesktopSystem.NotificationAddAction(notificationUid, button1Text, NotificationAction.BUTTON_1);
			}
			const button2Text = notification.getButton2Text();
			if (main_core.Type.isStringFilled(button2Text)) {
				BXDesktopSystem.NotificationAddAction(notificationUid, button2Text, NotificationAction.BUTTON_2);
			}
			BXDesktopSystem.NotificationSetExpiration(notificationUid, BaseProvider.NOTIFICATION_LIFETIME);
			return notificationUid;
		}
	}

	class BrowserProvider extends BaseProvider {
		convertNotificationToNative(notification) {
			const notificationOptions = {
				title: notification.getTitle(),
				options: {
					body: '',
					tag: notification.getUid(),
					renotify: true
				},
				onclick: event => {
					event.preventDefault();
					window.focus();
					this.notificationClick(notification.getUid());
				}
			};
			if (main_core.Type.isStringFilled(notification.getIcon())) {
				notificationOptions.options.icon = notification.getIcon();
			}
			if (main_core.Type.isStringFilled(notification.getText())) {
				notificationOptions.options.body = notification.getText();
			}
			return notificationOptions;
		}
		sendNotification(notificationOptions) {
			if (!DesktopHelper.isRunningOnAnyDevice()) {
				return;
			}
			DesktopHelper.checkRunningOnThisDevice().then(isRunningOnThisDevice => {
				if (isRunningOnThisDevice) {
					return;
				}
				const notification = new window.Notification(notificationOptions.title, notificationOptions.options);
				notification.onclick = notificationOptions.onclick;
			}).catch(error => {
				console.warn('NotificationManager: cannot show a native browser notification.', error);
			});
		}
	}

	class BrowserNotificationAction extends ui_notification.Action {
		static BASE_BUTTON_CLASS = 'ui-notification-manager-browser-button';
		static TYPE_ACCEPT = 'accept';
		buttonClass = '';
		constructor(balloon, options) {
			super(balloon, options);
			this.setButtonClass(options.buttonType);
		}
		getContainer() {
			if (this.container !== null) {
				return this.container;
			}
			const buttonOptions = {
				text: this.getTitle() ?? ''
			};
			const click = this.events.click;
			if (main_core.Type.isFunction(click)) {
				buttonOptions.onclick = (button, event) => {
					event.stopPropagation();
					click(event);
				};
			}
			const button = new ui_buttons.Button(buttonOptions);
			button.removeClass('ui-btn');
			button.addClass(BrowserNotificationAction.BASE_BUTTON_CLASS);
			button.addClass(this.getButtonClass());
			this.container = button.getContainer();
			return this.container;
		}
		static getButtonTypes() {
			return [BrowserNotificationAction.TYPE_ACCEPT];
		}
		static isSupportedButtonType(buttonType) {
			return main_core.Type.isString(buttonType) && BrowserNotificationAction.getButtonTypes().includes(buttonType);
		}
		setButtonClass(buttonType) {
			this.buttonClass = BrowserNotificationAction.isSupportedButtonType(buttonType) ? `${BrowserNotificationAction.BASE_BUTTON_CLASS}-${buttonType}` : '';
		}
		getButtonClass() {
			return this.buttonClass;
		}
	}

	class BrowserNotification extends ui_notification.Balloon {
		static KEY_CODE = {
			ENTER: 13,
			ESC: 27
		};
		userInputContainerNode = null;
		userInputNode = null;
		replyToggleButton = null;
		showUserInput = false;
		getNotificationData() {
			return this.getData();
		}
		setActions(actions) {
			this.actions = [];
			if (main_core.Type.isArray(actions)) {
				actions.forEach(action => {
					this.actions.push(new BrowserNotificationAction(this, action));
				});
			}
		}
		getContainer() {
			if (this.container !== null) {
				return this.container;
			}
			const onMouseEnter = () => this.handleMouseEnter();
			const onMouseLeave = () => this.handleMouseLeave();
			this.container = main_core.Tag.render`
			<div
				class="ui-notification-manager-browser-balloon"
				onmouseenter="${onMouseEnter}"
				onmouseleave="${onMouseLeave}"
			>
				${this.render()}
			</div>
		`;
			return this.container;
		}
		render() {
			this.animationClassName = 'ui-notification-manager-browser-balloon-animate';
			const width = this.getWidth();
			const contentWidth = main_core.Type.isNumber(width) ? `${width}px` : width;
			return main_core.Tag.render`
			<div
				class="ui-notification-manager-browser-content"
				style="width: ${contentWidth}"
			>
				<div
					class="ui-notification-manager-browser-message"
					onclick="${this.handleContentClick.bind(this)}"
					oncontextmenu="${this.handleContextClick.bind(this)}"
				>
					${this.getIconNode()}
					<div class="ui-notification-manager-browser-column">
						${this.getTitleNode()}
						${this.getTextNode()}
						${this.getUserInputContainerNode()}
						${this.getActionsNode()}
					</div>
				</div>
				${this.getCloseButtonNode()}
			</div>
		`;
		}
		getTitleNode() {
			if (!main_core.Type.isStringFilled(this.getNotificationData().title)) {
				return '';
			}
			return main_core.Dom.create({
				tag: 'div',
				attrs: {
					className: 'ui-notification-manager-browser-title'
				},
				text: this.getNotificationData().title
			});
		}
		getTextNode() {
			if (!main_core.Type.isStringFilled(this.getNotificationData().text)) {
				return '';
			}
			return main_core.Dom.create({
				tag: 'div',
				attrs: {
					className: 'ui-notification-manager-browser-text'
				},
				text: this.getNotificationData().text
			});
		}
		getIconNode() {
			if (!main_core.Type.isStringFilled(this.getNotificationData().icon)) {
				return '';
			}
			return main_core.Dom.create({
				tag: 'div',
				children: [main_core.Dom.create({
					tag: 'img',
					style: {
						height: '44px',
						width: '44px'
					},
					attrs: {
						className: 'ui-notification-manager-browser-icon',
						src: this.getNotificationData().icon
					}
				})]
			});
		}
		getActionsNode() {
			const actions = this.getActions().map(action => action.getContainer());
			if (!main_core.Type.isArrayFilled(actions)) {
				return '';
			}
			return main_core.Tag.render`
			<div class="ui-notification-manager-browser-actions">
				${actions}
			</div>
		`;
		}
		getUserInputContainerNode() {
			const {
				inputPlaceholderText
			} = this.getNotificationData();
			if (!main_core.Type.isString(inputPlaceholderText)) {
				return '';
			}
			const onInputReplyClick = event => event.stopPropagation();
			const id = main_core.Text.encode(this.getId());
			const placeholderText = main_core.Text.encode(inputPlaceholderText);
			const {
				root,
				toggle,
				row,
				input
			} = main_core.Tag.render`
			<div class="ui-notification-manager-browser-actions">
				<div class="ui-notification-manager-browser-column ui-notification-manager-browser-column-wide">
					<div class="ui-notification-manager-browser-row">
						<button
							class="ui-notification-manager-browser-button"
							id="ui-notification-manager-browser-reply-toggle-${id}"
							ref="toggle"
							onclick="${this.toggleUserInputContainerNode.bind(this)}"
						>
							<span class="ui-btn-text">${main_core.Loc.getMessage('UI_NOTIFICATION_MANAGER_REPLY')}</span>
						</button>
					</div>
					<div
						class="ui-notification-manager-browser-row ui-notification-manager-browser-row-reply"
						id="ui-notification-manager-browser-reply-container-${id}"
						ref="row"
					>
						<div class="ui-notification-manager-browser-reply-wrapper">
							<input
								type="text"
								class="ui-notification-manager-browser-input-reply"
								placeholder="${placeholderText}"
								id="ui-notification-manager-browser-reply-${id}"
								ref="input"
								onkeyup="${this.handleUserInputEnter.bind(this)}"
								onclick="${onInputReplyClick}"
								disabled
							>
						</div>
						<div
							class="ui-notification-manager-browser-button-reply"
							onclick="${this.handleUserInputClick.bind(this)}"
						/>
					</div>
				</div>
			</div>
		`;
			this.replyToggleButton = toggle;
			this.userInputContainerNode = row;
			this.userInputNode = input;
			this.showUserInput = false;
			return root;
		}
		toggleUserInputContainerNode(event) {
			event.stopPropagation();
			const replyToggleButton = this.replyToggleButton;
			const userInputContainerNode = this.userInputContainerNode;
			const userInputNode = this.userInputNode;
			this.showUserInput = !this.showUserInput;
			if (this.showUserInput) {
				this.setAutoHide(false);
				this.deactivateAutoHide();
				main_core.Dom.style(replyToggleButton, 'display', 'none');
				main_core.Dom.addClass(userInputContainerNode, 'ui-notification-manager-browser-row-reply-animate');
				userInputNode.disabled = false;
				userInputNode.focus();
			} else {
				this.setAutoHide(true);
				this.activateAutoHide();
				main_core.Dom.style(replyToggleButton, 'display', 'block');
				main_core.Dom.removeClass(userInputContainerNode, 'ui-notification-manager-browser-row-reply-animate');
				userInputNode.disabled = true;
			}
		}
		getCloseButtonNode() {
			if (!this.isCloseButtonVisible()) {
				return '';
			}
			return main_core.Tag.render`
			<div
				class="ui-notification-manager-browser-button-close"
				onclick="${this.handleCloseBtnClick.bind(this)}"
			/>
		`;
		}
		handleCloseBtnClick(event) {
			event?.stopPropagation();
			const {
				closedByUserHandler
			} = this.getNotificationData();
			if (main_core.Type.isFunction(closedByUserHandler)) {
				closedByUserHandler();
			}
			super.handleCloseBtnClick();
		}
		handleContentClick() {
			const {
				clickHandler
			} = this.getNotificationData();
			if (main_core.Type.isFunction(clickHandler)) {
				clickHandler();
			}
			this.close();
		}
		handleContextClick(event) {
			event.preventDefault();
			const {
				contextClickHandler
			} = this.getNotificationData();
			if (main_core.Type.isFunction(contextClickHandler)) {
				contextClickHandler();
			}
		}
		handleUserInputEnter(event) {
			const {
				userInputHandler,
				closedByUserHandler
			} = this.getNotificationData();
			if (!main_core.Type.isFunction(userInputHandler)) {
				return;
			}
			const userInput = event.target.value;
			if (event.keyCode === BrowserNotification.KEY_CODE.ENTER && userInput !== '') {
				userInputHandler(userInput);
				this.close();
				return;
			}
			if (event.keyCode === BrowserNotification.KEY_CODE.ESC && userInput === '') {
				if (main_core.Type.isFunction(closedByUserHandler)) {
					closedByUserHandler();
				}
				this.close();
			}
		}
		handleUserInputClick(event) {
			event.stopPropagation();
			const {
				userInputHandler
			} = this.getNotificationData();
			if (!main_core.Type.isFunction(userInputHandler)) {
				return;
			}
			const userInput = this.userInputNode.value;
			if (userInput !== '') {
				userInputHandler(userInput);
				this.close();
			}
		}
	}

	class BrowserPageProvider extends BaseProvider {
		static BROADCAST_CHANNEL = 'ui-notification-manager-channel';
		static MESSAGE_TYPE = {
			closeNotification: 'close-notification',
			closeAllNotifications: 'close-all-notifications'
		};
		static autoHideDelay = 6000;
		broadcastChannel = null;
		constructor(options = {}) {
			super(options);
			this.setBroadcast();
		}
		setBroadcast() {
			this.broadcastChannel = new BroadcastChannel(BrowserPageProvider.BROADCAST_CHANNEL);
			this.broadcastChannel.onmessage = event => this.handleMessageEvent(event);
			this.postMessageToBroadcast(BrowserPageProvider.MESSAGE_TYPE.closeAllNotifications);
		}
		convertNotificationToNative(notification) {
			if (!main_core.Type.isStringFilled(notification.getId())) {
				throw new Error('NotificationManager: You cannot send a notification without an ID.');
			}
			const closedByUserHandler = () => {
				this.notificationClose(notification.getUid(), NotificationCloseReason.CLOSED_BY_USER);
			};
			const clickHandler = () => {
				this.notificationClick(notification.getUid());
			};
			const contextClickHandler = () => {
				this.closeAllNotifications();
			};
			const userInputHandler = userInput => {
				this.notificationAction(notification.getUid(), NotificationAction.BUTTON_1, userInput);
			};
			const balloonOptions = {
				id: notification.getUid(),
				category: notification.getCategory(),
				type: BrowserNotification,
				data: {
					title: notification.getTitle(),
					text: notification.getText(),
					icon: notification.getIcon(),
					closedByUserHandler,
					clickHandler,
					contextClickHandler,
					userInputHandler
				},
				actions: [],
				width: 380,
				position: 'top-right',
				autoHideDelay: BrowserPageProvider.autoHideDelay,
				events: {
					onClose: event => {
						this.onBalloonClose(event);
					}
				}
			};
			if (notification.getInputPlaceholderText()) {
				balloonOptions.data.inputPlaceholderText = notification.getInputPlaceholderText();
				return balloonOptions;
			}
			const showButton1 = main_core.Type.isStringFilled(notification.getButton1Text());
			const showButton2 = main_core.Type.isStringFilled(notification.getButton2Text());
			if (showButton1) {
				const action1Options = {
					id: NotificationAction.BUTTON_1,
					title: notification.getButton1Text(),
					events: {
						click: (event, balloon, action) => {
							this.onNotificationAction(event, balloon, action, notification.getUid());
						}
					}
				};
				if (showButton2) {
					action1Options.buttonType = BrowserNotificationAction.TYPE_ACCEPT;
				}
				balloonOptions.actions.push(action1Options);
			}
			if (showButton2) {
				const action2Options = {
					id: NotificationAction.BUTTON_2,
					title: notification.getButton2Text(),
					events: {
						click: (event, balloon, action) => {
							this.onNotificationAction(event, balloon, action, notification.getUid());
						}
					}
				};
				balloonOptions.actions.push(action2Options);
			}
			return balloonOptions;
		}
		onBalloonClose(event) {
			const id = event.getBalloon()?.id;
			this.postMessageToBroadcast(BrowserPageProvider.MESSAGE_TYPE.closeNotification, id);
		}
		postMessageToBroadcast(action, uid = '') {
			if (action === BrowserPageProvider.MESSAGE_TYPE.closeNotification && !uid) {
				return;
			}
			const message = {
				action,
				...(uid ? {
					uid
				} : {})
			};
			this.broadcastChannel?.postMessage(message);
		}
		handleMessageEvent(event) {
			if (event.data.action === BrowserPageProvider.MESSAGE_TYPE.closeNotification) {
				const uid = event.data.uid ?? '';
				const id = Notification.decodeUidToId(uid);
				const balloon = this.findBalloonById(id);
				if (balloon === null) {
					return;
				}
				this.closeNotification(balloon);
			} else if (event.data.action === BrowserPageProvider.MESSAGE_TYPE.closeAllNotifications) {
				this.closeAllNotifications();
			}
		}
		findBalloonById(id) {
			const uid = Object.keys(ui_notification.Center.balloons).find(balloonUid => Notification.decodeUidToId(balloonUid) === id);
			return uid ? ui_notification.Center.balloons[uid] : null;
		}
		closeNotification(balloon) {
			this.notificationClose(balloon.id, NotificationCloseReason.CLOSED_BY_USER);
			balloon.close();
		}
		closeAllNotifications() {
			ui_notification.Center.getDefaultStack()?.clear();
		}
		sendNotification(notification) {
			ui_notification.Center.notify(notification);
		}
		onNotificationAction(event, balloon, action, uid = balloon.id) {
			balloon.close();
			this.notificationAction(uid, action.id);
		}
	}

	class Notifier {
		static EVENT_NAMESPACE = 'BX.UI.NotificationManager';
		static PROVIDER_OPTIONS = {
			eventNamespace: Notifier.EVENT_NAMESPACE
		};
		provider;
		browserProvider = null;
		desktopProvider = null;
		#subscriptions = [];
		constructor() {
			this.provider = this.createProvider();
			BX.PULL?.subscribe(new PullHandler(this));
		}
		createProvider() {
			if (DesktopHelper.isSupportedDesktopApp() && DesktopHelper.isMac() && DesktopHelper.getApiVersion() >= 73) {
				return new MacProvider(Notifier.PROVIDER_OPTIONS);
			}
			if (DesktopHelper.isSupportedDesktopApp() && DesktopHelper.isWindows()) {
				return new WindowsProvider(Notifier.PROVIDER_OPTIONS);
			}
			if (DesktopHelper.isSupportedDesktopApp() && DesktopHelper.isLinux()) {
				return new LinuxProvider(Notifier.PROVIDER_OPTIONS);
			}
			if (BrowserHelper.isSupportedBrowser() && BrowserHelper.isNativeNotificationAllowed()) {
				return new BrowserProvider(Notifier.PROVIDER_OPTIONS);
			}
			return this.#getBrowserPageProvider();
		}
		notify(notificationOptions) {
			const notification = new Notification(notificationOptions);
			this.sendNotification(notification);
		}
		sendNotification(notification) {
			this.provider.notify(notification);
		}
		notifyViaBrowserProvider(notificationOptions) {
			const notification = new Notification(notificationOptions);
			this.#getBrowserPageProvider().notify(notification);
		}
		notifyViaDesktopProvider(notificationOptions) {
			const provider = this.#getDesktopProvider();
			if (provider === null) {
				throw new Error('NotificationManager: unsupported environment for sending through a desktop provider.');
			}
			provider.notify(new Notification(notificationOptions));
		}
		subscribe(eventName, handler) {
			if (!NotificationEvent.isSupported(eventName)) {
				throw new Error(`NotificationManager: event "${eventName}" is not supported.`);
			}
			this.provider.subscribe(eventName, handler);
			if (this.provider !== this.#getBrowserPageProvider()) {
				this.#getBrowserPageProvider().subscribe(eventName, handler);
			}
			this.#subscriptions.push([eventName, handler]);
			this.desktopProvider?.subscribe(eventName, handler);
		}
		unsubscribe(eventName, handler) {
			this.#subscriptions = this.#subscriptions.filter(([name, subscribed]) => {
				return name !== eventName || subscribed !== handler;
			});
			this.provider.unsubscribe(eventName, handler);
			this.#getBrowserPageProvider().unsubscribe(eventName, handler);
			this.desktopProvider?.unsubscribe(eventName, handler);
		}
		#getDesktopProvider() {
			if (this.provider instanceof DesktopProvider) {
				return this.provider;
			}
			if (!this.desktopProvider) {
				this.desktopProvider = this.#createDesktopProvider();
				this.#subscriptions.forEach(([eventName, handler]) => {
					this.desktopProvider?.subscribe(eventName, handler);
				});
			}
			return this.desktopProvider;
		}
		#createDesktopProvider() {
			if (!DesktopHelper.isSupportedDesktopApp()) {
				return null;
			}
			if (DesktopHelper.isMac()) {
				return new MacProvider(Notifier.PROVIDER_OPTIONS);
			}
			if (DesktopHelper.isWindows()) {
				return new WindowsProvider(Notifier.PROVIDER_OPTIONS);
			}
			if (DesktopHelper.isLinux()) {
				return new LinuxProvider(Notifier.PROVIDER_OPTIONS);
			}
			return null;
		}
		#getBrowserPageProvider() {
			if (!this.browserProvider) {
				this.browserProvider = new BrowserPageProvider(Notifier.PROVIDER_OPTIONS);
			}
			return this.browserProvider;
		}
	}
	const notifier = new Notifier();

	exports.Notification = Notification;
	exports.Notifier = notifier;

})(this.BX.UI.NotificationManager = this.BX.UI.NotificationManager || {}, BX, BX, BX.Event, BX.UI.Notification, BX.UI);
//# sourceMappingURL=notification-manager.bundle.js.map
