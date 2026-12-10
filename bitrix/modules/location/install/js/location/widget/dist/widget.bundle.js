/* eslint-disable */
this.BX = this.BX || {};
this.BX.Location = this.BX.Location || {};
(function (exports, main_core, main_core_events, location_core, main_popup, ui_designTokens, location_google, location_source, ui_forms, location_widget) {
	'use strict';

	/**
	 * Contains
	 * */
	class State {
		static INITIAL = 'INITIAL';
		static DATA_INPUTTING = 'DATA_INPUTTING';
		static DATA_SELECTED = 'DATA_SELECTED';
		static DATA_SUPPOSED = 'DATA_SUPPOSED';
		static DATA_LOADING = 'DATA_LOADING';
		static DATA_LOADED = 'DATA_LOADED';
	}

	let AddressString$1 = class AddressString {
		#address;
		#element;
		#stringElement;
		#addressFormat;
		constructor(props) {
			if (!(props.addressFormat instanceof location_core.Format)) {
				throw new Error('addressFormat must be instance of Format');
			}
			this.#addressFormat = props.addressFormat;
		}
		set address(address) {
			this.#address = address;
			if (!this.#stringElement) {
				return;
			}
			this.#stringElement.innerHTML = this.#convertAddressToString(address);
			if (!address && !this.isHidden()) {
				this.hide();
			} else if (address && this.isHidden()) {
				this.show();
			}
		}
		#convertAddressToString(address) {
			let result = '';
			if (address) {
				result = location_core.AddressStringConverter.convertAddressToStringTemplate(address, this.#addressFormat.getTemplate(location_core.FormatTemplateType.DEFAULT), location_core.AddressStringConverter.CONTENT_TYPE_HTML, ', ', this.#addressFormat);
			}
			return result;
		}
		render(props) {
			this.#address = props.address;
			const addresStr = this.#convertAddressToString(this.#address);
			this.#stringElement = main_core.Tag.render`<div class="location-map-address-text">${addresStr}</div>`;
			this.#element = main_core.Tag.render`
			<div class="location-map-address-container">
				<div class="location-map-address-icon"></div>
				${this.#stringElement}
			</div>`;
			if (addresStr === '') {
				this.hide();
			}
			return this.#element;
		}
		show() {
			if (this.#element) {
				this.#element.style.display = 'block';
			}
		}
		hide() {
			if (this.#element) {
				this.#element.style.display = 'none';
			}
		}
		isHidden() {
			return !this.#element || this.#element.style.display === 'none';
		}
	};

	/**
	 * Popup window, which contains map
	 */
	class Popup extends main_popup.Popup {
		getBindElement() {
			return this.bindElement;
		}
		adjustPosition(bindOptions) {
			let isCustomPosition, isCustomPositionSuccess;
			if (this.bindOptions.position && this.bindOptions.position === 'right') {
				isCustomPosition = true;
				isCustomPositionSuccess = this.#adjustRightPosition();
			}
			if (!(isCustomPosition && isCustomPositionSuccess)) {
				super.adjustPosition(bindOptions);
			}
		}

		/**
		 * Adjust the popup in right position
		 * @returns {boolean} an indicator whether or not we have managed to adjust the popup successfully
		 */
		#adjustRightPosition() {
			const bindElRect = this.bindElement.getBoundingClientRect();
			const popupHeight = this.getPopupContainer().offsetHeight;
			const popupWidth = this.getPopupContainer().offsetWidth;

			/**
			 * Check if the popup fits in the viewport
			 */
			if (bindElRect.left + bindElRect.width + popupWidth > document.documentElement.clientWidth) {
				return false;
			}
			let angleOffsetY = popupHeight / 2;
			const left = bindElRect.left + bindElRect.width + 10;
			let top = window.pageYOffset + bindElRect.top + bindElRect.height / 2 - popupHeight / 2;
			if (top < window.pageYOffset) {
				angleOffsetY -= window.pageYOffset - top;
				top = window.pageYOffset;
			} else if (top > window.pageYOffset + document.body.clientHeight - popupHeight) {
				angleOffsetY += top - (window.pageYOffset + document.body.clientHeight - popupHeight);
				top = window.pageYOffset + document.body.clientHeight - popupHeight;
			}
			this.setAngle({
				position: 'left',
				offset: angleOffsetY
			});
			main_core.Dom.adjust(this.popupContainer, {
				style: {
					top: `${top}px`,
					left: `${left}px`,
					zIndex: this.getZindex()
				}
			});
			return true;
		}
	}

	class MapPopup extends main_core_events.EventEmitter {
		static #onChangedEvent = 'onChanged';
		static #onMouseOverEvent = 'onMouseOver';
		static #onMouseOutEvent = 'onMouseOut';
		static #onShowedEvent = 'onShow';
		static #onClosedEvent = 'onClose';
		#map;
		#mode;
		#address;
		#prevAddress;
		#popup;
		#addressString;
		#addressFormat;
		#gallery;
		#isMapRendered = false;
		#mapInnerContainer;
		#contentWrapper;
		#applyAddressElement;
		#applyAddressButtonElement;
		#addressApplyTextElement;
		#userLocationPoint;
		constructor(props) {
			super(props);
			this.setEventNamespace('BX.Location.Widget.MapPopup');
			if (!(props.map instanceof location_core.MapBase)) {
				BX.debug('map must be instance of Map');
			}
			this.#map = props.map;
			this.#map.onLocationChangedEventSubscribe(this.#onLocationChanged.bind(this));
			if (!(props.popup instanceof Popup)) {
				BX.debug('popup must be instance of Popup');
			}
			this.#popup = props.popup;
			if (!(props.addressFormat instanceof location_core.Format)) {
				BX.debug('addressFormat must be instance of Format');
			}
			this.#addressFormat = props.addressFormat;
			this.#addressString = new AddressString$1({
				addressFormat: this.#addressFormat
			});
			if (props.gallery) {
				this.#gallery = props.gallery;
			}
			this.#userLocationPoint = props.userLocationPoint;
		}
		#onLocationChanged(event) {
			const data = event.getData();
			const location = data.location;
			const address = location.toAddress();
			if (!this.#address) {
				this.#address = address;
				this.#addressString.address = address;
				this.emit(MapPopup.#onChangedEvent, {
					address
				});
			} else if (address.fieldCollection.isEqual(this.#address.fieldCollection, location_core.LocationType.ADDRESS_LINE_1)) {
				this.#address.latitude = address.latitude;
				this.#address.longitude = address.longitude;
				if (this.#address.location) {
					this.#address.location.latitude = address.latitude;
					this.#address.location.longitude = address.longitude;
				}
				this.emit(MapPopup.#onChangedEvent, {
					address: this.#address
				});
				this.#hideApplyAddress();
			} else {
				this.#addressString.address = address;
				this.#prevAddress = address;
				main_core.Dom.adjust(this.#addressApplyTextElement, {
					text: this.#getAddressAsText(this.#prevAddress)
				});
				this.#showApplyAddress();
			}
			if (this.#gallery) {
				this.#gallery.location = location;
			}
		}
		render(props) {
			this.#address = props.address;
			this.#mode = props.mode;
			this.#isMapRendered = false;
			this.#mapInnerContainer = main_core.Tag.render`<div class="location-map-inner"></div>`;
			this.#createApplyAddressElement();
			this.#renderPopup(props.bindElement, this.#mapInnerContainer);
		}
		#renderPopup(bindElement, mapInnerContainer) {
			let gallery = '';
			if (this.#gallery) {
				gallery = this.#gallery.render();
			}
			const thirdPartyWarningNode = main_core.Tag.render`
			<div class="location-map-address-third-party-warning">
				${main_core.Loc.getMessage('LOCATION_WIDGET_THIRD_PARTY_WARNING')}
			</div>
		`;
			this.#contentWrapper = main_core.Tag.render`
			<div class="location-map-wrapper">
				<div class="location-map-container">
					${mapInnerContainer}
					${gallery}
				</div>
				${this.#mode === location_core.ControlMode.edit ? this.#addressString.render({
			address: this.#address
		}) : ''}
				${thirdPartyWarningNode}
				${this.#mode === location_core.ControlMode.edit ? this.#applyAddressElement : ''}
			</div>
		`;
			main_core.Event.bind(this.#contentWrapper, 'click', e => e.stopPropagation());
			main_core.Event.bind(this.#contentWrapper, 'mouseover', e => this.emit(MapPopup.#onMouseOverEvent, e));
			main_core.Event.bind(this.#contentWrapper, 'mouseout', e => this.emit(MapPopup.#onMouseOutEvent, e));
			this.bindElement = bindElement;
			this.#popup.setContent(this.#contentWrapper);
			this.#hideApplyAddress();
		}
		#createApplyAddressElement() {
			this.#applyAddressButtonElement = main_core.Tag.render`
			<button @click="handleApplyClick" type="button" class="location-map-address-apply-btn">
				${main_core.Loc.getMessage('LOCATION_WIDGET_AUI_ADDRESS_APPLY')}
			</button>
		`;
			main_core.Event.bind(this.#applyAddressButtonElement, 'click', this.#onApplyAddressClick.bind(this));
			this.#addressApplyTextElement = main_core.Tag.render`
			<div class="location-map-address-changed-text">
				${this.#getAddressAsText(this.#address)}
			</div>
		`;
			this.#applyAddressElement = main_core.Tag.render`
			<div class="location-map-address-changed">
				<div class="location-map-address-changed-inner">
				<div class="location-map-address-changed-title">
					${main_core.Loc.getMessage('LOCATION_WIDGET_AUI_ADDRESS_CHANGED_NEW_ADDRESS')}
				</div>
				${this.#addressApplyTextElement}
				</div>
				${this.#applyAddressButtonElement}
			</div>	
		`;
		}
		#onApplyAddressClick() {
			this.#address = this.#prevAddress;
			this.#addressString.address = this.#prevAddress;
			this.#hideApplyAddress();
			this.emit(MapPopup.#onChangedEvent, {
				address: this.#prevAddress
			});
		}
		get bindElement() {
			return this.#popup.getBindElement();
		}
		set bindElement(bindElement) {
			if (main_core.Type.isDomNode(bindElement)) {
				this.#popup.setBindElement(bindElement);
			} else {
				BX.debug('bindElement must be type of dom node');
			}
		}
		set address(address) {
			this.#address = address;
			this.#addressString.address = address;
			this.#convertAddressToLocation(address).then(location => {
				this.#setLocationInternal(location);
			});
		}
		#extractLatLon(address) {
			let result = null;
			let lat = null;
			let lon = null;
			if (address.latitude && address.longitude) {
				lat = address.latitude;
				lon = address.longitude;
			} else if (address.location && address.location.latitude && address.location.longitude) {
				lat = address.location.latitude;
				lon = address.location.longitude;
			}
			if (lat && lat !== '0' && lon && lon !== '0') {
				result = [lat, lon];
			}
			return result;
		}
		#convertAddressToLocation(address, useUserLocation = false) {
			return new Promise(resolve => {
				if (useUserLocation) {
					resolve(this.#userLocationPoint && this.#mode !== location_core.ControlMode.view ? new location_core.Location({
						latitude: this.#userLocationPoint.latitude,
						longitude: this.#userLocationPoint.longitude
					}) : null);
					return;
				}
				if (address) {
					const latLon = this.#extractLatLon(address);
					if (latLon) {
						resolve(new location_core.Location({
							latitude: latLon[0],
							longitude: latLon[1],
							type: address.getType()
						}));
						return;
					}
				}
				resolve(null);
			});
		}
		#setLocationInternal(location) {
			if (this.#map) {
				this.#map.location = location;
			}
			if (this.#gallery) {
				this.#gallery.location = location;
			}
		}
		set mode(mode) {
			this.#mode = mode;
			this.#map.mode = mode;
		}
		#renderMap({
			location
		}) {
			return this.#map.render({
				mapContainer: this.#mapInnerContainer,
				location,
				mode: this.#mode
			});
		}
		#hideApplyAddress() {
			main_core.Dom.style(this.#applyAddressElement, {
				display: 'none'
			});
		}
		#showApplyAddress() {
			main_core.Dom.style(this.#applyAddressElement, {
				display: 'flex'
			});
		}
		#getAddressAsText(address) {
			if (!address) {
				return '';
			}
			return address.toString(this.#addressFormat, location_core.AddressStringConverter.STRATEGY_TYPE_TEMPLATE_COMMA, location_core.AddressStringConverter.CONTENT_TYPE_TEXT);
		}
		show(useUserLocation = false) {
			this.#convertAddressToLocation(this.#address, useUserLocation).then(location => {
				if (!location) {
					return;
				}
				this.#popup.show();
				if (this.#isMapRendered) {
					this.#map.location = location;
					if (this.#gallery) {
						this.#gallery.location = location;
					}
					this.emit(MapPopup.#onShowedEvent);
					this.#map.onMapShow();
				} else {
					this.#renderMap({
						location
					}).then(() => {
						if (this.#gallery) {
							this.#gallery.location = location;
						}
						this.emit(MapPopup.#onShowedEvent);
						this.#map.onMapShow();
					});
					this.#isMapRendered = true;
				}
			});
		}
		isShown() {
			return this.#popup.isShown();
		}
		close() {
			this.#popup.close();
			this.#hideApplyAddress();
			this.emit(MapPopup.#onClosedEvent);
		}
		onChangedEventSubscribe(listener) {
			this.subscribe(MapPopup.#onChangedEvent, listener);
		}
		onMouseOverSubscribe(listener) {
			this.subscribe(MapPopup.#onMouseOverEvent, listener);
		}
		onMouseOutSubscribe(listener) {
			this.subscribe(MapPopup.#onMouseOutEvent, listener);
		}
		subscribeOnShowedEvent(listener) {
			this.subscribe(MapPopup.#onShowedEvent, listener);
		}
		subscribeOnClosedEvent(listener) {
			this.subscribe(MapPopup.#onClosedEvent, listener);
		}
		destroy() {
			this.#map = null;
			this.#gallery = null;
			this.#addressString = null;
			this.#popup.destroy();
			this.#popup = null;
			main_core.Dom.remove(this.#contentWrapper);
			this.#contentWrapper = null;
			main_core.Event.unbindAll(this);
		}
	}

	/**
	 * Base class for the address widget feature
	 */
	class BaseFeature {
		_saveResourceStrategy = false;
		constructor(props) {
			this._saveResourceStrategy = props.saveResourceStrategy;
		}
		render(props) {
			throw new location_core.MethodNotImplemented('Method render must be implemented');
		}
		setAddressWidget(addressWidget) {
			throw new location_core.MethodNotImplemented('Method render must be implemented');
		}
		setAddress(address) {
			throw new location_core.MethodNotImplemented('Method set address must be implemented');
		}
		setMode(mode) {}
		destroy() {}
		resetView() {}
	}

	/**
	 * Props for the address widget constructor
	 */

	/**
	 * Props for the address widget render method
	 */

	/**
	 * Address widget
	 */
	class Address extends main_core_events.EventEmitter {
		/* If address was changed by user */
		static onAddressChangedEvent = 'onAddressChanged';
		/* If state of the widget was changed */
		static onStateChangedEvent = 'onStateChanged';
		/* Any feature-related events */
		static onFeatureEvent = 'onFeatureEvent';
		#mode;
		#state;
		#address;
		#addressFormat;
		#languageId;
		#features = [];
		#inputNode;
		#controlWrapper;
		#destroyed = false;
		#isAddressChangedByFeature = false;
		#isInputNodeValueUpdated = false;

		/**
		 * Constructor
		 * @param {AddressConstructorProps} props
		 */
		constructor(props) {
			super();
			this.setEventNamespace('BX.Location.Widget.Address');
			if (!(props.addressFormat instanceof location_core.Format)) {
				BX.debug('addressFormat must be instance of Format');
			}
			this.#addressFormat = props.addressFormat;
			if (props.address && !(props.address instanceof location_core.Address)) {
				BX.debug('address must be instance of Address');
			}
			this.#address = props.address || null;
			if (!location_core.ControlMode.isValid(props.mode)) {
				BX.debug('mode must be valid ControlMode');
			}
			this.#mode = props.mode;
			if (!main_core.Type.isString(props.languageId)) {
				throw new TypeError('props.languageId must be type of string');
			}
			this.#languageId = props.languageId;
			if (props.features) {
				if (!main_core.Type.isArray(props.features)) {
					throw new TypeError('features must be an array');
				}
				props.features.forEach(feature => {
					this.#addFeature(feature);
				});
			}
			this.#state = State.INITIAL;
		}

		/**
		 * @param {AddressEntity} address
		 * @param {BaseFeature} sourceFeature
		 * @param {Array} excludeFeatures
		 * @param {Object} options
		 * @internal
		 */
		setAddressByFeature(address, sourceFeature, excludeFeatures = [], options = {}) {
			const addressId = this.#address ? this.#address.id : 0;
			if (address && !address.getFieldValue(location_core.AddressType.ADDRESS_LINE_1) && this.#addressFormat.isTemplateExists(location_core.FormatTemplateType.ADDRESS_LINE_1)) {
				address.setFieldValue(location_core.AddressType.ADDRESS_LINE_1, location_core.AddressStringConverter.convertAddressToStringTemplate(address, this.#addressFormat.getTemplate(location_core.FormatTemplateType.ADDRESS_LINE_1), location_core.AddressStringConverter.CONTENT_TYPE_TEXT, null, this.#addressFormat));
			}
			this.#address = address;
			const storeAsLastAddress = options.hasOwnProperty('storeAsLastAddress') ? options.storeAsLastAddress : true;
			if (storeAsLastAddress) {
				this.#storeAsLastAddress();
			}
			if (this.#address && addressId > 0) {
				this.#address.id = addressId;
			}
			this.#isAddressChangedByFeature = true;
			this.#setInputValue(address);
			this.#executeFeatureMethod('setAddress', [address], sourceFeature, excludeFeatures);
			if (this.#state !== State.DATA_INPUTTING) {
				this.#emitOnAddressChanged();
			}
		}
		emitFeatureEvent(featureEvent) {
			this.emit(Address.onFeatureEvent, featureEvent);
		}

		/**
		 * Add feature to the widget
		 * @param {BaseFeature} feature
		 */
		#addFeature(feature) {
			if (!(feature instanceof BaseFeature)) {
				BX.debug('feature must be instance of BaseFeature');
			}
			feature.setAddressWidget(this);
			this.#features.push(feature);
		}
		get features() {
			return this.#features;
		}
		#executeFeatureMethod(method, params = [], sourceFeature = null, excludeFeatures = []) {
			let result;
			for (const feature of this.#features) {
				let isExcluded = false;
				for (const excludeFeature of excludeFeatures) {
					if (feature instanceof excludeFeature) {
						isExcluded = true;
						break;
					}
				}
				if (!isExcluded && feature !== sourceFeature) {
					result = feature[method].apply(feature, params);
				}
			}
			return result;
		}
		#emitOnAddressChanged() {
			this.emit(Address.onAddressChangedEvent, {
				address: this.#address
			});
		}

		// eslint-disable-next-line no-unused-vars
		#onInputFocus(e) {
			const value = this.#inputNode.value;
			if (value.length > 0) {
				BX.setCaretPosition(this.#inputNode, value.length);
			}
		}
		#convertAddressToString(address, templateType) {
			let result = '';
			if (address) {
				if (!this.#addressFormat.isTemplateExists(templateType)) {
					console.error(`Address format "${this.#addressFormat.code}" does not have a template "${templateType}"`);
					return '';
				}
				result = location_core.AddressStringConverter.convertAddressToStringTemplate(address, this.#addressFormat.getTemplate(templateType), location_core.AddressStringConverter.CONTENT_TYPE_TEXT, ', ', this.#addressFormat);
			}
			return result;
		}
		#setInputValue(address) {
			if (this.#inputNode) {
				const shortAddressString = this.#convertAddressToString(address, location_core.FormatTemplateType.AUTOCOMPLETE);
				const fullAddressString = this.#convertAddressToString(address, location_core.FormatTemplateType.DEFAULT);
				this.#inputNode.value = shortAddressString.trim() !== '' ? shortAddressString : fullAddressString;
				this.#inputNode.title = fullAddressString;
				const selectionStart = this.#inputNode.selectionStart;
				const selectionEnd = shortAddressString.length;
				this.#inputNode.setSelectionRange(selectionStart, selectionEnd);
			}
		}

		// eslint-disable-next-line no-unused-vars
		#onInputFocusOut(e) {
			// Seems that we don't have any autocompleter feature
			if (this.#isInputNodeValueUpdated && !this.#isAddressChangedByFeature) {
				const value = this.#inputNode.value.trim();
				const address = new location_core.Address({
					languageId: this.#languageId
				});
				address.setFieldValue(this.#addressFormat.fieldForUnRecognized, value);
				this.address = address;
				this.#emitOnAddressChanged();
			}
			this.#isInputNodeValueUpdated = false;
			this.#isAddressChangedByFeature = false;
		}
		onInputKeyup(e) {
			switch (e.code) {
				case 'Tab':
				case 'Esc':
				case 'Enter':
				case 'NumpadEnter':
					this.resetView();
					break;
			}
		}
		onInputInput(e) {
			this.#isInputNodeValueUpdated = true;
		}
		resetView() {
			this.#executeFeatureMethod('resetView');
		}

		/**
		 * Render Widget
		 * @param {AddressRenderProps} props
		 */
		render(props) {
			if (!main_core.Type.isDomNode(props.controlWrapper)) {
				BX.debug('props.controlWrapper must be instance of Element');
			}
			this.#controlWrapper = props.controlWrapper;
			if (this.#mode === location_core.ControlMode.edit) {
				if (!main_core.Type.isDomNode(props.inputNode)) {
					BX.debug('props.inputNode must be instance of Element');
				}
				this.#inputNode = props.inputNode;
				this.#setInputValue(this.#address);
			}
			this.#executeFeatureMethod('render', [props]);

			// We can prevent these events in features if need
			if (this.#mode === location_core.ControlMode.edit) {
				main_core.Event.bind(this.#inputNode, 'focus', this.#onInputFocus.bind(this));
				main_core.Event.bind(this.#inputNode, 'focusout', this.#onInputFocusOut.bind(this));
				main_core.Event.bind(this.#inputNode, 'keyup', this.onInputKeyup.bind(this));
				main_core.Event.bind(this.#inputNode, 'input', this.onInputInput.bind(this));
			}
		}
		get controlWrapper() {
			return this.#controlWrapper;
		}
		get inputNode() {
			return this.#inputNode;
		}
		get address() {
			return this.#address;
		}
		set address(address) {
			if (address && !(address instanceof location_core.Address)) {
				BX.debug('address must be instance of Address');
			}
			this.#address = address;
			this.#storeAsLastAddress();
			this.#executeFeatureMethod('setAddress', [address]);
			this.#isInputNodeValueUpdated = false;
			this.#isAddressChangedByFeature = false;
			this.#setInputValue(address);
		}
		get mode() {
			return this.#mode;
		}
		set mode(mode) {
			if (!location_core.ControlMode.isValid(mode)) {
				BX.debug('mode must be valid ControlMode');
			}
			this.#mode = mode;
			this.#executeFeatureMethod('setMode', [mode]);
		}
		get state() {
			return this.#state;
		}
		get addressFormat() {
			return this.#addressFormat;
		}
		setStateByFeature(state) {
			this.#state = state;
			this.emit(Address.onStateChangedEvent, {
				state: state
			});
		}
		subscribeOnStateChangedEvent(listener) {
			this.subscribe(Address.onStateChangedEvent, listener);
		}
		subscribeOnAddressChangedEvent(listener) {
			this.subscribe(Address.onAddressChangedEvent, listener);
		}
		subscribeOnFeatureEvent(listener) {
			this.subscribe(Address.onFeatureEvent, listener);
		}
		subscribeOnErrorEvent(listener) {
			location_core.ErrorPublisher.getInstance().subscribe(listener);
		}
		#storeAsLastAddress() {
			if (this.#address && this.#address.fieldCollection && this.#address.fieldCollection.isFieldExists(location_core.AddressType.LOCALITY)) {
				location_core.Storage.getInstance().lastAddress = this.#address;
			}
		}
		destroy() {
			if (this.#destroyed) {
				return;
			}
			main_core.Event.unbindAll(this);
			main_core.Event.unbind(this.#inputNode, 'focus', this.#onInputFocus);
			main_core.Event.unbind(this.#inputNode, 'focusout', this.#onInputFocusOut);
			main_core.Event.unbind(this.#inputNode, 'keyup', this.onInputKeyup);
			main_core.Event.unbind(this.#inputNode, 'input', this.onInputInput);
			this.#executeFeatureMethod('destroy');
			this.#destroyFeatures();
			this.#destroyed = true;
		}
		#destroyFeatures() {
			this.#features.splice(0, this.#features.length);
		}
		isDestroyed() {
			return this.#destroyed;
		}
	}

	class MenuBottom extends main_core_events.EventEmitter {
		#node;
		#leftItemNodeContainer;
		#rightItemNodeContainer;
		constructor() {
			super();
			this.setEventNamespace('BX.Location.Widget.Autocomplete.MenuBottom');
		}
		render() {
			this.#leftItemNodeContainer = main_core.Tag.render`<div class="location-map-popup-item--info-left"></div>`;
			this.#rightItemNodeContainer = main_core.Tag.render`<div></div>`;
			this.#node = main_core.Tag.render`
			<div>
				<span class="location-map-popup-item--info"> 		
					${this.#leftItemNodeContainer}
					${this.#rightItemNodeContainer}
				</span>			
			</div>
		`;
			return this.#node;
		}
		setRightItemNode(node) {
			while (this.#rightItemNodeContainer.firstChild) {
				this.#rightItemNodeContainer.removeChild(this.#rightItemNodeContainer.firstChild);
			}
			this.#rightItemNodeContainer.appendChild(node);
		}
		setLeftItemNode(node) {
			while (this.#leftItemNodeContainer.firstChild) {
				this.#leftItemNodeContainer.removeChild(this.#leftItemNodeContainer.firstChild);
			}
			this.#leftItemNodeContainer.appendChild(node);
		}
	}

	class Menu extends main_popup.Menu {
		choseItemIdx = -1;
		#bottom;
		#activeDescendantOwner = null;
		constructor(options) {
			super(options);
			const elRect = options.bindElement.getBoundingClientRect();
			this.popupWindow.setMaxWidth(elRect.width);
			this.#bottom = new MenuBottom();
			this.layout.menuContainer.appendChild(this.#bottom.render());

			// The suggestions are the popup list of a combobox, which is a listbox rather than a menu
			main_core.Dom.attr(this.getPopupWindow().getPopupContainer(), 'role', 'listbox');
			this.getPopupWindow().subscribe('onShow', () => this.#setActiveDescendant(this.#getChosenItemNode()));
			this.getPopupWindow().subscribe('onClose', () => this.#setActiveDescendant(null));
			this.getPopupWindow().subscribe('onDestroy', () => this.#setActiveDescendant(null));
		}

		/**
		 * DOM focus stays in this node while the arrows move the highlight,
		 * so the highlighted option is exposed through its aria-activedescendant.
		 */
		setActiveDescendantOwner(node) {
			this.#setActiveDescendant(null);
			this.#activeDescendantOwner = node || null;
		}
		#setActiveDescendant(optionNode) {
			if (this.#activeDescendantOwner) {
				main_core.Dom.attr(this.#activeDescendantOwner, 'aria-activedescendant', optionNode?.id || null);
			}
		}
		#getChosenItemNode() {
			const node = this.getChosenItem()?.layout.item;

			// the chosen index survives clearItems(), so only a still highlighted option counts
			return node?.getAttribute('aria-selected') === 'true' ? node : null;
		}
		addMenuItem(menuItemJson, targetItemId) {
			const menuItem = super.addMenuItem(menuItemJson, targetItemId);
			const node = menuItem && !menuItem.delimiter ? menuItem.getLayout().item : null;
			if (node) {
				main_core.Dom.attr(node, {
					role: 'option',
					id: node.id || `${this.getPopupWindow().getPopupContainer().id}-option-${menuItem.getId()}`
				});
			}
			return menuItem;
		}
		isMenuEmpty() {
			return this.menuItems.length <= 0;
		}
		isChoseLastItem() {
			return this.choseItemIdx >= this.menuItems.length - 1;
		}
		isChoseFirstItem() {
			return this.choseItemIdx === 0;
		}
		isItemChosen() {
			return this.choseItemIdx >= 0;
		}
		isDestroyed() {
			return this.getPopupWindow().isDestroyed();
		}
		isItemExist(index) {
			return typeof this.menuItems[index] !== 'undefined';
		}
		getChosenItem() {
			let result = null;
			if (this.isItemChosen() && this.isItemExist(this.choseItemIdx)) {
				result = this.menuItems[this.choseItemIdx];
			}
			return result;
		}
		chooseNextItem() {
			if (!this.isMenuEmpty() && !this.isChoseLastItem()) {
				this.chooseItem(this.choseItemIdx + 1);
			}
			return this.getChosenItem();
		}
		choosePrevItem() {
			if (!this.isMenuEmpty() && !this.isChoseFirstItem()) {
				this.chooseItem(this.choseItemIdx - 1);
			}
			return this.getChosenItem();
		}
		highlightItem(index) {
			if (this.isItemExist(index)) {
				const item = this.getChosenItem();
				if (item && item.layout.item) {
					item.layout.item.classList.add('highlighted');
					main_core.Dom.attr(item.layout.item, 'aria-selected', item.delimiter ? null : 'true');
				}
				this.#setActiveDescendant(this.#getChosenItemNode());
			}
		}
		unHighlightItem(index) {
			if (this.isItemExist(index)) {
				const item = this.getChosenItem();
				if (item && item.layout.item) {
					item.layout.item.classList.remove('highlighted');
					main_core.Dom.attr(item.layout.item, 'aria-selected', null);
				}
				this.#setActiveDescendant(null);
			}
		}
		chooseItem(index) {
			let idx = index;
			if (idx < 0) {
				idx = this.menuItems.length - 1;
			} else if (idx > this.menuItems.length - 1) {
				idx = 0;
			}
			this.unHighlightItem(this.choseItemIdx);
			this.choseItemIdx = idx;
			this.highlightItem(this.choseItemIdx);
		}
		clearItems() {
			while (this.menuItems.length > 0) {
				this.removeMenuItem(this.menuItems[0].id);
			}
			this.#setActiveDescendant(null);
		}
		isShown() {
			return this.getPopupWindow().isShown();
		}
		setBottomRightItemNode(node) {
			this.#bottom.setRightItemNode(node);
		}
		setBottomLeftItemNode(node) {
			this.#bottom.setLeftItemNode(node);
		}
	}

	class Prompt extends main_core_events.EventEmitter {
		static onItemSelectedEvent = 'onItemSelected';

		/** Element */
		#inputNode;

		/** Element */
		#menuNode;

		/** {Menu} */
		#menu;

		/** {Array<Location>} */
		#locationList;
		constructor(props) {
			super(props);
			this.setEventNamespace('BX.Location.Widget.Prompt');
			this.#inputNode = props.inputNode;
			if (props.menuNode) {
				this.#menuNode = props.menuNode;
			}
		}
		#createMenu() {
			const menu = new Menu({
				bindElement: this.#menuNode ? this.#menuNode : this.#inputNode,
				autoHide: false,
				closeByEsc: true,
				className: 'location-widget-prompt-menu',
				ariaLabel: main_core.Loc.getMessage('LOCATION_WIDGET_PROMPT_LIST_ARIA')
			});
			menu.setActiveDescendantOwner(this.#inputNode);
			return menu;
		}
		getMenu() {
			if (!this.#menu || this.#menu.isDestroyed()) {
				this.#menu = this.#createMenu();
			}
			return this.#menu;
		}

		/**
		 * Show menu with list of locations
		 * @param {array} locationsList
		 * @param {string} searchPhrase
		 * @returns void
		 */
		show(locationsList, searchPhrase) {
			if (locationsList.length > 0) {
				this.setMenuItems(locationsList, searchPhrase);
				this.getMenu().show();
			}
		}
		close() {
			this.getMenu().close();
		}

		/**
		 * @param {array<Location>} locationsList
		 * @param {string} searchPhrase
		 * @param {Address} address
		 * @returns {*}
		 */
		setMenuItems(locationsList, searchPhrase, address) {
			this.getMenu().clearItems();
			if (Array.isArray(locationsList)) {
				this.#locationList = locationsList.slice();
				const showFlatList = !address || !address.getFieldValue(location_core.AddressType.LOCALITY) || !Prompt.#hasLocationWithLocality(this.#locationList);
				if (showFlatList) {
					locationsList.forEach((location, index) => {
						this.getMenu().addMenuItem(this.#createMenuItem(index, location, searchPhrase));
					});
				} else {
					locationsList.forEach((location, index) => {
						if (this.#isAddressOfSameLocation(address, location)) {
							this.getMenu().addMenuItem(this.#createMenuItem(index, location, searchPhrase));
						}
					});
					let isSeparatorSet = false;
					locationsList.forEach((location, index) => {
						if (!this.#isAddressOfSameLocation(address, location)) {
							if (!isSeparatorSet) {
								this.getMenu().addMenuItem({
									html: main_core.Loc.getMessage('LOCATION_WIDGET_PROMPT_IN_OTHER_CITY'),
									delimiter: true
								});
							}
							this.getMenu().addMenuItem(this.#createMenuItem(index, location, searchPhrase));
							isSeparatorSet = true;
						}
					});
				}
			}
		}
		#isAddressOfSameLocation(address, location) {
			return address && address.getFieldValue(location_core.AddressType.LOCALITY) && location && location.address && location.address.getFieldValue(location_core.AddressType.LOCALITY) && Prompt.#getAddressPossibleLocalities(location.address).includes(address.getFieldValue(location_core.AddressType.LOCALITY));
		}
		static #getAddressPossibleLocalities(address) {
			const result = [];
			if (address.getFieldValue(location_core.AddressType.LOCALITY)) {
				result.push(address.getFieldValue(location_core.AddressType.LOCALITY));
			}

			/**
			 * Address break-down formed on frontend is very inaccurate so we can't rely only on the locality type field
			 * @see #142094
			 */
			if (address.getFieldValue(location_core.AddressType.ADM_LEVEL_1)) {
				result.push(address.getFieldValue(location_core.AddressType.ADM_LEVEL_1));
			}
			return result;
		}

		/**
		 * @param {array<Location>} locationsList
		 * @returns boolean
		 */
		static #hasLocationWithLocality(locationsList) {
			for (let location of locationsList) {
				if (location.address && location.address.getFieldValue(location_core.AddressType.LOCALITY)) {
					return true;
				}
			}
			return false;
		}

		/**
		 * @param {number} index
		 * @param {Location} location
		 * @param {string} searchPhrase
		 * @returns {{onclick: onclick, text: string}}
		 */
		#createMenuItem(index, location, searchPhrase) {
			return {
				id: index,
				title: location.name,
				html: Prompt.createMenuItemText(location.name, searchPhrase, location),
				onclick: (event, item) => {
					this.#onItemSelect(index);
					this.close();
				}
			};
		}
		#onItemSelect(index) {
			const location = this.#getLocationFromList(index);
			if (location) {
				this.emit(Prompt.onItemSelectedEvent, {
					location: location
				});
			}
		}
		static createMenuItemText(locationName, searchPhrase, location) {
			let result = `
		<div>
			<strong>${locationName}</strong>
		</div>`;
			let clarification;
			if (location.getFieldValue(location_core.LocationType.TMP_TYPE_CLARIFICATION)) {
				clarification = location.getFieldValue(location_core.LocationType.TMP_TYPE_CLARIFICATION);
				if (clarification) {
					if (location.getFieldValue(location_core.LocationType.TMP_TYPE_HINT)) {
						clarification += ` <i>(${location.getFieldValue(location_core.LocationType.TMP_TYPE_HINT)})</i>`;
					}
					result += `<div>${clarification}</div>`;
				}
			}
			return '<div data-role="location-widget-menu-item" tabindex="-1">' + result + '</div>';
		}
		static #extractClarification(location) {
			let clarification = '';
			if (location.getFieldValue(location_core.LocationType.TMP_TYPE_CLARIFICATION)) {
				clarification = location.getFieldValue(location_core.LocationType.TMP_TYPE_CLARIFICATION);
			}
			return clarification;
		}
		#getLocationFromList(index) {
			let result = null;
			if (this.#locationList[index] !== undefined) {
				result = this.#locationList[index];
			}
			if (!result) {
				BX.debug(`Location with index ${index} was not found`);
			}
			return result;
		}
		choosePrevItem(isRecursive = false) {
			let result = null;
			const item = this.getMenu().choosePrevItem();
			if (item) {
				if (item.delimiter && item.delimiter === true) {
					result = isRecursive ? this.getMenu().chooseNextItem() : this.choosePrevItem(true);
				} else {
					result = this.#getLocationFromList(this.getMenu().choseItemIdx);
				}
			}
			return result;
		}
		chooseNextItem() {
			let result = null;
			const item = this.getMenu().chooseNextItem();
			if (item) {
				if (item.delimiter && item.delimiter === true) {
					result = this.chooseNextItem();
				} else {
					result = this.#getLocationFromList(this.getMenu().choseItemIdx);
				}
			}
			return result;
		}
		isItemChosen() {
			return this.getMenu().isItemChosen();
		}
		getChosenItem() {
			let result = null;
			const menuItem = this.getMenu().getChosenItem();
			if (menuItem && menuItem.id) {
				result = this.#getLocationFromList(this.getMenu().choseItemIdx);
			}
			return result;
		}
		isShown() {
			return Boolean(this.#menu && !this.#menu.isDestroyed() && this.#menu.isShown());
		}
		destroy() {
			if (this.#menu) {
				this.#menu.destroy();
				this.#menu = null;
			}
			this.#locationList = null;
		}
	}

	class AddressString {
		// Input node element
		#input = null;
		// Address string value
		#value = '';
		// Address string as it was without custom inputs
		#pureAddressString = '';
		#addressFormat = null;
		constructor(input, addressFormat, address) {
			if (!(input instanceof HTMLInputElement)) {
				throw new TypeError('Wrong input type');
			}
			this.#input = input;
			if (!(addressFormat instanceof location_core.Format)) {
				throw new TypeError('Wrong addressFormat type');
			}
			this.#addressFormat = addressFormat;
			if (address && !(address instanceof location_core.Address)) {
				throw new TypeError('Wrong address type');
			}
			if (address) {
				this.setValueFromAddress(address);
			}
		}

		/**
		 *
		 * @param {string} value Address string value
		 * @param {boolean} isPureAddress Does it contain user input or not
		 */
		setValue(value, isPureAddress = false) {
			this.#value = value;
			this.#input.value = value;
			if (isPureAddress) {
				this.#pureAddressString = value;
			}
			this.#actualizePureString();
		}
		actualize() {
			this.#value = this.#input.value;
			this.#actualizePureString();
		}
		#actualizePureString() {
			if (this.#isPureAddressStringModified()) {
				this.#pureAddressString = '';
			}
		}
		isChanged() {
			return this.#value.trim() !== this.#input.value.trim();
		}
		get value() {
			return this.#value;
		}
		get customTail() {
			if (this.#pureAddressString === '') {
				return this.#value;
			}
			let result;
			if (!this.#isPureAddressStringModified()) {
				result = this.#value.slice(this.#pureAddressString.length);
			} else {
				result = this.#value;
			}
			return result;
		}
		hasPureAddressString() {
			return this.#pureAddressString !== '';
		}

		// We suggest that user will input data after the address data
		#isPureAddressStringModified() {
			return this.#value === '' || this.#pureAddressString === '' || this.#value.indexOf(this.#pureAddressString) !== 0;
		}
		setValueFromAddress(address) {
			let value = '';
			if (address) {
				value = this.#convertAddressToString(address, location_core.FormatTemplateType.AUTOCOMPLETE);
				if (value.trim() === '') {
					value = this.#convertAddressToString(address, location_core.FormatTemplateType.DEFAULT);
				}
			}
			this.setValue(value, true);
		}
		#convertAddressToString(address, templateType) {
			if (!this.#addressFormat.isTemplateExists(templateType)) {
				console.error(`Address format "${this.#addressFormat.code}" does not have a template "${templateType}"`);
				return '';
			}
			return location_core.AddressStringConverter.convertAddressToStringTemplate(address, this.#addressFormat.getTemplate(templateType), location_core.AddressStringConverter.CONTENT_TYPE_TEXT, ', ', this.#addressFormat);
		}
	}

	/**
	 * @mixes EventEmitter
	 */
	class Autocomplete extends main_core_events.EventEmitter {
		static #onAddressChangedEvent = 'onAddressChanged';
		static #onStateChangedEvent = 'onStateChanged';
		static #onSearchStartedEvent = 'onSearchStarted';
		static #onSearchCompletedEvent = 'onSearchCompleted';
		static #onShowOnMapClickedEvent = 'onShowOnMapClicked';

		/** {Address} */
		#address;
		/** {AddressString|null} */
		#addressString = null;
		/** {String} */
		#languageId;
		/** {Format} */
		#addressFormat;
		/** {String} */
		#sourceCode;
		/** {LocationRepository} */
		#locationRepository;
		/** {Point} */
		#userLocationPoint;
		/** {Function} */
		#presetLocationsProvider;
		/** {Prompt} */
		#prompt;
		/** {AutocompleteServiceBase} */
		#autocompleteService;
		/** {number} */
		#timerId = null;
		/** {Element} */
		#inputNode;
		#searchPhrase = {
			requested: '',
			current: '',
			dropped: ''
		};
		#state;
		#wasCleared = false;
		#isDestroyed = false;
		#isAutocompleteRequestStarted = false;
		#isNextAutocompleteRequestWaiting = false;
		#onLocationSelectTimerId = null;
		constructor(props) {
			super(props);
			this.setEventNamespace('BX.Location.Widget.Autocomplete');
			if (!(props.addressFormat instanceof location_core.Format)) {
				throw new Error('props.addressFormat must be type of Format');
			}
			this.#addressFormat = props.addressFormat;
			if (!(props.autocompleteService instanceof location_core.AutocompleteServiceBase)) {
				throw new Error('props.autocompleteService must be type of AutocompleteServiceBase');
			}
			this.#autocompleteService = props.autocompleteService;
			if (!props.languageId) {
				throw new Error('props.languageId must be defined');
			}
			this.#languageId = props.languageId;
			this.#sourceCode = props.sourceCode;
			this.#address = props.address;
			this.#presetLocationsProvider = props.presetLocationsProvider;
			this.#locationRepository = props.locationRepository || new location_core.LocationRepository();
			this.#userLocationPoint = props.userLocationPoint;
			this.#setState(State.INITIAL);
		}
		render(props) {
			this.#inputNode = props.inputNode;
			this.#address = props.address;
			this.#addressString = new AddressString(this.#inputNode, this.#addressFormat, this.#address);
			this.#inputNode.addEventListener('keydown', this.#onInputKeyDown.bind(this));
			this.#inputNode.addEventListener('keyup', this.#onInputKeyUp.bind(this));
			this.#inputNode.addEventListener('focus', this.#onInputFocus.bind(this));
			this.#inputNode.addEventListener('focusout', this.#onInputFocusOut.bind(this));
			this.#inputNode.addEventListener('click', this.#onInputClick.bind(this));
			this.#inputNode.addEventListener('paste', this.#onInputPaste.bind(this));
			this.#prompt = new Prompt({
				inputNode: props.inputNode,
				menuNode: props.menuNode
			});
			this.#prompt.subscribe(Prompt.onItemSelectedEvent, this.#onPromptItemSelected.bind(this));
			document.addEventListener('click', this.#onDocumentClick.bind(this));
		}

		// eslint-disable-next-line no-unused-vars
		#onInputClick(e) {
			const value = this.#addressString.value;
			if (value.length === 0) {
				this.#showPresetLocations();
			}
		}
		#showPresetLocations() {
			const presetLocationList = this.#presetLocationsProvider();
			this.#prompt.setMenuItems(presetLocationList, '');
			let leftBottomMenuMessage;
			if (presetLocationList.length > 0) {
				leftBottomMenuMessage = main_core.Loc.getMessage('LOCATION_WIDGET_PICK_ADDRESS_OR_SHOW_ON_MAP');
			} else {
				leftBottomMenuMessage = main_core.Loc.getMessage('LOCATION_WIDGET_START_PRINTING_OR_SHOW_ON_MAP');
			}
			this.#showMenu(leftBottomMenuMessage, null);
		}
		#createRightBottomMenuNode(location) {
			const element = main_core.Tag.render`
				<span class="location-map-popup-item--show-on-map">
					${main_core.Loc.getMessage('LOCATION_WIDGET_SHOW_ON_MAP')}
				</span>
		`;
			element.addEventListener('click', this.#getShowOnMapHandler(location));
			return element;
		}
		#createLeftBottomMenuNode(text) {
			return main_core.Tag.render`
				<span>
					<span class="menu-popup-item-icon"></span>
					<span class="menu-popup-item-text">${text}</span>
				</span>
		`;
		}
		#showMenu(leftBottomText, location) {
			/* Menu destroys popup after the closing, so we need to refresh it every time, we show it */
			this.#prompt.getMenu().setBottomRightItemNode(this.#createRightBottomMenuNode(location));
			this.#prompt.getMenu().setBottomLeftItemNode(this.#createLeftBottomMenuNode(leftBottomText));
			this.#prompt.getMenu().show();
		}
		#onInputFocusOut(e) {
			if (this.#isDestroyed) {
				return;
			}
			if (this.#state === State.DATA_INPUTTING && !(e.relatedTarget && e.relatedTarget.getAttribute('data-role') === 'location-widget-menu-item')) {
				this.#setState(State.DATA_SUPPOSED);
				let isChanged = false;
				if (this.#addressString) {
					if (!this.#address || !this.#addressString.hasPureAddressString()) {
						this.#address = this.#convertStringToAddress(this.#addressString.value);
						isChanged = true;
					}
					// this.#addressString === null until autocompete'll be rendered
					else if (this.#addressString.customTail !== '') {
						const currentValue = this.#address.getFieldValue(this.#addressFormat.fieldForUnRecognized);
						const newValue = currentValue ? currentValue + this.#addressString.customTail : this.#addressString.customTail;
						this.#address.setFieldValue(this.#addressFormat.fieldForUnRecognized, newValue);
						isChanged = true;
					}
				}
				if (isChanged) {
					this.#addressString.setValueFromAddress(this.#address);
					this.#onAddressChangedEventEmit([], {
						storeAsLastAddress: false
					});
				}
			}

			// Let's prevent other onInputFocusOut handlers.
			e.stopImmediatePropagation();
		}
		#onInputFocus() {
			if (this.#isDestroyed) {
				return;
			}
			if (!this.#address) {
				const lastAddress = location_core.Storage.getInstance().lastAddress;
				if (lastAddress && lastAddress.fieldCollection.isFieldExists(location_core.AddressType.LOCALITY) && !this.#wasCleared) {
					const fieldCollection = {};
					fieldCollection[location_core.AddressType.LOCALITY] = lastAddress.fieldCollection.getFieldValue(location_core.AddressType.LOCALITY);
					if (lastAddress.fieldCollection.isFieldExists(location_core.AddressType.COUNTRY)) {
						fieldCollection[location_core.AddressType.COUNTRY] = lastAddress.fieldCollection.getFieldValue(location_core.AddressType.COUNTRY);
					}
					if (lastAddress.fieldCollection.isFieldExists(location_core.AddressType.ADM_LEVEL_1)) {
						fieldCollection[location_core.AddressType.ADM_LEVEL_1] = lastAddress.fieldCollection.getFieldValue(location_core.AddressType.ADM_LEVEL_1);
					}
					if (['RU', 'RU_2'].includes(this.#addressFormat.code)) {
						fieldCollection[location_core.AddressType.ADDRESS_LINE_2] = ', ';
					}
					this.#address = new location_core.Address({
						languageId: lastAddress.languageId,
						fieldCollection: fieldCollection
					});
					this.#addressString.setValueFromAddress(this.#address);
					this.#setState(State.DATA_SUPPOSED);
					this.#onAddressChangedEventEmit([], {
						storeAsLastAddress: false
					});
					setTimeout(() => {
						BX.setCaretPosition(this.#inputNode, this.#inputNode.value.length);
					}, 0);
				}
			} else {
				if (this.#address && (!this.#address.location || !this.#address.location.hasExternalRelation()) && this.#addressString.value.length > 0) {
					this.showPrompt(this.#addressString.value);
				}
			}
		}
		#makeAutocompleteServiceParams() {
			const result = {};

			//result.biasPoint = this.#userLocationPoint;
			if (this.#address && this.#address.latitude && this.#address.longitude) {
				result.biasPoint = new location_core.Point(this.#address.latitude, this.#address.longitude);
			}
			return result;
		}

		/**
		 * @param address
		 */
		set address(address) {
			this.#address = address;
			if (this.#addressString)
				// already rendered
				{
					this.#addressString.setValueFromAddress(this.#address);
				}
			if (!address) {
				this.#wasCleared = true;
			}
		}

		/**
		 * @returns {Address}
		 */
		get address() {
			return this.#address;
		}

		/**
		 * Close menu on mouse click outside
		 * @param {MouseEvent} event
		 */
		#onDocumentClick(event) {
			if (this.#isDestroyed) {
				return;
			}
			if (event.target === this.#inputNode) {
				return;
			}
			if (this.#prompt.isShown()) {
				this.#prompt.close();
			}
		}

		/**
		 * Subscribe on changed event
		 * @param {Function} listener
		 */
		onAddressChangedEventSubscribe(listener) {
			this.subscribe(Autocomplete.#onAddressChangedEvent, listener);
		}

		/**
		 * Subscribe on loading event
		 * @param {Function} listener
		 */
		onStateChangedEventSubscribe(listener) {
			this.subscribe(Autocomplete.#onStateChangedEvent, listener);
		}

		/**
		 * @param {Function} listener
		 */
		onSearchStartedEventSubscribe(listener) {
			this.subscribe(Autocomplete.#onSearchStartedEvent, listener);
		}

		/**
		 * @param {Function} listener
		 */
		onSearchCompletedEventSubscribe(listener) {
			this.subscribe(Autocomplete.#onSearchCompletedEvent, listener);
		}

		/**
		 * @param {Function} listener
		 */
		onShowOnMapClickedEventSubscribe(listener) {
			this.subscribe(Autocomplete.#onShowOnMapClickedEvent, listener);
		}

		/**
		 * Is called when autocompleteService returned location list
		 * @param {array} locationsList
		 * @param {object} params
		 */
		#onPromptsReceived(locationsList, params) {
			if (Array.isArray(locationsList) && locationsList.length > 0) {
				if (locationsList.length === 1 && this.#address && this.#address.location && this.#address.location.externalId && this.#address.location.externalId === locationsList[0].externalId) {
					this.closePrompt();
					return;
				}
				this.#prompt.setMenuItems(locationsList, this.#searchPhrase.requested, this.address);
				this.#showMenu(main_core.Loc.getMessage('LOCATION_WIDGET_PICK_ADDRESS_OR_SHOW_ON_MAP'), locationsList[0]);
			} else {
				this.#prompt.getMenu().clearItems();
				this.#prompt.getMenu().addMenuItem({
					id: 'notFound',
					html: `<span>${main_core.Loc.getMessage('LOCATION_WIDGET_PROMPT_ADDRESS_NOT_FOUND')}</span>`,
					// eslint-disable-next-line no-unused-vars
					onclick: (event, item) => {
						this.#prompt.close();
					}
				});
				this.#showMenu(main_core.Loc.getMessage('LOCATION_WIDGET_CHECK_ADDRESS_OR_SHOW_ON_MAP'), null);
			}
		}
		#getShowOnMapHandler(location) {
			return () => {
				if (location) {
					this.#fulfillSelection(location);
					return;
				}

				// Otherwise this click will close just opened map popup.
				setTimeout(() => {
					this.emit(Autocomplete.#onShowOnMapClickedEvent);
				}, 1);
			};
		}
		static #splitPhrase(phrase) {
			// eslint-disable-next-line no-param-reassign
			phrase = phrase.trim();
			if (phrase.length <= 0) {
				return ['', ''];
			}
			const tailPosition = phrase.lastIndexOf(' ');
			if (tailPosition <= 0) {
				return ['', ''];
			}
			return [phrase.slice(0, tailPosition), phrase.slice(tailPosition + 1)];
		}

		/**
		 * Is called when location from menu have chosen
		 * @param event
		 */
		#onPromptItemSelected(event) {
			if (event.data.location) {
				this.#fulfillSelection(event.data.location);
			}
		}
		get state() {
			return this.#state;
		}
		#setState(state) {
			this.#state = state;
			this.emit(Autocomplete.#onStateChangedEvent, {
				state: this.#state
			});
		}

		/**
		 * Fulfill selected location
		 * @param {Location} location
		 * @returns {Promise}
		 */
		#fulfillSelection(location) {
			let result;
			this.#setState(State.DATA_SELECTED);
			if (location) {
				if (location.hasExternalRelation() && this.#sourceCode === location.sourceCode) {
					result = this.#getLocationDetails(location).then(detailedLocation => {
						if (location.address && location.address.getFieldValue(location_core.AddressType.ADDRESS_LINE_2)) {
							let addressLine2 = '';
							if (detailedLocation.address.getFieldValue(location_core.AddressType.ADDRESS_LINE_2)) {
								addressLine2 = detailedLocation.address.getFieldValue(location_core.AddressType.ADDRESS_LINE_2);
								addressLine2 += ', ';
							}
							addressLine2 += location.address.getFieldValue(location_core.AddressType.ADDRESS_LINE_2);
							detailedLocation.address.setFieldValue(location_core.AddressType.ADDRESS_LINE_2, addressLine2);
						}
						this.#createOnLocationSelectTimer(detailedLocation, 0);
						return true;
					}, response => location_core.ErrorPublisher.getInstance().notify(response.errors));
				} else {
					result = new Promise(resolve => {
						setTimeout(() => {
							this.#createOnLocationSelectTimer(location, 0);
							resolve();
						}, 0);
					});
				}
			} else {
				result = new Promise(resolve => {
					setTimeout(() => {
						this.#createOnLocationSelectTimer(null, 0);
						resolve();
					}, 0);
				});
			}
			return result;
		}
		#onAddressChangedEventEmit(excludeSetAddressFeatures = [], options = {}) {
			this.emit(Autocomplete.#onAddressChangedEvent, {
				address: this.#address,
				excludeSetAddressFeatures,
				options: options
			});
		}

		/**
		 * obtain location details
		 * @param {Location} location
		 * @returns {*}
		 */
		#getLocationDetails(location) {
			this.#setState(State.DATA_LOADING);
			return this.#locationRepository.findByExternalId(location.externalId, location.sourceCode, location.languageId).then(detailedLocation => {
				this.#setState(State.DATA_LOADED);
				let result;
				/*
				 * Nominatim could return a bit different location without the coordinates.
				 * For example N752206814
				 */
				if (detailedLocation.latitude !== '0' && detailedLocation.longitude !== '0' && detailedLocation !== '') {
					result = detailedLocation;
					result.name = location.name;
				} else {
					result = location;
				}
				return result;
			}, response => {
				location_core.ErrorPublisher.getInstance().notify(response.errors);
			});
		}
		#convertStringToAddress(addressString) {
			const result = new location_core.Address({
				languageId: this.#languageId
			});
			result.setFieldValue(this.#addressFormat.fieldForUnRecognized, addressString);
			return result;
		}

		/**
		 * Is called when location was selected and the location details were obtained
		 * @param {Location} location
		 */
		#onLocationSelect(location) {
			this.#address = location ? location.toAddress() : null;
			this.#addressString.setValueFromAddress(this.#address);
			this.#onAddressChangedEventEmit();
		}
		#onInputKeyDown(e) {
			if (!(this.#inputNode && this.#inputNode.selectionStart === 0 && this.#inputNode.selectionEnd === this.#inputNode.value.length)) {
				return;
			}
			if (e.code === 'Backspace' || e.code === 'Delete' || e.code === 'KeyV' && (e.ctrlKey || e.metaKey) || e.code === 'KeyX' && (e.ctrlKey || e.metaKey) || e.code === 'Insert' && e.shiftKey || !(e.ctrlKey || e.metaKey) && [...e.key].length === 1) {
				this.address = null;
				this.#onAddressChangedEventEmit();
			}
		}
		#onInputKeyUp(e) {
			if (this.#isDestroyed) {
				return;
			}
			if (this.#state !== State.DATA_INPUTTING && this.#addressString.isChanged()) {
				this.#setState(State.DATA_INPUTTING);
			}
			if (this.#prompt.isShown()) {
				let location;
				const onLocationSelectTimeout = 700;
				switch (e.code) {
					case 'NumpadEnter':
					case 'Enter':
						if (this.#prompt.isItemChosen()) {
							this.#fulfillSelection(this.#prompt.getChosenItem()).then(() => {
								this.#prompt.close();
							}, error => BX.debug(error));
						}
						return;
					case 'Tab':
					case 'Escape':
						this.#setState(State.DATA_SUPPOSED);
						this.#onAddressChangedEventEmit();
						this.#prompt.close();
						return;
					case 'ArrowUp':
						location = this.#prompt.choosePrevItem();
						if (location && location.address) {
							this.#createOnLocationSelectTimer(location, onLocationSelectTimeout);
						}
						return;
					case 'ArrowDown':
						location = this.#prompt.chooseNextItem();
						if (location && location.address) {
							this.#createOnLocationSelectTimer(location, onLocationSelectTimeout);
						}
						return;
				}
			}
			if (this.#addressString.isChanged()) {
				this.#addressString.actualize();
				this.showPrompt(this.#addressString.value);
			}
			if (this.#addressString.value.length === 0) {
				this.#showPresetLocations();
			}
		}
		#onInputPaste() {
			setTimeout(() => {
				if (this.#state !== State.DATA_INPUTTING && this.#addressString.isChanged()) {
					this.#setState(State.DATA_INPUTTING);
				}
				if (this.#addressString.isChanged()) {
					this.#addressString.actualize();
					this.showPrompt(this.#addressString.value);
				}
			}, 0);
		}
		#createOnLocationSelectTimer(location, timeout) {
			if (this.#onLocationSelectTimerId !== null) {
				clearTimeout(this.#onLocationSelectTimerId);
			}
			this.#onLocationSelectTimerId = setTimeout(() => {
				this.#onLocationSelect(location);
			}, timeout);
		}

		/**
		 * @param {string} searchPhrase
		 */
		showPrompt(searchPhrase) {
			this.#searchPhrase.requested = searchPhrase;
			this.#searchPhrase.current = searchPhrase;
			this.#searchPhrase.dropped = '';
			this.#showPromptInner(searchPhrase);
		}
		closePrompt() {
			if (this.#prompt) {
				this.#prompt.close();
			}
		}
		isPromptShown() {
			if (this.#prompt) {
				this.#prompt.isShown();
			}
		}
		#showPromptInner(searchPhrase) {
			if (searchPhrase.length <= 3) {
				return;
			}
			if (this.#timerId !== null) {
				clearTimeout(this.#timerId);
			}
			this.#timerId = this.#createTimer(searchPhrase);
		}

		/**
		 * Wait for further user input for some time
		 * @param {string} searchPhrase
		 * @returns {number}
		 */
		#createTimer(searchPhrase) {
			return setTimeout(() => {
				// to avoid multiple parallel requests, server responses are too slow.
				if (this.#isAutocompleteRequestStarted) {
					clearTimeout(this.#timerId);
					this.#timerId = this.#createTimer(searchPhrase);
					this.#isNextAutocompleteRequestWaiting = true;
					return;
				}
				this.#isNextAutocompleteRequestWaiting = false;
				this.emit(Autocomplete.#onSearchStartedEvent);
				this.#isAutocompleteRequestStarted = true;
				const params = this.#makeAutocompleteServiceParams();
				this.#autocompleteService.autocomplete(searchPhrase, params).then(locationsList => {
					this.#timerId = null;
					if (!this.#isNextAutocompleteRequestWaiting) {
						this.#onPromptsReceived(locationsList, params);
						this.emit(Autocomplete.#onSearchCompletedEvent);
					}
					this.#isAutocompleteRequestStarted = false;
				}, error => {
					if (!this.#isNextAutocompleteRequestWaiting) {
						this.emit(Autocomplete.#onSearchCompletedEvent);
					}
					this.#isAutocompleteRequestStarted = false;
					BX.debug(error);
				});
			}, 300);
		}
		destroy() {
			if (this.#isDestroyed) {
				return;
			}
			main_core.Event.unbindAll(this);
			if (this.#prompt) {
				this.#prompt.destroy();
				this.#prompt = null;
			}
			this.#timerId = null;
			if (this.#inputNode) {
				this.#inputNode.removeEventListener('keydown', this.#onInputKeyDown);
				this.#inputNode.removeEventListener('keyup', this.#onInputKeyUp);
				this.#inputNode.removeEventListener('focus', this.#onInputFocus);
				this.#inputNode.removeEventListener('focusout', this.#onInputFocusOut);
				this.#inputNode.removeEventListener('click', this.#onInputClick);
				this.#inputNode.removeEventListener('paste', this.#onInputPaste);
			}
			document.removeEventListener('click', this.#onDocumentClick);
			this.#isDestroyed = true;
		}
	}

	class Photo {
		#description;
		#url;
		#link;
		#location;
		#title;
		constructor(props) {
			this.#url = props.url;
			this.#link = props.link || '';
			this.#description = props.description || '';
			this.#location = props.location;
			this.#title = props.title || '';
		}
		render() {
			let description = '';
			if (this.#description) {
				//todo: sanitize
				description = main_core.Tag.render`<span class="location-map-item-description">${this.#description}</span>`;
			}
			return main_core.Tag.render`
			<div class="location-map-photo-item-block">
				<span class="location-map-photo-item-block-image-block-inner">
					${description}
					<span 
						data-viewer data-viewer-type="image" 
						data-src="${this.#link}" 
						data-title="${this.#title}"
						class="location-map-item-photo-image" 
						data-viewer-group-by="${this.#location.externalId}"
						style="background-image: url(${this.#url});">							
					</span>
				</span>
			</div>`;
		}
	}

	class Gallery {
		#photos = [];
		#container = null;
		#photosContainer = null;
		#thumbnailHeight;
		#thumbnailWidth;
		#photoService;
		#maxPhotoCount;
		#location;
		constructor(props) {
			this.#thumbnailHeight = props.thumbnailHeight;
			this.#thumbnailWidth = props.thumbnailWidth;
			this.#maxPhotoCount = props.maxPhotoCount;
			this.#photoService = props.photoService;
		}
		refresh() {
			if (this.#location) {
				this.#photoService.requestPhotos({
					location: this.#location,
					thumbnailHeight: this.#thumbnailHeight,
					thumbnailWidth: this.#thumbnailWidth,
					maxPhotoCount: this.#maxPhotoCount
				}).then(photosData => {
					if (Array.isArray(photosData) && photosData.length > 0) {
						this.#setPhotos(photosData);
						this.show();
					} else {
						this.hide();
					}
				});
			} else {
				this.hide();
			}
		}
		set location(location) {
			this.#location = location;
			this.refresh();
		}
		#setPhotos(photosData) {
			if (!this.#location) {
				return;
			}
			let photos = [];
			for (let photo of photosData) {
				photos.push(new Photo({
					url: photo.thumbnail.url,
					link: photo.url,
					location: this.#location,
					title: this.#location.name + " ( " + BX.util.strip_tags(photo.description) + ' )'
				}));
			}
			if (!Array.isArray(photos)) {
				BX.debug('Wrong type of photos. Must be array');
				return;
			}
			this.#photos = [];
			for (let photo of photos) {
				this.#photos.push(photo);
			}
			if (this.#photos.length > 0 && this.#photosContainer) {
				let renderedPhotos = this.#photos ? this.#renderPhotos(this.#photos) : '';
				this.#photosContainer.innerHTML = '';
				if (renderedPhotos.length > 0) {
					for (let photo of renderedPhotos) {
						this.#photosContainer.appendChild(photo);
					}
				}
			}
		}
		hide() {
			if (this.#container) {
				this.#container.style.display = 'none';
			}
		}
		isHidden() {
			return !this.#container || this.#container.clientWidth <= 0;
		}
		show() {
			if (this.#container) {
				this.#container.style.display = 'block';
			}
		}
		render() {
			this.#photosContainer = main_core.Tag.render`					
				<div class="location-map-photo-inner">					
				</div>`;
			this.#container = main_core.Tag.render`
			<div class="location-map-photo-container">
				${this.#photosContainer}
			</div>`;
			return this.#container;
		}
		#renderPhotos(photos) {
			let result = [];
			for (let photo of photos) {
				result.push(photo.render());
			}
			return result;
		}
	}

	class Field extends main_core_events.EventEmitter {
		static #onValueChangedEvent = 'onValueChanged';
		static #onStateChangedEvent = 'onStateChanged';
		#title;
		#value;
		#type;
		#sort;
		#mode;
		#input;
		#viewContainer;
		#container = null;
		#state = State.INITIAL;
		constructor(props) {
			super(props);
			this.setEventNamespace('BX.Location.Widget.Field');
			this.#title = props.title;
			this.#type = props.type;
			this.#sort = props.sort;
		}
		get container() {
			return this.#container;
		}
		get state() {
			return this.#state;
		}
		#setState(state) {
			this.#state = state;
			this.emit(Field.#onStateChangedEvent, {
				state: this.#state
			});
		}
		render(props) {
			this.#value = typeof props.value === 'string' ? props.value : '';
			if (!location_core.ControlMode.isValid(props.mode)) {
				BX.debug('props.mode must be valid ControlMode');
			}
			this.#mode = props.mode;
			this.#container = main_core.Tag.render`
			<div class="ui-entity-editor-content-block ui-entity-editor-field-text">
				<div class="ui-entity-editor-block-title">
					<label class="ui-entity-editor-block-title-text">${this.#title}:</label>				
				</div>
			</div>`;
			if (this.#mode === location_core.ControlMode.edit) {
				this.#renderEditMode(this.#container);
			} else {
				this.#renderViewMode(this.#container);
			}
			return this.#container;
		}
		#renderEditMode(container) {
			this.#input = main_core.Tag.render`<input type="text" class="ui-ctl-element" value="${main_core.Text.encode(this.#value)}">`;
			this.#viewContainer = null;
			main_core.Event.bind(this.#input, 'focus', e => {
				this.#setState(State.DATA_INPUTTING);
			});
			main_core.Event.bind(this.#input, 'focusout', e => {
				this.#setState(State.DATA_SELECTED);
			});
			main_core.Event.bind(this.#input, 'change', e => {
				this.#setState(State.DATA_SELECTED);
				this.#value = this.#input.value;
				this.emit(Field.#onValueChangedEvent, {
					value: this
				});
			});
			container.appendChild(main_core.Tag.render`
				<div class="ui-entity-editor-content-block">
					<div class="ui-ctl ui-ctl-textbox ui-ctl-w100">
						${this.#input}
					</div>
				</div>`);
		}
		#renderViewMode(container) {
			this.#input = null;
			this.#viewContainer = main_core.Tag.render`
			<div class="ui-title-6">
				${main_core.Text.encode(this.#value)}
			</div>`;
			container.appendChild(this.#viewContainer);
		}
		#refreshLayout() {
			if (this.#mode === location_core.ControlMode.edit) {
				this.#input.value = this.#value;
			} else {
				this.#viewContainer.innerHTML = main_core.Text.encode(this.#value);
			}
		}
		set type(type) {
			this.#type = type;
		}
		get type() {
			return this.#type;
		}
		set sort(sort) {
			this.#sort = sort;
		}
		get sort() {
			return this.#sort;
		}
		set value(value) {
			this.#value = typeof value === 'string' ? value : '';
			this.#refreshLayout();
		}
		get value() {
			return this.#value;
		}
		subscribeOnValueChangedEvent(listener) {
			this.subscribe(Field.#onValueChangedEvent, listener);
		}
		subscribeOnStateChangedEvent(listener) {
			this.subscribe(Field.#onStateChangedEvent, listener);
		}
		destroy() {
			main_core.Dom.remove(this.#container);
			main_core.Event.unbindAll(this);
			this.#container = null;
		}
	}

	class Fields extends main_core_events.EventEmitter {
		static #onAddressChangedEvent = 'onAddressChanged';
		static #onStateChangedEvent = 'onStateChanged';
		#address;
		#addressFormat;
		#mode;
		#fields = [];
		#languageId;
		#container;
		#state;
		constructor(props) {
			super(props);
			this.setEventNamespace('BX.Location.Widget.Fields');
			if (!(props.addressFormat instanceof location_core.Format)) {
				BX.debug('addressFormat must be instance of Format');
			}
			this.#addressFormat = props.addressFormat;
			this.#languageId = props.languageId;
			this.#initFields();
		}
		#initFields() {
			for (let type in this.#addressFormat.fieldCollection.fields) {
				if (!this.#addressFormat.fieldCollection.fields.hasOwnProperty(type)) {
					continue;
				}
				let formatField = this.#addressFormat.fieldCollection.fields[type];
				let field = new Field({
					title: formatField.name,
					type: formatField.type,
					sort: formatField.sort
				});
				field.subscribeOnValueChangedEvent(event => {
					this.#onFieldChanged(field);
				});
				field.subscribeOnStateChangedEvent(event => {
					let data = event.getData();
					this.#setState(data.state);
				});
				this.#fields.push(field);
			}
			this.#fields.sort((a, b) => {
				return a.sort - b.sort;
			});
		}
		render(props) {
			if (props.address && !(props.address instanceof location_core.Address)) {
				BX.debug('props.address must be instance of Address');
			}
			this.#address = props.address;
			if (!location_core.ControlMode.isValid(props.mode)) {
				BX.debug('props.mode must be valid ControlMode');
			}
			this.#mode = props.mode;
			if (!main_core.Type.isDomNode(props.container)) {
				BX.debug('props.container must be dom node');
			}
			this.#container = props.container;
			for (let field of this.#fields) {
				let value = this.#address ? this.#address.getFieldValue(field.type) : '';
				if (this.#mode === location_core.ControlMode.view && !value) {
					continue;
				}
				let item = field.render({
					value: value,
					mode: this.#mode
				});
				this.#container.appendChild(item);
			}
		}
		#onFieldChanged(field) {
			if (!this.#address) {
				this.#address = new location_core.Address({
					languageId: this.#languageId
				});
			}
			this.#address.setFieldValue(field.type, field.value);
			this.emit(Fields.#onAddressChangedEvent, {
				address: this.#address,
				changedField: field
			});
		}
		set address(address) {
			if (address && !(address instanceof location_core.Address)) {
				BX.debug('address must be instance of Address');
			}
			this.#address = address;
			for (let field of this.#fields) {
				field.value = this.#address ? this.#address.getFieldValue(field.type) : '';
			}
		}
		subscribeOnAddressChangedEvent(listener) {
			this.subscribe(Fields.#onAddressChangedEvent, listener);
		}
		destroy() {
			main_core.Event.unbindAll(this);
			for (let field of this.#fields) {
				field.destroy();
			}
			main_core.Dom.clean(this.#container);
		}
		get state() {
			return this.#state;
		}
		#setState(state) {
			this.#state = state;
			this.emit(Fields.#onStateChangedEvent, {
				state: this.#state
			});
		}
		subscribeOnStateChangedEvent(listener) {
			this.subscribe(Fields.#onStateChangedEvent, listener);
		}
	}

	/**
	 * Complex address widget
	 */
	class MapFeature extends BaseFeature {
		#map = null;
		#mapBindElement = null;
		#addressWidget = null;
		constructor(props) {
			super(props);
			if (!(props.map instanceof MapPopup)) {
				BX.debug('props.map must be instance of MapPopup');
			}
			this.#map = props.map;
			this.#map.onChangedEventSubscribe(event => {
				const data = event.getData();
				this.#addressWidget.setAddressByFeature(data.address, this);
			});
		}
		showMap(useUserLocation = false) {
			if (!this.#map.isShown()) {
				this.#map.show(useUserLocation);
			}
		}
		closeMap() {
			if (this.#map.isShown()) {
				this.#map.close();
			}
			this.#map.bindelement = this.#mapBindElement;
		}
		resetView() {
			this.closeMap();
		}

		/**
		 * Render Widget
		 * @param {Object} props
		 */
		render(props) {
			if (!main_core.Type.isDomNode(props.mapBindElement)) {
				BX.debug('props.mapBindElement  must be instance of Element');
			}
			this.#mapBindElement = props.mapBindElement;
			this.#map.render({
				bindElement: props.mapBindElement,
				address: this.#addressWidget.address,
				mode: this.#addressWidget.mode
			});
		}
		setAddress(address) {
			if (this.addressWidget.state === State.DATA_INPUTTING) {
				return;
			}
			this.#map.address = address;
		}
		setAddressWidget(addressWidget) {
			this.#addressWidget = addressWidget;
		}
		setMode(mode) {
			this.#map.mode = mode;
		}
		destroy() {
			this.#map.destroy();
			this.#map = null;
		}
		get map() {
			return this.#map;
		}
		get addressWidget() {
			return this.#addressWidget;
		}
		get mapBindElement() {
			return this.#mapBindElement;
		}
	}

	/**
	 * Complex address widget
	 */
	class AutocompleteFeature extends BaseFeature {
		static searchStartedEvent = 'searchStarted';
		static searchCompletedEvent = 'searchCompleted';
		static showOnMapClickedEvent = 'showOnMapClicked';
		#autocomplete;
		#addressWidget = null;
		constructor(props) {
			super(props);
			if (!(props.autocomplete instanceof Autocomplete)) {
				BX.debug('props.autocomplete  must be instance of Autocomplete');
			}
			this.#autocomplete = props.autocomplete;
			this.#autocomplete.onAddressChangedEventSubscribe(event => {
				const data = event.getData();
				this.#addressWidget.setAddressByFeature(data.address, this, data.excludeSetAddressFeatures, data.options);
			});
			this.#autocomplete.onStateChangedEventSubscribe(event => {
				const data = event.getData();
				this.#addressWidget.setStateByFeature(data.state);
			});
			this.#autocomplete.onSearchStartedEventSubscribe(event => {
				const data = event.getData();
				this.#addressWidget.emitFeatureEvent({
					feature: this,
					eventCode: AutocompleteFeature.searchStartedEvent,
					payload: data
				});
			});
			this.#autocomplete.onSearchCompletedEventSubscribe(event => {
				const data = event.getData();
				this.#addressWidget.emitFeatureEvent({
					feature: this,
					eventCode: AutocompleteFeature.searchCompletedEvent,
					payload: data
				});
			});
			this.#autocomplete.onShowOnMapClickedEventSubscribe(event => {
				const data = event.getData();
				this.#addressWidget.emitFeatureEvent({
					feature: this,
					eventCode: AutocompleteFeature.showOnMapClickedEvent,
					payload: data
				});
			});
		}
		resetView() {
			this.#autocomplete.closePrompt();
		}
		render(props) {
			if (this.#addressWidget.mode === location_core.ControlMode.edit) {
				this.#autocomplete.render({
					inputNode: this.#addressWidget.inputNode,
					menuNode: props.autocompleteMenuElement,
					address: this.#addressWidget.address,
					mode: this.#addressWidget.mode
				});
			}
		}
		setAddress(address) {
			this.#autocomplete.address = address;
		}
		setAddressWidget(addressWidget) {
			this.#addressWidget = addressWidget;
		}
		destroy() {
			this.#autocomplete.destroy();
			this.#autocomplete = null;
		}
	}

	/**
	 * Fields widget feature
	 */
	class FieldsFeature extends BaseFeature {
		#fields;
		#addressWidget = null;
		constructor(props) {
			super(props);
			if (!(props.fields instanceof Fields)) {
				BX.debug('props.Fields must be instance of Fields');
			}
			this.#fields = props.fields;
			this.#fields.subscribeOnAddressChangedEvent(event => {
				let data = event.getData();
				this.#addressWidget.setAddressByFeature(data.address, this);
			});
			this.#fields.subscribeOnStateChangedEvent(event => {
				let data = event.getData();
				this.#addressWidget.setStateByFeature(data.state);
			});
		}
		render(props) {
			if (this.#addressWidget.mode === location_core.ControlMode.edit) {
				if (!main_core.Type.isDomNode(props.fieldsContainer)) {
					BX.debug('props.fieldsContainer  must be instance of Element');
				}
				this.#fields.render({
					address: this.#addressWidget.address,
					mode: this.#addressWidget.mode,
					container: props.fieldsContainer
				});
			}
		}
		setAddressWidget(addressWidget) {
			this.#addressWidget = addressWidget;
		}
		setAddress(address) {
			this.#fields.address = address;
		}
		setMode(mode) {
			this.#fields.mode = mode;
		}
		destroy() {
			this.#fields.destroy();
			this.#fields = null;
		}
	}

	/**
	 * Map feature for the address widget with auto map opening / closing behavior
	 */
	class MapFeatureAuto extends MapFeature {
		#showMapTimerId = null;
		#showMapDelay = 700;
		#closeMapTimerId = null;
		#closeMapDelay = 800;
		#isDestroyed = false;

		/**
		 * Render Widget
		 * @param {AddressRenderProps} props
		 */
		render(props) {
			super.render(props);
			this.addressWidget.controlWrapper.addEventListener('click', this.#onControlWrapperClick.bind(this));
			this.addressWidget.controlWrapper.addEventListener('mouseover', this.#processOnMouseOver.bind(this));
			this.addressWidget.controlWrapper.addEventListener('mouseout', this.#processOnMouseOut.bind(this));
			document.addEventListener('click', this.#onDocumentClick.bind(this));
			this.map.onMouseOverSubscribe(this.#processOnMouseOver.bind(this));
			this.map.onMouseOutSubscribe(this.#processOnMouseOut.bind(this));
		}

		// eslint-disable-next-line no-unused-vars
		#onControlWrapperClick(event) {
			if (this.#isDestroyed) {
				return;
			}
			if (this.addressWidget.mode === location_core.ControlMode.view) {
				if (this.map.isShown()) {
					this.closeMap();
				} else {
					clearTimeout(this.#showMapTimerId);
				}
			} else if (this.addressWidget.mode === location_core.ControlMode.edit && this._saveResourceStrategy === false) {
				if (this.addressWidget.address && !this.map.isShown() && event.target === this.addressWidget.inputNode) {
					this.showMap();
				}
			}
		}
		#onDocumentClick(event) {
			if (this.#isDestroyed) {
				return;
			}
			if (this.addressWidget.inputNode !== event.target) {
				this.closeMap();
			}
		}
		#processOnMouseOver() {
			if (this.#isDestroyed) {
				return;
			}
			clearTimeout(this.#showMapTimerId);
			clearTimeout(this.#closeMapTimerId);
			if (this.addressWidget.mode !== location_core.ControlMode.view) {
				return;
			}
			if (this.addressWidget.address && !this.map.isShown()) {
				this.#showMapTimerId = setTimeout(() => {
					this.showMap();
				}, this.#showMapDelay);
			}
		}
		#processOnMouseOut() {
			if (this.#isDestroyed) {
				return;
			}
			clearTimeout(this.#showMapTimerId);
			clearTimeout(this.#closeMapTimerId);
			if (this.addressWidget.mode !== location_core.ControlMode.view) {
				return;
			}
			if (this.addressWidget.mode === location_core.ControlMode.view && this.map.isShown()) {
				this.#closeMapTimerId = setTimeout(() => {
					this.closeMap();
				}, this.#closeMapDelay);
			}
		}
		setAddress(address) {
			if (!address) {
				this.closeMap();
			}
			this.map.address = address;
			if (address && this.addressWidget.state !== State.DATA_SUPPOSED) {
				this.showMap();
			}
		}
		destroy() {
			if (this.#isDestroyed) {
				return;
			}
			document.removeEventListener('click', this.#onDocumentClick);
			if (this.addressWidget.controlWrapper) {
				this.addressWidget.controlWrapper.removeEventListener('click', this.#onControlWrapperClick);
				this.addressWidget.controlWrapper.removeEventListener('mouseover', this.#processOnMouseOver);
				this.addressWidget.controlWrapper.removeEventListener('mouseout', this.#processOnMouseOut);
			}
			this.#showMapTimerId = null;
			this.#closeMapTimerId = null;
			super.destroy();
			this.#isDestroyed = true;
		}
	}

	/**
	 * Props type for the main fabric method
	 */

	/**
	 * Factory class with a set of tools for the address widget creation
	 */
	class Factory {
		/**
		 * Main factory method
		 * @param {FactoryCreateAddressWidgetProps} props
		 * @returns {Address}
		 */
		createAddressWidget(props) {
			const sourceCode = props.sourceCode || BX.message('LOCATION_WIDGET_SOURCE_CODE');
			const sourceParams = props.sourceParams || BX.message('LOCATION_WIDGET_SOURCE_PARAMS');
			const languageId = props.languageId || BX.message('LOCATION_WIDGET_LANGUAGE_ID');
			const sourceLanguageId = props.sourceLanguageId || BX.message('LOCATION_WIDGET_SOURCE_LANGUAGE_ID');
			const userLocationPoint = new location_core.Location(JSON.parse(BX.message('LOCATION_WIDGET_USER_LOCATION_POINT')));
			const addressFormat = props.addressFormat || new location_core.Format(JSON.parse(BX.message('LOCATION_WIDGET_DEFAULT_FORMAT')));
			const presetLocationsProvider = props.presetLocationsProvider ? props.presetLocationsProvider : () => {
				return props.presetLocationList ? props.presetLocationList : [];
			};
			const features = [];
			if (!props.useFeatures || props.useFeatures.fields !== false) {
				features.push(this.createFieldsFeature({
					addressFormat,
					languageId
				}));
			}
			let source = null;
			if (sourceCode && sourceParams) {
				try {
					source = location_source.Factory.create(sourceCode, languageId, sourceLanguageId, sourceParams);
				} catch (e) {
					if (e instanceof location_core.SourceCreationError) {
						source = null;
					} else {
						throw e;
					}
				}
			}
			let mapFeature = null;
			if (source) {
				if (!props.useFeatures || props.useFeatures.autocomplete !== false) {
					features.push(this.createAutocompleteFeature({
						languageId,
						addressFormat,
						source,
						userLocationPoint: userLocationPoint,
						presetLocationsProvider
					}));
				}
				if (!props.useFeatures || props.useFeatures.map !== false) {
					const showPhotos = !!sourceParams.showPhotos;
					const useGeocodingService = !!sourceParams.useGeocodingService;
					const DEFAULT_THUMBNAIL_HEIGHT = 80;
					const DEFAULT_THUMBNAIL_WIDTH = 150;
					const DEFAULT_MAX_PHOTO_COUNT = showPhotos ? 5 : 0;
					const DEFAULT_MAP_BEHAVIOR = 'auto';
					mapFeature = this.createMapFeature({
						addressFormat,
						source,
						useGeocodingService,
						popupOptions: props.popupOptions,
						popupBindOptions: props.popupBindOptions,
						thumbnailHeight: props.thumbnailHeight || DEFAULT_THUMBNAIL_HEIGHT,
						thumbnailWidth: props.thumbnailWidth || DEFAULT_THUMBNAIL_WIDTH,
						maxPhotoCount: props.maxPhotoCount || DEFAULT_MAX_PHOTO_COUNT,
						mapBehavior: props.mapBehavior || DEFAULT_MAP_BEHAVIOR,
						userLocationPoint: userLocationPoint
					});
					features.push(mapFeature);
				}
			}
			const widget = new Address({
				features,
				address: props.address,
				mode: props.mode,
				addressFormat,
				languageId
			});
			if (mapFeature) {
				widget.subscribeOnFeatureEvent(event => {
					const data = event.getData();
					if (data.feature instanceof AutocompleteFeature && data.eventCode === AutocompleteFeature.showOnMapClickedEvent) {
						mapFeature.showMap(true);
					}
				});
			}
			return widget;
		}
		createFieldsFeature(props) {
			const fields = new Fields({
				addressFormat: props.addressFormat,
				languageId: props.languageId
			});
			return new FieldsFeature({
				fields
			});
		}
		createAutocompleteFeature(props) {
			const autocomplete = new Autocomplete({
				sourceCode: props.source.sourceCode,
				languageId: props.languageId,
				addressFormat: props.addressFormat,
				autocompleteService: props.source.autocompleteService,
				userLocationPoint: props.userLocationPoint,
				presetLocationsProvider: props.presetLocationsProvider
			});
			return new AutocompleteFeature({
				autocomplete
			});
		}
		createMapFeature(props) {
			let popupOptions = {
				cacheable: true,
				closeByEsc: true,
				className: `location-popup-window location-source-${props.source.sourceCode}`,
				animation: 'fading',
				angle: true,
				bindOptions: props.popupBindOptions
			};
			if (props.popupOptions) {
				popupOptions = Object.assign(popupOptions, props.popupOptions);
			}
			const popup = new Popup(popupOptions);
			let gallery = null;
			if (props.maxPhotoCount > 0) {
				gallery = new Gallery({
					photoService: props.source.photoService,
					thumbnailHeight: props.thumbnailHeight,
					thumbnailWidth: props.thumbnailWidth,
					maxPhotoCount: props.maxPhotoCount
				});
			}
			const mapFeatureProps = {
				saveResourceStrategy: props.source.sourceCode === location_google.Google.code,
				map: new MapPopup({
					addressFormat: props.addressFormat,
					map: props.source.map,
					popup: popup,
					gallery: gallery,
					locationRepository: new location_core.LocationRepository(),
					geocodingService: props.useGeocodingService ? props.source.geocodingService : null,
					userLocationPoint: props.userLocationPoint
				})
			};
			let result;
			if (props.mapBehavior === 'manual') {
				result = new MapFeature(mapFeatureProps);
			} else {
				result = new MapFeatureAuto(mapFeatureProps);
			}
			return result;
		}
	}

	class Switch extends main_core_events.EventEmitter {
		static STATE_OFF = 0;
		static STATE_ON = 1;
		static #onToggleEvent = "onToggleEvent";
		#state;
		#titleContainer;
		#titles = ['on', 'off'];
		constructor(props = {}) {
			super();
			this.setEventNamespace('BX.Location.Widget.Switch');
			this.#state = props.state;
			this.#titles = props.titles;
		}
		set state(state) {
			this.#state = state;
			if (this.#titleContainer) {
				this.#titleContainer.innerHTML = this.#getTitle();
			}
		}
		get state() {
			return this.#state;
		}
		#getTitle() {
			return this.#titles[this.#state];
		}
		render(mode) {
			this.#titleContainer = main_core.Tag.render`			
			<span class="ui-link ui-link-secondary ui-entity-editor-block-title-link">
				${this.#getTitle()}
			</span>`;
			this.#titleContainer.addEventListener('click', event => {
				this.state = this.#state === Switch.STATE_OFF ? Switch.STATE_ON : Switch.STATE_OFF;
				this.emit(Switch.#onToggleEvent, {
					state: this.#state
				});
				event.stopPropagation();
				return false;
			});
			this.#titleContainer.addEventListener('mouseover', event => {
				event.stopPropagation();
			});
			return this.#titleContainer;
		}
		subscribeOnToggleEventSubscribe(listener) {
			this.subscribe(Switch.#onToggleEvent, listener);
		}
	}

	class Icon extends main_core_events.EventEmitter {
		static #onClickEvent = 'onClick';
		static TYPE_CLEAR = 'clear';
		static TYPE_SEARCH = 'search';
		static TYPE_LOADER = 'loader';
		#type = Icon.TYPE_SEARCH;
		#domNode;
		constructor() {
			super();
			this.setEventNamespace('BX.Location.Widget.Icon');
		}
		set type(type) {
			this.#type = type;
			if (this.#domNode) {
				this.#domNode.className = this.#getClassByType(this.#type);
			}
		}
		#getClassByType(iconType) {
			let iconClass = '';
			if (iconType === Icon.TYPE_CLEAR) {
				iconClass = "ui-ctl-after ui-ctl-icon-btn ui-ctl-icon-clear";
			} else if (iconType === Icon.TYPE_SEARCH) {
				iconClass = "ui-ctl-after ui-ctl-icon-search";
			} else if (iconType === Icon.TYPE_LOADER) {
				iconClass = "ui-ctl-after ui-ctl-icon-loader";
			} else {
				BX.debug('Wrong icon type');
			}
			return iconClass;
		}
		render(props) {
			this.#type = props.type;
			this.#domNode = main_core.Tag.render`<div class="${this.#getClassByType(this.#type)}"></div>`;
			this.#domNode.addEventListener('click', e => {
				this.emit(Icon.#onClickEvent);
			});
			return this.#domNode;
		}
		subscribeOnClickEvent(listener) {
			this.subscribe(Icon.#onClickEvent, listener);
		}
	}

	/**
	 * Address field widget for the ui.entity-editor
	 */
	class UIAddress extends BX.UI.EntityEditorField {
		constructor(props) {
			super(props);
			this._input = null;
			this._inputIcon = null;
			this._hiddenInput = null;
			this._innerWrapper = null;
			this._addressWidget = null;
			this._addressFieldsContainer = null;
		}
		static create(id, settings) {
			const self = new UIAddress();
			self.initialize(id, settings);
			return self;
		}
		initialize(id, settings) {
			super.initialize(id, settings);
			const value = this.getValue();
			let address = null;
			if (main_core.Type.isStringFilled(value)) {
				try {
					address = new location_core.Address(JSON.parse(value));
				} catch (e) {
					BX.debug('Cant parse address value');
					return;
				}
			}
			const widgetFactory = new Factory();
			this._addressWidget = widgetFactory.createAddressWidget({
				address: address,
				mode: this._mode === BX.UI.EntityEditorMode.edit ? location_core.ControlMode.edit : location_core.ControlMode.view,
				popupBindOptions: {
					position: 'right'
				}
			});
			this._addressWidget.subscribeOnStateChangedEvent(this.#onAddressWidgetChangedState.bind(this));
			this._addressWidget.subscribeOnAddressChangedEvent(this.#onAddressChanged.bind(this));
			this._fieldsSwitch = new Switch({
				state: Switch.STATE_OFF,
				titles: [BX.message('LOCATION_WIDGET_AUI_MORE'), BX.message('LOCATION_WIDGET_AUI_BRIEFLY')]
			});
			this._fieldsSwitch.subscribeOnToggleEventSubscribe(this.#onFieldsSwitchToggle.bind(this));
		}
		#onIconClick() {
			if (this._input.value !== '') {
				this._input.value = '';
				this._addressWidget.address = null;
				this._inputIcon.type = Icon.TYPE_SEARCH;
			}
			if (this.hasError()) {
				this.clearError();
			}
		}
		#onFieldsSwitchToggle(event) {
			const data = event.getData();
			const state = data.state;
			if (state === Switch.STATE_OFF) {
				this.#hideFields();
			} else {
				this.#showFields();
			}
			this._addressWidget.resetView();
		}
		focus() {
			if (!this._input) {
				return;
			}
			BX.focus(this._input);
			BX.UI.EditorTextHelper.getCurrent().setPositionAtEnd(this._input);
		}
		#hideFields() {
			if (this._addressFieldsContainer) {
				this._addressFieldsContainer.classList.remove('visible');
			}
		}
		#showFields() {
			if (this._addressFieldsContainer) {
				this._addressFieldsContainer.classList.add('visible');
			}
		}
		#onAddressWidgetChangedState(event) {
			const data = event.getData();
			data.state;
			let iconType;
			if (data.state === location_widget.State.DATA_LOADING) {
				iconType = Icon.TYPE_LOADER;
			} else {
				if (data.state === location_widget.State.DATA_INPUTTING) {
					this.markAsChanged();
				}
				iconType = UIAddress.#chooseInputIconTypeByAddress(this.#getAddress());
			}
			this._inputIcon.type = iconType;
		}
		getModeSwitchType(mode) {
			let result = BX.UI.EntityEditorModeSwitchType.common;
			if (mode === BX.UI.EntityEditorMode.edit) {
				// eslint-disable-next-line no-bitwise
				result |= BX.UI.EntityEditorModeSwitchType.button | BX.UI.EntityEditorModeSwitchType.content;
			}
			return result;
		}
		doSetMode(mode) {
			this._addressWidget.mode = mode === BX.UI.EntityEditorMode.edit ? location_core.ControlMode.edit : location_core.ControlMode.view;
			this._fieldsSwitch.state = Switch.STATE_OFF;
		}
		getContentWrapper() {
			return this._innerWrapper;
		}
		#onAddressChanged(event) {
			const data = event.getData();
			const address = data.address;
			if (this._hiddenInput) {
				this._hiddenInput.value = address ? address.toJson() : '';
				this.markAsChanged();
			}
			if (this._inputIcon) {
				this._inputIcon.type = UIAddress.#chooseInputIconTypeByAddress(address);
			}
		}
		save() {
			if (!this.isEditable()) {
				return;
			}
			const address = this.#getAddress();
			this._model.setField(this.getName(), address ? address.toJson() : '');
			this._addressWidget.resetView();
		}
		showError(error, anchor) {
			super.showError.apply(this, [error, anchor]);
			if (this._input) {
				BX.addClass(this._inputContainer, 'ui-ctl-danger');
			}
		}
		clearError() {
			super.clearError.apply(this);
			if (this._input) {
				BX.removeClass(this._inputContainer, 'ui-ctl-danger');
			}
		}
		doClearLayout(options) {
			this._input = null;
			this._innerWrapper = null;
			this._inputContainer = null;
			this._addressFieldsContainer = null;
			this._inputIcon = null;
			this._hiddenInput = null;
			main_core.Dom.clean(this._innerWrapper);
		}
		validate(result) {
			if (!(this._mode === BX.UI.EntityEditorMode.edit && this._input)) {
				throw Error('BX.Location.UIAddress. Invalid validation context');
			}
			this.clearError();
			if (this.hasValidators()) {
				return this.executeValidators(result);
			}
			const isValid = !this.isRequired() || BX.util.trim(this._input.value) !== '';
			if (!isValid) {
				result.addError(BX.UI.EntityValidationError.create({
					field: this
				}));
				this.showRequiredFieldError(this._input);
			}
			return isValid;
		}
		getRuntimeValue() {
			return this._mode === BX.UI.EntityEditorMode.edit ? this.#getAddress() : null;
		}
		static #chooseInputIconTypeByAddress(address) {
			return address ? Icon.TYPE_CLEAR : Icon.TYPE_SEARCH;
		}
		#convertAddressToString(address) {
			if (!address) {
				return '';
			}
			return address.toString(this._addressWidget.addressFormat);
		}
		#getAddress() {
			return this._addressWidget.address;
		}
		layout(options) {
			if (this._hasLayout) {
				return;
			}
			this.ensureWrapperCreated({
				classNames: ['ui-entity-card-content-block-field-phone']
			});
			this.adjustWrapper();
			const title = this.getTitle();
			if (this.isDragEnabled()) {
				this._wrapper.appendChild(this.createDragButton());
			}
			const addressWidgetParams = {};
			if (this._mode === BX.UI.EntityEditorMode.edit) {
				this._wrapper.appendChild(this.createTitleNode(title));
				this._input = main_core.Tag.render`<input class="ui-ctl-element ui-ctl-textbox" value="" type="text" autocomplete="off" name="${`${this.getName()}_STRING`}">`;
				this._hiddenInput = main_core.Tag.render`<input value='${this.getValue()}' type="hidden" name="${this.getName()}">`;
				this._inputIcon = new Icon();
				this._inputIcon.subscribeOnClickEvent(this.#onIconClick.bind(this));
				const inputIconNode = this._inputIcon.render({
					type: UIAddress.#chooseInputIconTypeByAddress(this.#getAddress())
				});
				this._inputContainer = main_core.Tag.render`<div class="ui-ctl ui-ctl-w100 ui-ctl-after-icon">${inputIconNode}${this._input}${this._hiddenInput}</div>`;
				this._titleWrapper.appendChild(main_core.Tag.render`${this._fieldsSwitch.render(this._mode)}`);
				this._innerWrapper = main_core.Tag.render`						    
				<div class="location-search-control-block">					
					${this._inputContainer}
				</div>`;
				addressWidgetParams.inputNode = this._input;
				addressWidgetParams.mapBindElement = inputIconNode;
				this._addressFieldsContainer = main_core.Tag.render`<div class="location-fields-control-block"></div>`;
				if (this._fieldsSwitch.state === Switch.STATE_ON) {
					this._addressFieldsContainer.classList.add('visible');
				}
				addressWidgetParams.fieldsContainer = this._addressFieldsContainer;
				this._innerWrapper.appendChild(this._addressFieldsContainer);
			} else
				// if(this._mode === BX.UI.EntityEditorMode.view)
				{
					this._wrapper.appendChild(this.createTitleNode(title));
					let addressStringNode;
					if (this.hasContentToDisplay()) {
						const addressString = this.#convertAddressToString(this.#getAddress());
						addressStringNode = main_core.Tag.render`<span class="ui-link ui-link-dark ui-link-dotted">${addressString}</span>`;
						this._innerWrapper = main_core.Tag.render`
					<div class="location-search-control-block">
						<div class="ui-entity-editor-content-block-text">
							${addressStringNode}														
						</div>
					</div>`;
						addressWidgetParams.mapBindElement = addressStringNode;
					} else {
						this._innerWrapper = main_core.Tag.render`<div class="location-search-control-block">
					${BX.message('UI_ENTITY_EDITOR_FIELD_EMPTY')}
				</div>`;
						addressWidgetParams.mapBindElement = this._innerWrapper;
					}
				}
			addressWidgetParams.controlWrapper = this._innerWrapper;
			this._addressWidget.render(addressWidgetParams);
			this._wrapper.appendChild(this._innerWrapper);
			this._addressWidget.subscribeOnErrorEvent(this.errorListener.bind(this));
			if (this.isContextMenuEnabled()) {
				this._wrapper.appendChild(this.createContextMenuButton());
			}
			if (this.isDragEnabled()) {
				this.initializeDragDropAbilities();
			}
			this.registerLayout(options);
			this._hasLayout = true;
		}
		errorListener(event) {
			const data = event.getData();
			const errors = data.errors;
			if (this._inputIcon) {
				this._inputIcon.type = Icon.TYPE_CLEAR;
			}
			if (!main_core.Type.isArray(errors)) {
				return;
			}

			// todo: this.showError supports only one error
			errors.forEach(error => {
				let message;
				if (error.message) {
					message = error.message;
				} else {
					message = BX.message('LOCATION_WIDGET_AUI_UNKNOWN_ERROR');
				}
				if (error.code) {
					message += ` [${error.code}]`;
				}
				this.showError(message);
			});
		}
		processModelChange(params) {
			if (BX.prop.get(params, 'originator', null) === this) {
				return;
			}
			if (!BX.prop.getBoolean(params, 'forAll', false) && BX.prop.getString(params, 'name', '') !== this.getName()) {
				return;
			}
			this.refreshLayout();
		}
		static registerField() {
			if (typeof BX.UI.EntityEditorControlFactory !== 'undefined') {
				BX.UI.EntityEditorControlFactory.registerFactoryMethod('address', UIAddress.registerFieldMethod);
			} else {
				BX.addCustomEvent('BX.UI.EntityEditorControlFactory:onInitialize', (params, eventArgs) => {
					eventArgs.methods.address = UIAddress.registerFieldMethod;
				});
			}
		}
		static registerFieldMethod(type, controlId, settings) {
			let result = null;
			if (type === 'address') {
				result = UIAddress.create(controlId, settings);
			}
			return result;
		}
	}

	// Register fields for ui.entity-editor
	UIAddress.registerField();

	exports.Address = Address;
	exports.AutocompleteFeature = AutocompleteFeature;
	exports.BaseFeature = BaseFeature;
	exports.Factory = Factory;
	exports.FieldsFeature = FieldsFeature;
	exports.MapFeature = MapFeature;
	exports.State = State;
	exports.UIAddress = UIAddress;

})(this.BX.Location.Widget = this.BX.Location.Widget || {}, BX, BX.Event, BX.Location.Core, BX.Main, window, BX.Location.Google, BX.Location.Source, BX, BX.Location.Widget);
//# sourceMappingURL=widget.bundle.js.map
