import {Vue} from 'ui.vue';
import {ajax} from 'main.core';
import {Manager} from 'salescenter.manager';
import {Ears} from 'ui.ears';
import StringControl from './properties/string';
import AddressControl from './properties/address';
import CheckboxService from './services/checkbox';
import DropdownService from './services/dropdown';
import { revealCarouselItem } from './carousel-focus';
import { Popup } from 'salescenter.component.stage-block.hint';
import {Tag, Text} from 'main.core';
import {Loc} from 'main.core';
import 'currency';
import { announceError, announceValue } from 'salescenter.a11y';

import 'ui.design-tokens';
import 'ui.fonts.opensans';
import './css/deliveryselector.css';

// An option chosen by a click or a key is applied at once; the price is calculated after the choices stop.
const CHOICE_CALCULATION_DELAY = 500;

let instanceCounter = 0;

const DeliverySelector = {
	components: {
		/**
		 * Properties Control Types
		 */
		'ADDRESS-control': AddressControl,
		'STRING-control': StringControl,
		/**
		 * Extra Services Control Types
		 */
		'checkbox-service': CheckboxService,
		'dropdown-service': DropdownService,
	},
	props: {
		initDeliveryServiceId: {required: false},
		initRelatedServicesValues: {required: false},
		initRelatedPropsValues: {required: false},
		initRelatedPropsOptions: {required: false},
		initResponsibleId: {default: null, required: false},
		initEnteredDeliveryPrice: {required: false},
		personTypeId: {required: true},
		action: {type: String, required: true },
		actionData: {type: Object, required: true },
		externalSum: {required: true},
		externalSumLabel: {type: String, required: true},
		currency: {type: String, required: true},
		currencySymbol: {type: String, required: true},
		availableServices: {type: [Object, Array], required: true},
		excludedServiceIds: {type: Array, required: true},
	},
	data()
	{
		return {
			/**
			 * Selected Service
			 */
			selectedDeliveryService: null,
			deliveryServices: [],

			/**
			 * Props
			 */
			relatedProps: [],
			relatedPropsOfAddressType: [],
			relatedPropsOfOtherTypes: [],
			relatedPropsValues: {},

			/**
			 * Extra Services
			 */
			relatedServices: [],
			relatedServicesValues: {},

			/**
			 * Prices
			 */
			estimatedDeliveryPrice: null,
			enteredDeliveryPrice: null,
			loadErrors: [],
			/**
			 * Responsible User
			 */
			responsibleUser: null,

			/**
			 * Processing Indicators
			 */
			isCalculated: false,
			isCalculating: false,

			calculateErrors: [],
			announcedDeliveryPrice: null,
			isChoiceCalculationPending: false,

			restrictionsHintPopup: null,
		};
	},
	methods: {
		initialize()
		{
			ajax.runAction(
				'salescenter.deliveryselector.getinitializationdata',
				{data: {
						personTypeId: this.personTypeId,
						responsibleId: this.initResponsibleId,
						excludedServiceIds: this.excludedServiceIds
					}}
			).then((result) => {
				/**
				 * Delivery services
				 */

				this.deliveryServices = result.data.services;

				if (this.deliveryServices.length > 0)
				{
					let initDeliveryServiceId = this.selectedDeliveryService
						? this.selectedDeliveryService.id
						: (this.initDeliveryServiceId ? this.initDeliveryServiceId : null);

					if (initDeliveryServiceId)
					{
						for (let deliveryService of this.deliveryServices)
						{
							if (deliveryService.id == initDeliveryServiceId)
							{
								this.onDeliveryServiceChanged(deliveryService, true);
								break;
							}

							for (let profile of deliveryService.profiles)
							{
								if (profile.id == initDeliveryServiceId)
								{
									this.onDeliveryServiceChanged(profile, true);
									break;
								}
							}
						}
					}
				}

				/**
				 * Related props
				 */
				let relatedProps = result.data.properties;

				/**
				 * Setting default values to related props
				 */
				for (let relatedProp of relatedProps)
				{
					let initValue = null;

					if (this.initRelatedPropsValues
						&& this.initRelatedPropsValues.hasOwnProperty(relatedProp.id)
					)
					{
						initValue = this.initRelatedPropsValues[relatedProp.id];
					}
					else if (relatedProp.initValue)
					{
						initValue = relatedProp.initValue;
					}

					if (initValue !== null)
					{
						initValue = (typeof initValue === 'object') ? JSON.stringify(initValue) : initValue;

						Vue.set(this.relatedPropsValues, relatedProp.id, initValue);
					}
				}

				this.relatedProps = relatedProps;
				this.relatedPropsOfAddressType = this.relatedProps.filter((item) => item.type === 'ADDRESS');
				this.relatedPropsOfOtherTypes = this.relatedProps.filter((item) => item.type !== 'ADDRESS');

				/**
				 * Related services
				 */
				let relatedServices = result.data.extraServices;

				for (let relatedService of relatedServices)
				{
					let initValue = null;

					if (this.initRelatedServicesValues
						&& this.initRelatedServicesValues.hasOwnProperty(relatedService.id)
					)
					{
						initValue = this.initRelatedServicesValues[relatedService.id];
					}
					else if (relatedService.initValue)
					{
						initValue = relatedService.initValue;
					}

					if (initValue !== null)
					{
						Vue.set(this.relatedServicesValues, relatedService.id, initValue);
					}
				}
				this.relatedServices = relatedServices;

				/**
				 * Responsible
				 */
				this.responsibleUser = result.data.responsible;

				/**
				 * Misc
				 */
				this._userPageTemplate = result.data.userPageTemplate;

				this._deliverySettingsUrl = result.data.deliverySettingsUrl;

				/**
				 *
				 */
				if (this.initEnteredDeliveryPrice !== null)
				{
					this.enteredDeliveryPrice = this.initEnteredDeliveryPrice;
				}

				(new Ears({
					container: this.$refs['delivery-methods'],
					smallSize: true,
					noScrollbar: true
				})).init();

				this.emitChange();
				this.recalculateRelatedServiceAvailabilities();
			}).catch((result) => {
				this.loadErrors = (result?.errors ?? []).map((item) => item.message).filter(Boolean);
				announceError(this.loadErrors.join(' '));
			});
		},
		calculate()
		{
			if (!this.isCalculatingAllowed)
			{
				return;
			}

			const calculateButton = this.$refs?.calculateButton;
			if (calculateButton && document.activeElement === calculateButton)
			{
				// the button is hidden while the price is calculated, so the focus is returned to it afterwards
				this.shouldRestoreCalculateButtonFocus = true;
			}

			this.isCalculating = true;

			let calculationFinallyCallback = (status, payload) =>
			{
				this.isCalculating = false;
				this.isCalculated = true;
				this.emitChange();
			};

			let actionData = Object.assign(
				{},
				this.actionData,
				{
					deliveryServiceId: this.selectedDeliveryServiceId,
					shipmentPropValues: this.currentRelatedPropsValues,
					deliveryRelatedServiceValues: this.currentRelatedServicesValues,
					deliveryResponsibleId: this.responsibleUser ? this.responsibleUser.id : null,
				}
			);

			ajax.runAction(this.action, {data: actionData}).then((result) => {
				if (this.isChoiceCalculationPending)
				{
					// a newer choice is waiting: the price of the previous option must not be shown or announced
					this.isCalculating = false;
					this.runPendingChoiceCalculation();

					return;
				}

				let deliveryPrice = result.data.deliveryPrice;

				this.estimatedDeliveryPrice = deliveryPrice;
				this.enteredDeliveryPrice = deliveryPrice;

				this.calculateErrors = [];
				calculationFinallyCallback();
				this.announceDeliveryPrice(deliveryPrice);
			}).catch((result) => {
				if (this.isChoiceCalculationPending)
				{
					this.isCalculating = false;
					this.runPendingChoiceCalculation();

					return;
				}

				this.estimatedDeliveryPrice = null;
				this.enteredDeliveryPrice = 0.00;

				this.calculateErrors = result.errors.map((item) => item.message);
				calculationFinallyCallback();
				this.announcedDeliveryPrice = null;
				announceError(this.calculateErrors.join(' '));
			});
		},
		scheduleChoiceCalculation()
		{
			clearTimeout(this.choiceCalculationTimer);
			this.isChoiceCalculationPending = true;
			this.choiceCalculationTimer = setTimeout(() => {
				this.choiceCalculationTimer = null;
				if (!this.isCalculating)
				{
					this.runPendingChoiceCalculation();
				}
			}, CHOICE_CALCULATION_DELAY);
		},
		runPendingChoiceCalculation()
		{
			if (this.choiceCalculationTimer)
			{
				return;
			}

			this.isChoiceCalculationPending = false;
			this.calculate();
		},
		onEnteredDeliveryPriceCommitted()
		{
			this.announceDeliveryPrice(this.deliveryPrice);
		},
		announceDeliveryPrice(price)
		{
			if (price === null || price === undefined || price === '')
			{
				return;
			}

			const priceValue = Number(price);
			if (Number.isNaN(priceValue) || priceValue === this.announcedDeliveryPrice)
			{
				return;
			}

			this.announcedDeliveryPrice = priceValue;
			const formattedPrice = this.toPlainText(`${this.formatMoney(priceValue)} ${this.currencySymbol}`);
			announceValue(Loc.getMessage('SALESCENTER_A11Y_DELIVERY_PRICE_ARIA', { '#PRICE#': formattedPrice }));
		},
		toPlainText(html)
		{
			// the money format and the currency symbol may contain entities and markup
			const text = new DOMParser().parseFromString(html, 'text/html').body.textContent;

			return text.replaceAll(/\s+/g, ' ').trim();
		},
		openChangeResponsibleDialog(event)
		{
			if (this.isSelectorDisabled())
			{
				return;
			}

			let self = this;

			if (typeof(this._userEditor) === 'undefined')
			{
				this._userEditor = new BX.Crm.EntityEditorUserSelector();

				this._userEditor.initialize(
					'deliverySelectorUserEditor',
					{
						callback(item, type, search, bUndeleted)
						{
							self.responsibleUser = {
								id: type.entityId,
								name: type.name,
								photo: type.avatar,
							};
							self.emitChange();
						}
					}
				);
			}

			this._userEditor.open(
				event.target.parentElement
			);
		},
		onDeliveryServiceChanged(deliveryService, selfCall = false)
		{
			if (!selfCall && !this.isServiceSelectable(deliveryService))
			{
				return;
			}

			if (!deliveryService.parentId && deliveryService.profiles.length > 0)
			{
				let firstAvailableProfile;
				for (let profile of deliveryService.profiles)
				{
					if (this.isServiceAvailable(profile))
					{
						firstAvailableProfile = profile;
						break;
					}
				}

				if (firstAvailableProfile)
				{
					this.onDeliveryServiceChanged(firstAvailableProfile, true);
				}
				else
				{
					this.onDeliveryServiceChanged(deliveryService.profiles[0], true);
				}
			}
			else
			{
				this.selectedDeliveryService = deliveryService;
				this.emitChange();
				this.emitServiceChanged();
			}
		},
		onOptionChosen(option)
		{
			const previous = this.selectedDeliveryService;
			this.onDeliveryServiceChanged(option);
			if (this.selectedDeliveryService !== previous)
			{
				this.scheduleChoiceCalculation();
			}
		},
		isNoDeliveryService(service)
		{
			return service['code'] === 'NO_DELIVERY';
		},
		isServiceAvailable(service)
		{
			return this.availableServices.hasOwnProperty(service.id);
		},
		isServiceSelectable(service)
		{
			return !this.isSelectorDisabled() && this.isServiceAvailable(service);
		},
		getRovingTabStop(options, isChecked)
		{
			const selectable = options.filter((option) => this.isServiceSelectable(option));

			return selectable.find((option) => isChecked(option)) ?? selectable[0] ?? null;
		},
		getMethodTabIndex(deliveryService)
		{
			const tabStop = this.getRovingTabStop(
				this.deliveryServices,
				(service) => this.isParentDeliveryServiceSelected(service),
			);

			return tabStop === deliveryService ? 0 : -1;
		},
		getProfileTabStop()
		{
			return this.getRovingTabStop(this.selectedParentServiceProfiles, (item) => this.isProfileSelected(item));
		},
		getProfileTabIndex(profile)
		{
			return this.getProfileTabStop() === profile ? 0 : -1;
		},
		getCarouselTabIndex(hasTabStop)
		{
			// Chrome turns a scroll container without keyboard-focusable content into a Tab stop
			return hasTabStop ? null : -1;
		},
		onOptionKeydown(event, options, option)
		{
			const steps = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
			const step = steps[event.key];
			// Leave browser and system shortcuts such as Alt+ArrowLeft ("back") alone
			if (!step || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
			{
				return;
			}

			event.preventDefault();
			if (this.isSelectorDisabled())
			{
				return;
			}

			const start = options.indexOf(option);
			let next = null;
			for (let shift = 1; shift <= options.length; shift++)
			{
				const position = (start + step * shift) % options.length;
				const candidate = options[position < 0 ? position + options.length : position];
				if (this.isServiceSelectable(candidate))
				{
					next = candidate;
					break;
				}
			}

			if (!next || next === option)
			{
				return;
			}

			this.onDeliveryServiceChanged(next);
			this.scheduleChoiceCalculation();
			event.currentTarget.parentElement.children[options.indexOf(next)]?.focus();
		},
		isServiceProfitable(service)
		{
			return (
				service.hasOwnProperty('tags')
				&& Array.isArray(service.tags)
				&& service.tags.includes('profitable')
			);
		},
		onPropValueChanged(event, relatedProp)
		{
			Vue.set(this.relatedPropsValues, relatedProp.id, event);

			this.emitChange();
			if (relatedProp.isAddressFrom)
			{
				this.emitAddressFromChanged();
			}
		},
		onServiceValueChanged(event, relatedService)
		{
			Vue.set(this.relatedServicesValues, relatedService.id, event);
			this.emitChange();
		},
		responsibleUserClicked()
		{
			if (this.isSelectorDisabled())
			{
				return;
			}

			Manager.openSlider(this.responsibleUserLink);
		},
		emitChange()
		{
			this.$emit('change', this.state);
		},
		emitAddressFromChanged()
		{
			this.$emit('address-from-changed');
		},
		emitServiceChanged()
		{
			this.$emit('delivery-service-changed');
		},
		formatMoney(value)
		{
			return BX.Currency.currencyFormat(value, this.currency, false);
		},
		isNumber: function(event) {
			event = (event) ? event : window.event;
			var charCode = (event.which) ? event.which : event.keyCode;
			if ((charCode > 31 && (charCode < 48 || charCode > 57)) && charCode !== 46) {
				event.preventDefault();
			} else {
				return true;
			}
			return false;
		},
		getPropValue(relatedProp)
		{
			if (!this.relatedPropsValues)
			{
				return null;
			}
			return this.relatedPropsValues.hasOwnProperty(relatedProp.id) ? this.relatedPropsValues[relatedProp.id] : null;
		},
		getPropOptions(relatedProp)
		{
			if (!this.initRelatedPropsOptions)
			{
				return null;
			}
			return this.initRelatedPropsOptions.hasOwnProperty(relatedProp.id) ? this.initRelatedPropsOptions[relatedProp.id] : null;
		},
		getPropName(relatedProp)
		{
			if (relatedProp.isAddressFrom)
			{
				return Loc.getMessage('SALE_DELIVERY_SERVICE_SHIPMENT_ADDRESS_FROM_LABEL');
			}

			if (relatedProp.isAddressTo)
			{
				return Loc.getMessage('SALE_DELIVERY_SERVICE_SHIPMENT_ADDRESS_TO_LABEL');
			}

			return relatedProp.name;
		},
		getServiceValue(relatedService)
		{
			if (!this.relatedServicesValues)
			{
				return null;
			}
			return this.relatedServicesValues.hasOwnProperty(relatedService.id) ? this.relatedServicesValues[relatedService.id] : null;
		},
		onAddMoreClicked()
		{
			if (this.isSelectorDisabled())
			{
				return;
			}

			Manager.openSlider(this._deliverySettingsUrl).then(() => {
				this.initialize();
				this.$emit('settings-changed');
			});
		},
		getDeliveryServiceById(id)
		{
			for (let deliveryService of this.deliveryServices)
			{
				if (deliveryService.id == id)
				{
					return deliveryService;
				}
			}

			return null;
		},
		isParentDeliveryServiceSelected(deliveryService)
		{
			if (!this.selectedParentDeliveryService)
			{
				return false;
			}

			return this.selectedParentDeliveryService.id == deliveryService.id;
		},
		onRestrictionsHintShow(e, profile)
		{
			this.onRestrictionsHintHide();
			this.restrictionsHintPopup = new Popup();
			this.restrictionsHintPopup.show(e.target, this.buildRestrictionsNode(profile));
		},
		onCarouselItemFocus(e)
		{
			const container = e.currentTarget;
			let item = e.target;
			// the cards may sit in an inline radio group wrapper inside the carousel
			while (
				item
				&& item.parentElement !== container
				&& item.parentElement?.getAttribute('role') !== 'radiogroup'
			)
			{
				item = item.parentElement;
			}

			if (item)
			{
				revealCarouselItem(container, item);
			}
		},
		onProfileFocus(e, profile)
		{
			const profileNode = e.currentTarget;
			if (!this.isVisibleProfileRestriction(profile) || !profileNode.matches(':focus-visible'))
			{
				return;
			}

			const anchor = profileNode.querySelector('.salescenter-delivery-car-title-info') ?? profileNode;
			this.onRestrictionsHintShow({target: anchor}, profile);
		},
		getRestrictionsHintId(profile)
		{
			return `salescenter-delivery-restrictions-${profile.id}`;
		},
		getRestrictionsText(profile)
		{
			return this.isVisibleProfileRestriction(profile) ? profile.restrictions.join('. ') : '';
		},
		isVisibleProfileRestriction(profile)
		{
			return (profile.restrictions && Array.isArray(profile.restrictions) && profile.restrictions.length > 0);
		},
		buildRestrictionsNode(profile)
		{
			let restrictionsNodes = profile.restrictions.map((restriction) => `<div>${Text.encode(restriction)}</div>`);

			return Tag.render `<div>${restrictionsNodes.join('')}</div>`;
		},
		onRestrictionsHintHide(e)
		{
			if (this.restrictionsHintPopup)
			{
				this.restrictionsHintPopup.hide();
			}
		},
		isProfileSelected(profile)
		{
			return (
				this.selectedDeliveryService
				&& this.selectedDeliveryService.id == profile.id
				&& this.isServiceAvailable(profile)
			);
		},
		getProfileClass(profile)
		{
			return {
				'salescenter-delivery-car-item': true,
				'salescenter-delivery-car-item--selected': this.isProfileSelected(profile),
				'salescenter-delivery-car-item--disabled': !this.isServiceAvailable(profile)
			};
		},
		isRelatedServiceRelevant(relatedService)
		{
			return relatedService.deliveryServiceIds.includes(this.selectedDeliveryServiceId);
		},
		isRelatedServiceAvailable(relatedService)
		{
			return (
				relatedService.hasOwnProperty('isAvailable')
				&& relatedService.isAvailable
			);
		},
		getRelatedServiceStyle(relatedService)
		{
			return {
				'opacity': this.isRelatedServiceAvailable(relatedService) ? 1 : 0.5,
				'pointer-events': this.isRelatedServiceAvailable(relatedService) ? 'auto' : 'none',
			};
		},
		getProfileLogoStyle(logo)
		{
			if (!logo)
			{
				return {};
			}

			return {
				backgroundImage: 'url(' + logo.src + ')',
				backgroundSize: (logo.width < 55)
					? 'auto'
					: 'contain'
			};
		},
		recalculateRelatedServiceAvailabilities()
		{
			for (let i = 0; i < this.relatedServices.length; i++)
			{
				let relatedService = this.relatedServices[i];

				let isAvailable = false;
				for (let deliveryServiceId of relatedService.deliveryServiceIds)
				{
					if (this.availableServices.hasOwnProperty(deliveryServiceId))
					{
						if (
							this.availableServices[deliveryServiceId] === null
							|| (
								Array.isArray(this.availableServices[deliveryServiceId])
								&& this.availableServices[deliveryServiceId].includes(relatedService.id)
							)
						) {
							isAvailable = true;
							break;
						}
					}
				}

				relatedService.isAvailable = isAvailable;

				Vue.set(this.relatedServices, i, relatedService);
			}
		},
		isSelectorDisabled()
		{
			return this.$store.getters['orderCreation/isCompilationMode'];
		},
	},
	created()
	{
		this.choiceCalculationTimer = null;
		this.shouldRestoreCalculateButtonFocus = false;
		instanceCounter++;
		this.groupIdPrefix = `salescenter-delivery-selector-${instanceCounter}`;
		this.initialize();
	},
	updated()
	{
		if (!this.shouldRestoreCalculateButtonFocus || this.isCalculating)
		{
			return;
		}

		this.shouldRestoreCalculateButtonFocus = false;
		const calculateButton = this.$refs.calculateButton;
		const active = document.activeElement;
		if (calculateButton && (!active || active === document.body || active === document.documentElement))
		{
			calculateButton.focus();
		}
	},
	beforeDestroy()
	{
		clearTimeout(this.choiceCalculationTimer);
	},
	watch: {
		enteredDeliveryPrice(value)
		{
			this.emitChange();
		},
		areProfilesVisible(newValue, oldValue)
		{
			if (!oldValue && newValue)
			{
				//uncomment the block belowe to apply the ears plugin to profiles' section
				setTimeout(() => {
					(new Ears({
						container: this.$refs['delivery-profiles'],
						smallSize: true,
						noScrollbar: true,
						className: 'salescenter-delivery-ears'
					})).init();
				}, 0);
			}
		},
		isSelectedDeliveryServiceAvailable(newValue, oldValue)
		{
			if (oldValue && !newValue)
			{
				this.isCalculated = false;
				this.estimatedDeliveryPrice = null;
				this.enteredDeliveryPrice = 0.00;
			}
		},
		availableServices(newValue)
		{
			this.recalculateRelatedServiceAvailabilities();
		},
	},
	computed: {
		state()
		{
			return {
				deliveryServiceId: this.selectedDeliveryServiceId,
				deliveryServiceName: this.selectedDeliveryServiceName,
				deliveryPrice: this.deliveryPrice,
				estimatedDeliveryPrice: this.estimatedDeliveryPrice,
				relatedPropsValues: this.currentRelatedPropsValues,
				relatedServicesValues: this.currentRelatedServicesValues,
				responsibleUser: this.responsibleUser,
			};
		},
		selectedDeliveryServiceId()
		{
			return this.selectedDeliveryService ? this.selectedDeliveryService.id : null;
		},
		selectedDeliveryServiceName()
		{
			if (!this.selectedDeliveryService)
			{
				return null;
			}

			if (this.selectedParentDeliveryService === this.selectedDeliveryService)
			{
				return this.selectedDeliveryService.name;
			}

			return this.selectedParentDeliveryService.name + ': ' + this.selectedDeliveryService.name;
		},
		selectedParentDeliveryService()
		{
			if (!this.selectedDeliveryService)
			{
				return null;
			}

			return this.selectedDeliveryService.parentId
				? this.getDeliveryServiceById(this.selectedDeliveryService.parentId)
				: this.selectedDeliveryService;
		},
		selectedNoDelivery()
		{
			return this.selectedDeliveryService && this.isNoDeliveryService(this.selectedDeliveryService);
		},
		isCalculatingAllowed()
		{
			return this.selectedDeliveryServiceId
				&& this.arePropValuesReady
				&& this.isSelectedDeliveryServiceAvailable
				&& !this.isCalculating;
		},
		currentRelatedPropsValues()
		{
			let result = [];

			if (!this.selectedDeliveryServiceId)
			{
				return result;
			}

			for (let relatedProp of this.relatedProps)
			{
				if (!relatedProp.deliveryServiceIds.includes(this.selectedDeliveryServiceId))
				{
					continue;
				}

				if (this.relatedPropsValues.hasOwnProperty(relatedProp.id))
				{
					result.push(
						{
							id: relatedProp.id,
							value: this.relatedPropsValues[relatedProp.id]
						}
					);
				}
			}

			return result;
		},
		isResponsibleUserSectionVisible()
		{
			return this.responsibleUser && !this.selectedNoDelivery;
		},
		responsibleUserLink()
		{
			if (!this.responsibleUser)
			{
				return '';
			}

			return this._userPageTemplate.replace('#user_id#', this.responsibleUser.id);
		},
		arePropValuesReady()
		{
			if (!this.selectedDeliveryServiceId)
			{
				return false;
			}

			for (let relatedProp of this.relatedProps)
			{
				if (!relatedProp.deliveryServiceIds.includes(this.selectedDeliveryServiceId))
				{
					continue;
				}

				if (relatedProp.required && !this.relatedPropsValues[relatedProp.id])
				{
					return false;
				}
			}

			return true;
		},
		currentRelatedServicesValues()
		{
			let result = [];

			if (!this.selectedDeliveryServiceId)
			{
				return result;
			}

			for (let relatedService of this.relatedServices)
			{
				if (
					! (
						this.isRelatedServiceRelevant(relatedService)
						&& this.isRelatedServiceAvailable(relatedService)
					)
				)
				{
					continue;
				}

				if (this.relatedServicesValues.hasOwnProperty(relatedService.id))
				{
					result.push(
						{
							id: relatedService.id,
							value: this.relatedServicesValues[relatedService.id]
						}
					);
				}
			}

			return result;
		},
		totalPrice()
		{
			let result = this.externalSum;

			if (this.deliveryPrice !== null)
			{
				result += this.deliveryPrice;
			}
			return result;
		},
		totalPriceFormatted()
		{
			return this.formatMoney(this.totalPrice);
		},
		deliveryPrice()
		{
			if (!this.selectedDeliveryServiceId)
			{
				return null;
			}

			if (this.selectedNoDelivery)
			{
				return 0;
			}

			if (this.enteredDeliveryPrice)
			{
				return +this.enteredDeliveryPrice;
			}

			return null;
		},
		deliveryPriceFormatted()
		{
			return this.formatMoney(this.deliveryPrice);
		},
		estimatedDeliveryPriceFormatted()
		{
			return this.formatMoney(this.estimatedDeliveryPrice);
		},
		externalSumFormatted()
		{
			return this.formatMoney(this.externalSum);
		},
		calculateDeliveryPriceButtonClass()
		{
			return {
				'ui-btn': true,
				'ui-btn-light-border': true,
				'salescenter-delivery-bottom-update-icon': true,
				'ui-btn-disabled': !this.isCalculatingAllowed,
				'salescenter-a11y-focusable': true,
			};
		},
		localize()
		{
			return Vue.getFilteredPhrases('SALE_DELIVERY_SERVICE_SELECTOR_');
		},
		extraServicesCount()
		{
			let result = 0;

			for (let relatedService of this.relatedServices)
			{
				if (!this.isRelatedServiceRelevant(relatedService))
				{
					continue;
				}

				result++;
			}

			return result;
		},
		relatedPropsOfAddressTypeCount()
		{
			let result = 0;

			for (let relatedProp of this.relatedPropsOfAddressType)
			{
				if (!relatedProp.deliveryServiceIds.includes(this.selectedDeliveryServiceId))
				{
					continue;
				}

				result++;
			}

			return result;
		},
		relatedPropsOfOtherTypeCount()
		{
			let result = 0;

			for (let relatedProp of this.relatedPropsOfOtherTypes)
			{
				if (!relatedProp.deliveryServiceIds.includes(this.selectedDeliveryServiceId))
				{
					continue;
				}

				result++;
			}

			return result;
		},
		areProfilesVisible()
		{
			return (this.selectedParentDeliveryService && this.selectedParentDeliveryService.profiles.length > 0);
		},
		selectedParentServiceName()
		{
			return this.selectedParentDeliveryService ? this.selectedParentDeliveryService.name : '';
		},
		selectedParentServiceProfiles()
		{
			if (!this.selectedParentDeliveryService)
			{
				return [];
			}

			return this.selectedParentDeliveryService.profiles;
		},
		isSelectedDeliveryServiceAvailable()
		{
			return this.selectedDeliveryService && this.isServiceAvailable(this.selectedDeliveryService);
		},
	},
	template: `
		<div
			class="salescenter-delivery"
			:class="{'salescenter-delivery--disabled': isSelectorDisabled()}"
			data-testid="salescenter-delivery-selector"
		>
			<div class="salescenter-delivery-header">
				<div
					class="salescenter-delivery-car-title--sm"
					:id="groupIdPrefix + '-methods-title'"
				>{{localize.SALE_DELIVERY_SERVICE_SELECTOR_DELIVERY_METHOD}}</div>
				<div
					class="salescenter-delivery-method"
					ref="delivery-methods"
					:tabindex="getCarouselTabIndex(!isSelectorDisabled())"
					@focus.capture="onCarouselItemFocus"
				>
					<div
						class="salescenter-delivery-method-group"
						role="radiogroup"
						:aria-labelledby="groupIdPrefix + '-methods-title'"
						:aria-disabled="isSelectorDisabled() ? 'true' : null"
					>
						<div
							v-for="deliveryService in deliveryServices"
							@click="onOptionChosen(deliveryService)"
							@keydown.enter.prevent="onOptionChosen(deliveryService)"
							@keydown.space.prevent="onOptionChosen(deliveryService)"
							@keydown="onOptionKeydown($event, deliveryServices, deliveryService)"
							:class="{
								'salescenter-delivery-method-item': true,
								'salescenter-delivery-method-item--selected':
									isParentDeliveryServiceSelected(deliveryService),
								'salescenter-a11y-focusable': true,
							}"
							role="radio"
							:tabindex="getMethodTabIndex(deliveryService)"
							:aria-checked="String(isParentDeliveryServiceSelected(deliveryService))"
							:aria-disabled="isServiceSelectable(deliveryService) ? null : 'true'"
							:data-role="isParentDeliveryServiceSelected(deliveryService) ? 'ui-ears-active' : ''"
							:data-testid="'salescenter-delivery-selector-method-' + deliveryService.id"
						>
							<div class="salescenter-delivery-method-image">
								<img v-if="deliveryService.logo" :src="deliveryService.logo.src" alt="">
								<div
									v-else-if="!isNoDeliveryService(deliveryService)"
									class="salescenter-delivery-method-image-blank"
								></div>
							</div>
							<div class="salescenter-delivery-method-info">
								<div
									v-if="deliveryService.title"
									class="salescenter-delivery-method-title"
								>{{deliveryService.title}}</div>
								<div v-else="deliveryService.title" class="salescenter-delivery-method-title"></div>
								<div class="salescenter-delivery-method-name">{{deliveryService.name}}</div>
							</div>
						</div>
					</div>
					<div
						@click="onAddMoreClicked"
						@keydown.enter.prevent="onAddMoreClicked"
						@keydown.space.prevent="onAddMoreClicked"
						class="salescenter-delivery-method-item salescenter-delivery-method-item--add
							salescenter-a11y-focusable"
						role="button"
						:tabindex="isSelectorDisabled() ? -1 : 0"
						:aria-disabled="isSelectorDisabled() ? 'true' : null"
						data-testid="salescenter-delivery-selector-add-more"
					>
						<div class="salescenter-delivery-method-image-more"></div>
						<div class="salescenter-delivery-method-info">
							<div class="salescenter-delivery-method-name">
								{{localize.SALE_DELIVERY_SERVICE_SELECTOR_ADD_MORE}}
							</div>
						</div>
					</div>
				</div>
			</div>
			<div v-show="areProfilesVisible">
				<div
					class="salescenter-delivery-car-title--sm"
					:id="groupIdPrefix + '-profiles-title'"
				>{{selectedParentServiceName}}: {{localize.SALE_DELIVERY_SERVICE_SELECTOR_SHIPPING_SERVICES}}</div>
				<div
					ref="delivery-profiles"
					class="salescenter-delivery-car salescenter-delivery-car--ya-delivery"
					role="radiogroup"
					:aria-labelledby="groupIdPrefix + '-profiles-title'"
					:aria-disabled="isSelectorDisabled() ? 'true' : null"
					:tabindex="getCarouselTabIndex(getProfileTabStop() !== null)"
					@focus.capture="onCarouselItemFocus"
				>
					<div
						v-for="(profile, index) in selectedParentServiceProfiles"
						@click="onOptionChosen(profile)"
						@keydown.enter.prevent="onOptionChosen(profile)"
						@keydown.space.prevent="onOptionChosen(profile)"
						@keydown="onOptionKeydown($event, selectedParentServiceProfiles, profile)"
						@focus="onProfileFocus($event, profile)"
						@blur="onRestrictionsHintHide($event)"
						:class="[getProfileClass(profile), 'salescenter-a11y-focusable']"
						role="radio"
						:aria-describedby="isVisibleProfileRestriction(profile) ? getRestrictionsHintId(profile) : null"
						:tabindex="getProfileTabIndex(profile)"
						:aria-checked="String(isProfileSelected(profile))"
						:aria-disabled="isServiceSelectable(profile) ? null : 'true'"
						:data-role="selectedDeliveryService.id == profile.id ? 'ui-ears-active' : ''"
					>
						<span
							v-if="isVisibleProfileRestriction(profile)"
							:id="getRestrictionsHintId(profile)"
							hidden
						>{{getRestrictionsText(profile)}}</span>
						<div v-show="isServiceProfitable(profile)" class="salescenter-delivery-car-lable">
							{{localize.SALE_DELIVERY_SERVICE_SELECTOR_PROFITABLE}}
						</div>
						<div class="salescenter-delivery-car-container">
							<div
								class="salescenter-delivery-car-image"
								:style="getProfileLogoStyle(profile.logo)"
							></div>
							<div class="salescenter-delivery-car-param">
								<div class="salescenter-delivery-car-title">
									{{profile.name}}
									<div
										v-show="isVisibleProfileRestriction(profile)"
										@mouseenter="onRestrictionsHintShow($event, profile)"
										@mouseleave="onRestrictionsHintHide($event)"
										class="salescenter-delivery-car-title-info"
									></div>
								</div>
								<div class="salescenter-delivery-car-info">{{profile.description}}</div>
							</div>
						</div>
					</div>
				</div>
			</div>							
			<div v-show="extraServicesCount > 0" class="salescenter-delivery-additionally">
				<div class="salescenter-delivery-additionally-options">
					<component
						v-for="relatedService in relatedServices"
						v-show="isRelatedServiceRelevant(relatedService)"
						:is="relatedService.type + '-service'"
						:key="relatedService.id"
						:name="relatedService.name"
						:initValue="getServiceValue(relatedService)"						
						:options="relatedService.options"
						:disabled="isSelectorDisabled() || !isRelatedServiceAvailable(relatedService)"
						:style="getRelatedServiceStyle(relatedService)"
						@change="onServiceValueChanged($event, relatedService)"
					>
					</component>
				</div>
			</div>			
			<div v-show="relatedPropsOfAddressTypeCount > 0" class="salescenter-delivery-path">
				<div
					v-for="(relatedProp, index) in relatedPropsOfAddressType"
					v-show="relatedProp.deliveryServiceIds.includes(selectedDeliveryServiceId)"
					:style="{'margin-bottom': '30px'}"
					class="salescenter-delivery-path-item"
				>
					<div class="salescenter-delivery-path-title">
						{{getPropName(relatedProp)}}
					</div>
					<component
						:is="'ADDRESS-control'"
						:key="relatedProp.id"
						:name="'PROPS_' + relatedProp.id"							
						:initValue="getPropValue(relatedProp)"
						:options="getPropOptions(relatedProp)"
						:isStartMarker="relatedProp.isAddressFrom"
						:disabled="isSelectorDisabled()"
						@change="onPropValueChanged($event, relatedProp)"
					></component>
				</div>
			</div>
			<div v-show="relatedPropsOfOtherTypeCount > 0" class="salescenter-delivery-path --without-bg">
				<div
					v-for="(relatedProp, index) in relatedPropsOfOtherTypes"
					v-show="relatedProp.deliveryServiceIds.includes(selectedDeliveryServiceId)"
					class="salescenter-delivery-path-item"
					:style="{'margin-bottom': '30px'}"
				>
					<div class="salescenter-delivery-path-title-ordinary">{{relatedProp.name}}</div>
					<div class="salescenter-delivery-path-control">
						<component
							:is="relatedProp.type + '-control'"
							:key="relatedProp.id"
							:name="'PROPS_' + relatedProp.id"
							:initValue="getPropValue(relatedProp)"
							:settings="relatedProp.settings"
							:options="getPropOptions(relatedProp)"
							:disabled="isSelectorDisabled()"
							@change="onPropValueChanged($event, relatedProp)"
						></component>
					</div>
				</div>
			</div>
			<div
				v-for="(error, index) in loadErrors"
				:key="index"
				class="ui-alert ui-alert-danger ui-alert-icon-danger salescenter-delivery-errors-container-alert"
			>
				<span class="ui-alert-message">{{error}}</span>
			</div>
			<div v-if="isResponsibleUserSectionVisible" class="salescenter-delivery-manager-wrapper">
				<div
					class="ui-ctl-label-text salescenter-delivery-manager-label"
				>{{localize.SALE_DELIVERY_SERVICE_SELECTOR_RESPONSIBLE_MANAGER}}</div>
				<div class="salescenter-delivery-manager">
					<div class="salescenter-delivery-manager-avatar" :style="responsibleUser.photo ? {'background-image': 'url(' + responsibleUser.photo + ')'} : {}"></div>
					<!--
						the change control is placed on the top border of the card,
						so it goes first in the Tab order
					-->
					<div
						@click="openChangeResponsibleDialog"
						@keydown.enter.prevent="openChangeResponsibleDialog"
						@keydown.space.prevent="openChangeResponsibleDialog"
						class="salescenter-delivery-manager-edit salescenter-a11y-focusable"
						role="button"
						:tabindex="isSelectorDisabled() ? -1 : 0"
						:aria-disabled="isSelectorDisabled() ? 'true' : null"
					>{{localize.SALE_DELIVERY_SERVICE_SELECTOR_CHANGE_RESPONSIBLE}}</div>
					<div class="salescenter-delivery-manager-content">
						<div
							@click="responsibleUserClicked"
							@keydown.enter.prevent="responsibleUserClicked"
							class="salescenter-delivery-manager-name salescenter-a11y-focusable"
							role="link"
							:tabindex="isSelectorDisabled() ? -1 : 0"
							:aria-disabled="isSelectorDisabled() ? 'true' : null"
						>{{responsibleUser.name}}</div>
					</div>
				</div>
			</div>
					
			<div v-show="!selectedNoDelivery">
				<template v-if="calculateErrors">
					<div v-for="(error, index) in calculateErrors" class="ui-alert ui-alert-danger ui-alert-icon-danger salescenter-delivery-errors-container-alert">
						<span class="ui-alert-message">{{error}}</span>
					</div>
				</template>
				<div class="salescenter-delivery-bottom">
					<div class="salescenter-delivery-bottom-row">					
						<div class="salescenter-delivery-bottom-col">
							<span
								v-show="!isCalculating"
								ref="calculateButton"
								@click="calculate"
								@keydown.enter.prevent="calculate"
								@keydown.space.prevent="calculate"
								:class="calculateDeliveryPriceButtonClass"
								role="button"
								:tabindex="isSelectorDisabled() ? -1 : 0"
								:aria-disabled="isSelectorDisabled() || !isCalculatingAllowed ? 'true' : null"
								data-testid="salescenter-delivery-selector-calculate"
							>{{
								isCalculated
									? localize.SALE_DELIVERY_SERVICE_SELECTOR_CALCULATE_UPDATE
									: localize.SALE_DELIVERY_SERVICE_SELECTOR_CALCULATE
							}}</span>
							
							<span v-show="isCalculating" class="salescenter-delivery-waiter">
								<span class="salescenter-delivery-waiter-alert">{{localize.SALE_DELIVERY_SERVICE_SELECTOR_CALCULATING_LABEL}}</span>
								<span class="salescenter-delivery-waiter-text">{{localize.SALE_DELIVERY_SERVICE_SELECTOR_CALCULATING_REQUEST_SENT}} {{selectedParentDeliveryService ? selectedParentDeliveryService.name : ''}}</span>
							</span>
						</div>
					</div>
					<div v-show="isSelectedDeliveryServiceAvailable && isCalculated" class="salescenter-delivery-bottom-row">
						<div class="salescenter-delivery-bottom-col"></div>
						<div class="salescenter-delivery-bottom-col">
							<table class="salescenter-delivery-table-total">
								<tr>
									<td>{{localize.SALE_DELIVERY_SERVICE_SELECTOR_EXPECTED_DELIVERY_PRICE}}:</td>
									<td>
										<span v-html="estimatedDeliveryPriceFormatted"></span>&nbsp;<span v-html="currencySymbol"></span>
									</td>
								</tr>
								<tr>
									<td>{{localize.SALE_DELIVERY_SERVICE_SELECTOR_CLIENT_DELIVERY_PRICE}}:</td>
									<td>
										<div class="ui-ctl ui-ctl-md ui-ctl-wa salescenter-delivery-bottom-input-symbol">
											<input
												v-model="enteredDeliveryPrice"
												@keypress="isNumber($event)"
												@change="onEnteredDeliveryPriceCommitted"
												:disabled="isSelectorDisabled()"
												type="text"
												class="ui-ctl-element ui-ctl-textbox"
											>
											<span v-html="currencySymbol"></span>
										</div>
									</td>
								</tr>
								<tr>
									<td>{{externalSumLabel}}:</td>
									<td>
										<span v-html="externalSumFormatted"></span><span class="salescenter-delivery-table-total-symbol" v-html="currencySymbol"></span>
									</td>
								</tr>
								<tr>
									<td>{{localize.SALE_DELIVERY_SERVICE_SELECTOR_DELIVERY_DELIVERY}}:</td>
									<td>
										<span v-show="deliveryPrice > 0">
											<span v-html="deliveryPriceFormatted"></span>&nbsp;<span v-html="currencySymbol"></span>
										</span>
										<span v-show="!deliveryPrice" class="salescenter-delivery-status salescenter-delivery-status--success">
											{{localize.SALE_DELIVERY_SERVICE_SELECTOR_CLIENT_DELIVERY_PRICE_FREE}}
										</span>
									</td>
								</tr>
								
								<tr class="salescenter-delivery-table-total-result">
									<td>{{localize.SALE_DELIVERY_SERVICE_SELECTOR_TOTAL}}:</td>
									<td>
										<span v-html="totalPriceFormatted"></span>
										<span class="salescenter-delivery-table-total-symbol" v-html="currencySymbol"></span>
									</td>
								</tr>
							</table>
						</div>
					</div>
				</div>
			</div>
		</div>
	`
};

export { DeliverySelector };
