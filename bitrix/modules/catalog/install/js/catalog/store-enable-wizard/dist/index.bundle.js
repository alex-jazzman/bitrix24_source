/* eslint-disable */
this.BX = this.BX || {};
this.BX.Catalog = this.BX.Catalog || {};
(function (exports, main_core, main_popup, ui_iconSet_api_vue, ui_buttons, ui_hint, ui_forms, catalog_storeA11y, catalog_toolAvailabilityManager, ui_iconSet_main, ui_iconSet_crm, ui_iconSet_actions, ui_vue3) {
	'use strict';

	const ENABLED_SESSION_KEY = 'b24:catalog:inventory-management:enabled';
	class EnableWizardOpener {
		open(url, params = {}) {
			const sliderParams = main_core.Type.isPlainObject(params) ? params : {};
			return new Promise(resolve => {
				const data = sliderParams.data ?? {};
				const events = sliderParams.events ?? {};
				events.onClose = events.onClose ?? (event => resolve(event.getSlider()));
				const urlParams = params.urlParams || {};
				const sliderUrl = BX.util.add_url_param(url, {
					analyticsLabel: 'inventoryManagementEnabled_openSlider',
					...urlParams
				});
				if (main_core.Type.isString(sliderUrl) && sliderUrl.length > 1) {
					BX.SidePanel.Instance.open(sliderUrl, {
						title: main_core.Loc.getMessage('CATALOG_STORE_ENABLE_WIZARD_SLIDER_ARIA'),
						cacheable: false,
						allowChangeHistory: false,
						events,
						data,
						width: 930
					});
				} else {
					resolve();
				}
			});
		}
		static saveEnabledFlag() {
			if (!window.sessionStorage) {
				return;
			}
			sessionStorage.setItem(ENABLED_SESSION_KEY, 'y');
		}
		static showEnabledNotificationIfNeeded() {
			if (!window.sessionStorage) {
				return;
			}
			if (sessionStorage.getItem(ENABLED_SESSION_KEY) === 'y') {
				sessionStorage.removeItem(ENABLED_SESSION_KEY);
				window.top.BX.UI.Notification.Center.notify({
					content: main_core.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_ENABLED'),
					autoHide: true,
					autoHideDelay: 4000,
					width: 'auto'
				});
			}
		}
	}

	class AnalyticsContextList {
		static SECTION = 'section';
		static ANALYTICS_MENU_ITEM = 'analytics_menu_item';
		static LANDING = 'landing';
		static PRODUCT_CARD = 'product_card';
		static DOCUMENT_LIST = 'document_list';
		static DOCUMENT_CARD = 'document_card';
		static SETTINGS = 'settings';
		static OLD_SETTINGS = 'old_settings';
	}

	let hintCounter$1 = 0;
	const ActionHint = {
		props: {
			title: {
				type: String
			}
		},
		data() {
			hintCounter$1++;
			return {
				timer: null,
				descriptionId: `inventory-management-action-hint-${hintCounter$1}`
			};
		},
		created() {
			this.popup = new main_popup.Popup({
				bindElement: null,
				darkMode: true,
				angle: {
					offset: 82
				},
				content: this.title,
				maxWidth: 220,
				offsetLeft: 115 / 2 - 57.5,
				animation: 'fading-slide'
			});
		},
		beforeUnmount() {
			this.closePopup();
		},
		methods: {
			mouseenter(ev) {
				this.timer = setTimeout(() => {
					this.popup.setBindElement(ev.target);
					this.popup.show();
				}, 400);
			},
			mouseleave() {
				this.closePopup();
			},
			showNow(event) {
				clearTimeout(this.timer);
				this.popup.setBindElement(event.currentTarget);
				this.popup.show();
			},
			onClick(event) {
				if (event.detail !== 0) {
					// A pointer click on the hint area keeps picking the card, as before.
					return;
				}
				event.stopPropagation();
				this.toggle(event);
			},
			toggle(event) {
				if (this.popup.isShown()) {
					this.closePopup();
					return;
				}
				this.showNow(event);
			},
			getAccessibleName() {
				return main_core.Loc.getMessage('CATALOG_STORE_ENABLE_WIZARD_HINT_ARIA');
			},
			closePopup() {
				clearTimeout(this.timer);
				this.popup.close();
			}
		},
		template: `
		<button
			type="button"
			class="inventory-management__action-hint"
			:aria-label="getAccessibleName()"
			:aria-describedby="descriptionId"
			@mouseenter="mouseenter"
			@mouseleave="mouseleave"
			@focus="showNow"
			@blur="closePopup"
			@click="onClick"
			@keydown.esc="closePopup"
		>
			<span :id="descriptionId" class="inventory-management__visually-hidden">{{ title }}</span>
		</button>
	`
	};

	const CardBoxHelp = {
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			title: {
				type: String
			},
			link: {
				type: String,
				required: false
			}
		},
		computed: {
			set() {
				return ui_iconSet_api_vue.Set;
			}
		},
		methods: {
			onClick() {
				if (top.BX && top.BX.Helper) {
					top.BX.Helper.show(this.link || 'redirect=detail&code=20233688');
				}
			}
		},
		template: `
		<button
			type="button"
			@click.stop="onClick"
			class="inventory-management__card-help">
			<BIcon :name="set.HELP" :size="23" color="var(--ui-color-base-40)" aria-hidden="true"></BIcon>
			<span class="inventory-management__card-help-text">
				{{$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_DETAILS')}}
			</span>
		</button>
	`
	};

	const CardBoxTrait = {
		props: {
			isActive: {
				type: Boolean,
				required: true
			},
			isHovered: {
				type: Boolean,
				required: true,
				default: false
			},
			isTabStop: {
				type: Boolean,
				required: false,
				default: false
			}
		},
		components: {
			CardBoxHelp,
			ActionHint
		},
		computed: {
			cardItemClass() {
				return {
					'--active': this.isHovered
				};
			},
			cardItemStyle() {
				return {
					cursor: this.isActive ? 'default' : 'pointer'
				};
			},
			langClass() {
				return `--${this.$Bitrix.Loc.getMessage('LANGUAGE_ID') || 'en'}`;
			}
		},
		methods: {
			onClick() {
				this.$emit('pick');
			},
			mouseenter() {
				this.$emit('enter');
			},
			mouseleave() {
				this.$emit('leave');
			},
			onRadioKeydown(event) {
				if (event.key === ' ' || event.key === 'Enter') {
					event.preventDefault();
					this.onClick();
				}
			}
		}
	};

	const ReplaceLangPhraseTrait = {
		methods: {
			replaceLangPhrase(phrase) {
				return this.$Bitrix.Loc.getMessage(phrase).replaceAll('[break]', '<br>').replaceAll('[bold]', '<span>').replaceAll('[/bold]', '</span>');
			}
		}
	};

	const CardBoxB24 = {
		mixins: [CardBoxTrait, ReplaceLangPhraseTrait],
		template: `
		<div
			@mouseenter="mouseenter"
			@mouseleave="mouseleave"
			@click="onClick"
			class="inventory-management__card-item"
			:class="cardItemClass"
			:style="cardItemStyle"
		>
			<div class="inventory-management__card-logo" :class="langClass"></div>
			<div
				id="inventory-management-mode-title-b24"
				v-html="replaceLangPhrase('CATALOG_INVENTORY_MANAGEMENT_TITLE_B24')"
				class="inventory-management__card-title"
			></div>
			<ul class="inventory-management__card-list">
				<li class="inventory-management__card-list-item">
					<span class="ui-icon-set --check"></span>
					{{$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_LIST_ITEM_B24_1')}}
				</li>
				<li class="inventory-management__card-list-item">
					<span class="ui-icon-set --check"></span>
					{{$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_LIST_ITEM_B24_2')}}
				</li>
				<li class="inventory-management__card-list-item">
					<span class="ui-icon-set --check"></span>
					{{$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_LIST_ITEM_B24_3')}}
				</li>
			</ul>
			<div class="inventory-management__card-action-box">
				<div class="inventory-management__card-action-item">
					<div class="ui-icon-set --play"></div>
					<div
						v-html="replaceLangPhrase('CATALOG_INVENTORY_MANAGEMENT_ACTION_ITEM_B24_1')"
						class="inventory-management__card-action-text"
					>
					</div>
					<action-hint
						:title="$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_ACTION_ITEM_B24_1_HINT')"
					></action-hint>
				</div>
				<div class="inventory-management__card-action-item">
					<div class="ui-icon-set --refresh-6"></div>
					<div class="inventory-management__card-action-text">
						{{$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_ACTION_ITEM_B24_2')}}
					</div>
					<action-hint
						:title="$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_ACTION_ITEM_B24_2_HINT')"
					></action-hint>
				</div>
				<div class="inventory-management__card-action-item">
					<div class="ui-icon-set --mobile-2"></div>
					<div class="inventory-management__card-action-text">
						{{$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_ACTION_ITEM_B24_3')}}
					</div>
					<action-hint
						:title="$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_ACTION_ITEM_B24_3_HINT')"
					></action-hint>
				</div>
			</div>
			<div
				class="inventory-management__card-select-box"
				role="radio"
				:tabindex="isTabStop ? 0 : -1"
				:aria-checked="isActive ? 'true' : 'false'"
				aria-labelledby="inventory-management-mode-title-b24 inventory-management-mode-select-b24"
				@keydown="onRadioKeydown"
				@focus="mouseenter"
				@blur="mouseleave"
			>
				<div
					id="inventory-management-mode-select-b24"
					v-html="replaceLangPhrase('CATALOG_INVENTORY_MANAGEMENT_SELECT_TEXT_B24')"
					class="inventory-management__card-select-text"
				>
				</div>
				<div class="inventory-management__card-select-icon" aria-hidden="true">
					<div class="ui-icon-set --check"></div>
				</div>
			</div>
			<div class="inventory-management__card-control-box">
				<button
					v-if="!isActive"
					class="ui-btn ui-btn-primary ui-btn-round ui-btn-lg"
				>
					{{$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_BUTTON')}}
				</button>
				<card-box-help></card-box-help>
			</div>
		</div>
	`
	};

	const CardBoxB24Solo = {
		mixins: [CardBoxTrait, ReplaceLangPhraseTrait],
		created() {
			this.setBodyClass();
		},
		methods: {
			getHelpLink() {
				return 'redirect=detail&code=15992592';
			},
			setBodyClass() {
				main_core.Dom.addClass(document.body, 'inventory-management__solo');
			}
		},
		template: `
		<div class="inventory-management__card-box-solo">
			<div class="inventory-management__card-solo-icon" :class="langClass"></div>
			<div
				@click="onClick"
				@mouseenter="mouseenter"
				@mouseleave="mouseleave"
				class="inventory-management__card-item"
				:class="cardItemClass"
				:style="cardItemStyle"
			>
				<div class="inventory-management__card-logo" :class="langClass"></div>
				<div class="inventory-management__card-title">
					{{$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_TITLE_B24_SOLO')}}
				</div>
				<ul class="inventory-management__card-list">
					<li class="inventory-management__card-list-item">
						<span class="ui-icon-set --check"></span>
						{{$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_LIST_ITEM_B24_1_SOLO')}}
					</li>
					<li class="inventory-management__card-list-item">
						<span class="ui-icon-set --check"></span>
						{{$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_LIST_ITEM_B24_2_SOLO')}}
					</li>
					<li class="inventory-management__card-list-item">
						<span class="ui-icon-set --check"></span>
						{{$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_LIST_ITEM_B24_3_SOLO')}}
					</li>
				</ul>
				<div class="inventory-management__card-action-box">
					<div class="inventory-management__card-action-item">
						<div class="ui-icon-set --play"></div>
						<div
							v-html="replaceLangPhrase('CATALOG_INVENTORY_MANAGEMENT_ACTION_ITEM_B24_1')"
							class="inventory-management__card-action-text"
						>
						</div>
						<action-hint
							:title="$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_ACTION_ITEM_B24_1_HINT')"
						></action-hint>
				</div>
				<div class="inventory-management__card-action-item">
					<div class="ui-icon-set --refresh-6"></div>
					<div class="inventory-management__card-action-text">
						{{$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_ACTION_ITEM_B24_2')}}
					</div>
					<action-hint
						:title="$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_ACTION_ITEM_B24_2_HINT')"
					></action-hint>
				</div>
				<div class="inventory-management__card-action-item">
					<div class="ui-icon-set --mobile-2"></div>
					<div class="inventory-management__card-action-text">
						{{$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_ACTION_ITEM_B24_3')}}
					</div>
					<action-hint
						:title="$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_ACTION_ITEM_B24_3_HINT')"
					></action-hint>
				</div>
				</div>
				<div class="inventory-management__card-select-box">
					<div
						v-html="replaceLangPhrase('CATALOG_INVENTORY_MANAGEMENT_SELECT_TEXT_B24_SOLO')"
						class="inventory-management__card-select-text"
					>
					</div>
					<div class="inventory-management__card-select-icon">
						<div class="ui-icon-set --check"></div>
					</div>
				</div>
				<div class="inventory-management__card-control-box">
					<button
						v-if="!isActive"
						class="ui-btn ui-btn-primary ui-btn-round ui-btn-lg"
					>
						{{$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_BUTTON_ENABLE_SOLO')}}
					</button>
					<card-box-help
						:link="getHelpLink()"
					>
					</card-box-help>
				</div>
			</div>
		</div>
	`
	};

	const CardBoxOnec = {
		mixins: [CardBoxTrait, ReplaceLangPhraseTrait],
		template: `
		<div
			@mouseenter="mouseenter"
			@mouseleave="mouseleave"
			@click="onClick"
			class="inventory-management__card-item --1c"
			:class="cardItemClass"
			:style="cardItemStyle"
		>
			<div class="inventory-management__card-logo"></div>
			<div
				id="inventory-management-mode-title-1c"
				v-html="replaceLangPhrase('CATALOG_INVENTORY_MANAGEMENT_TITLE_1C')"
				class="inventory-management__card-title"
			>
			</div>
			<ul class="inventory-management__card-list">
				<li class="inventory-management__card-list-item">
					<span class="ui-icon-set --check"></span>
					{{$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_LIST_ITEM_1C_1')}}
				</li>
				<li class="inventory-management__card-list-item">
					<span class="ui-icon-set --check"></span>
					{{$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_LIST_ITEM_1C_2')}}
				</li>
				<li class="inventory-management__card-list-item">
					<span class="ui-icon-set --check"></span>
					{{$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_LIST_ITEM_1C_3')}}
				</li>
			</ul>
			<div class="inventory-management__card-action-box">
				<div class="inventory-management__card-action-item">
					<div class="ui-icon-set --cubes-3"></div>
					<div
						v-html="replaceLangPhrase('CATALOG_INVENTORY_MANAGEMENT_ACTION_ITEM_1C_1')"
						class="inventory-management__card-action-text">
					</div>
					<action-hint
						:title="$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_ACTION_ITEM_1C_1_HINT')"
					></action-hint>
				</div>
				<div class="inventory-management__card-action-item">
					<div class="ui-icon-set --shop-list"></div>
					<div
						v-html="replaceLangPhrase('CATALOG_INVENTORY_MANAGEMENT_ACTION_ITEM_1C_2')"
						class="inventory-management__card-action-text"
					>
					</div>
					<action-hint
						:title="$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_ACTION_ITEM_1C_2_HINT')"
					></action-hint>
				</div>
				<div class="inventory-management__card-action-item">
					<div class="ui-icon-set --persons-3"></div>
					<div
						v-html="replaceLangPhrase('CATALOG_INVENTORY_MANAGEMENT_ACTION_ITEM_1C_3')"
						class="inventory-management__card-action-text"
					>
					</div>
					<action-hint
						:title="$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_ACTION_ITEM_1C_3_HINT')"
					></action-hint>
				</div>
			</div>
			<div
				class="inventory-management__card-select-box"
				role="radio"
				:tabindex="isTabStop ? 0 : -1"
				:aria-checked="isActive ? 'true' : 'false'"
				aria-labelledby="inventory-management-mode-title-1c inventory-management-mode-select-1c"
				@keydown="onRadioKeydown"
				@focus="mouseenter"
				@blur="mouseleave"
			>
				<div
					id="inventory-management-mode-select-1c"
					v-html="replaceLangPhrase('CATALOG_INVENTORY_MANAGEMENT_SELECT_TEXT_1C')"
					class="inventory-management__card-select-text"
				>
				</div>
				<div class="inventory-management__card-select-icon" aria-hidden="true">
					<div class="ui-icon-set --check"></div>
				</div>
			</div>
			<div class="inventory-management__card-control-box">
				<button
					v-if="!isActive"
					class="ui-btn ui-btn-primary ui-btn-round ui-btn-lg"
				>
					{{$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_BUTTON')}}
				</button>
				<card-box-help></card-box-help>
			</div>
		</div>
	`
	};

	let hintCounter = 0;
	const IconHint = {
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			title: {
				type: String
			},
			helpLink: {
				type: String
			}
		},
		data() {
			hintCounter++;
			return {
				timer: null,
				descriptionId: `inventory-management-icon-hint-${hintCounter}`
			};
		},
		created() {
			this.popupContainer = null;
			this.hint = BX.UI.Hint.createInstance({
				popupParameters: {
					maxWidth: 430,
					className: 'inventory-management__popup-hint',
					borderRadius: '10px',
					autoHide: true
				}
			});
		},
		beforeUnmount() {
			this.hint.hide();
		},
		computed: {
			set() {
				return ui_iconSet_api_vue.Set;
			},
			plainText() {
				return (this.title || '').replace('[link]', '').replace('[/link]', '');
			},
			getContent() {
				return main_core.Tag.render`
				<div>
					${this.title.replace('[link]', `<a class="inventory-management__popup-link --hint-link" onclick="if(top.BX.Helper) { top.BX.Helper.show('${this.helpLink}'); event.preventDefault(); }" href="#">`).replace('[/link]', '</a>')}
				</div>		
			`;
			}
		},
		methods: {
			mouseenter(ev) {
				this.hint.show(ev.currentTarget, this.getContent.outerHTML);
				this.bindPopupContainer();
			},
			bindPopupContainer() {
				// The hint popup is owned by ui.hint: look it up among the visible hint popups of the document.
				const containers = [...document.querySelectorAll('.inventory-management__popup-hint')].filter(node => main_core.Dom.style(node, 'display') !== 'none');
				this.popupContainer = containers.at(-1) ?? null;
				if (this.popupContainer) {
					// Unbinding first keeps the listeners single: the popup container is reused between shows.
					main_core.Event.unbind(this.popupContainer, 'focusout', this.onFocusOut);
					main_core.Event.unbind(this.popupContainer, 'keydown', this.onHintKeydown);
					main_core.Event.bind(this.popupContainer, 'focusout', this.onFocusOut);
					main_core.Event.bind(this.popupContainer, 'keydown', this.onHintKeydown);
				}
			},
			hideHint() {
				this.hint.hide();
			},
			getHintLink() {
				return this.popupContainer?.querySelector('a[href]') ?? null;
			},
			isInsideHint(node) {
				return Boolean(node) && (this.$refs.hintNode.contains(node) || Boolean(this.popupContainer?.contains(node)));
			},
			onTriggerKeydown(event) {
				if (event.key !== 'Tab' || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) {
					return;
				}

				// The hint lives at the end of the document: lead Tab from the trigger into its link.
				const link = this.getHintLink();
				if (link) {
					event.preventDefault();
					link.focus();
				}
			},
			onHintKeydown(event) {
				if (event.key === 'Escape') {
					event.preventDefault();
					this.hideHint();
					this.$refs.hintNode.focus();
				} else if (event.key === 'Tab' && event.shiftKey) {
					event.preventDefault();
					this.$refs.hintNode.focus();
				}
			},
			onFocusOut(event) {
				if (!this.isInsideHint(event.relatedTarget)) {
					this.hideHint();
				}
			},
			getAccessibleName() {
				return main_core.Loc.getMessage('CATALOG_STORE_ENABLE_WIZARD_HINT_ARIA');
			}
		},
		template: `
		<button
			type="button"
			@mouseenter="mouseenter"
			@focus="mouseenter"
			@click="mouseenter"
			@blur="onFocusOut"
			@keydown="onTriggerKeydown"
			@keydown.esc="hideHint"
			class="inventory-management__icon-hint"
			:aria-label="getAccessibleName()"
			:aria-describedby="descriptionId"
			ref="hintNode"
			>
			<BIcon :name="set.HELP" :size="23" color="var(--ui-color-base-40)" aria-hidden="true"></BIcon>
			<span :id="descriptionId" class="inventory-management__visually-hidden">{{ plainText }}</span>
		</button>
	`
	};

	const EnableWarning = {
		props: {
			text: {
				type: String,
				required: true
			},
			hint: {
				type: String,
				required: true,
				default: ''
			},
			helpLink: {
				type: String,
				required: false,
				default: ''
			}
		},
		components: {
			IconHint
		},
		template: `
		<div class="inventory-management__card-limit">
			<div v-html="text" class="inventory-management__card-limit-text"></div>
			<icon-hint
				v-if="hint"
				:title="hint"
				:helpLink="helpLink"
			/>
		</div>
	`
	};

	class Popup {
		#options;
		#popup;
		#iconNode;
		#titleNode;
		#primaryButton;
		#secondaryButton;
		#helpLink;
		constructor(options = {}) {
			this.#options = options;
			const contentNode = this.#getContent();
			this.#popup = new main_popup.Popup(catalog_storeA11y.withDialogDefaults({
				content: contentNode,
				width: this.#options.width ?? 527,
				overlay: true,
				events: {
					onClose: this.#options.events.onClose.bind(this)
				}
			}, this.#getAccessibleName()));
			main_core.Event.bind(this.#primaryButton, 'click', this.#options.events.onPrimaryClick.bind(this));
			main_core.Event.bind(this.#secondaryButton, 'click', this.#options.events.onSecondaryClick.bind(this));
			BX.UI.Hint.init(contentNode);
		}
		#getAccessibleName() {
			if (this.#options.title) {
				return this.#options.title;
			}
			const [firstText] = this.#options.texts ?? [];
			const text = (typeof firstText === 'string' ? firstText : firstText?.text) ?? '';
			return String(text).replaceAll(/<[^>]+>/g, '').trim();
		}
		show(value) {
			if (value === true) {
				if (this.#popup.isShown()) {
					return;
				}
				this.#popup.show();
				this.#popup.resizeOverlay();
			} else {
				if (!this.#popup.isShown()) {
					return;
				}
				this.#popup.close();
			}
		}
		load(value) {
			const clockClass = 'ui-btn-clock';
			if (value && !main_core.Dom.hasClass(this.#primaryButton, clockClass)) {
				main_core.Dom.addClass(this.#primaryButton, clockClass);
			} else if (value === false && main_core.Dom.hasClass(this.#primaryButton, clockClass)) {
				main_core.Dom.removeClass(this.#primaryButton, clockClass);
			}
		}
		#getContent() {
			const primaryButtonClass = this.#options.primaryButtonClass ?? 'ui-btn-primary';
			this.#iconNode = this.#options.hideIcon ? '' : main_core.Tag.render`<div class="inventory-management__popup-icon"></div>`;
			this.#primaryButton = main_core.Tag.render`
			<button class="ui-btn ${primaryButtonClass}">
				${this.#options.primaryButtonText}
			</button>
		`;
			this.#secondaryButton = main_core.Tag.render`
			<button	class="ui-btn ui-btn-light-border inventory-management__popup-cancel">
				${this.#options.secondaryButtonText}
			</button>
		`;
			this.#titleNode = this.#options.title ? main_core.Tag.render`
				<div class="inventory-management__popup-title">
					${this.#options.title}
				</div>
			` : null;
			this.#helpLink = this.#options.hideHelp ? '' : main_core.Tag.render`
				<a href="#" class="inventory-management__popup-link">
					${main_core.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_DETAILS')}
				</a>
			`;
			if (this.#helpLink && this.#options.helpCode) {
				main_core.Event.bind(this.#helpLink, 'click', event => {
					if (top.BX && top.BX.Helper) {
						event.preventDefault();
						top.BX.Helper.show(`redirect=detail&code=${this.#options.helpCode}`);
					}
				});
			}
			const isSimplePopup = this.#options.texts.length === 1 && !this.#options.title;
			return main_core.Tag.render`
			<div class="inventory-management__popup">
				${this.#iconNode}
				${this.#titleNode}
				${this.#options.texts.map(text => `
					<div class="inventory-management__popup-text${isSimplePopup ? ' --no-margin' : ''}">
						${text.text}
						${text.hint ? `<span data-hint="${text.hint}"></span>` : ''}
					</div>
				`).join('')}
				${this.#helpLink}
				<div class="ui-btn-container ui-btn-container-center">
					${this.#primaryButton}
					${this.#secondaryButton}
				</div>
			</div>
		`;
		}
	}

	const PopupField = {
		props: {
			isLoading: {
				type: Boolean
			},
			isShown: {
				type: Boolean
			},
			primaryButtonText: {
				type: String
			},
			title: {
				type: String
			},
			texts: {
				type: Array
			}
		},
		created() {
			this.popup = new Popup({
				helpCode: this.getSetting('availableModes').length > 1 ? '20233748' : '15992592',
				title: this.title,
				texts: this.texts,
				primaryButtonText: this.primaryButtonText,
				secondaryButtonText: this.$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_POPUP_BUTTON_CANCEL'),
				events: {
					onPrimaryClick: () => this.$emit('enable'),
					onSecondaryClick: () => this.popup.show(false),
					onClose: () => this.$emit('cancel')
				}
			});
		},
		methods: {
			getSetting(name) {
				return main_core.Extension.getSettings('catalog.store-enable-wizard').get(name);
			}
		},
		watch: {
			isLoading(newValue) {
				this.popup.load(newValue);
			},
			isShown(newValue) {
				this.popup.show(newValue);
			}
		},
		template: ''
	};

	class Service {
		static enable(config) {
			return new Promise((resolve, reject) => {
				main_core.ajax.runAction('catalog.config.inventoryManagementEnable', config).then(response => resolve(response)).catch(response => reject(response.errors[0]));
			});
		}
		static disable() {
			return new Promise((resolve, reject) => {
				main_core.ajax.runAction('catalog.config.inventoryManagementDisable').then(response => resolve()).catch(response => reject(response.errors[0]));
			});
		}
		static isOnecAppInstalled() {
			return new Promise((resolve, reject) => {
				main_core.ajax.runComponentAction('bitrix:catalog.store.enablewizard', 'getOnecApp', {
					mode: 'class'
				}).then(response => resolve(Boolean(response?.data?.isInstalled))).catch(e => reject(e));
			});
		}
	}

	const EnableTrait = {
		data() {
			return {
				isShownPopup: false,
				isEnabling: false
			};
		},
		props: {
			options: {
				type: Object,
				required: true
			}
		},
		components: {
			IconHint,
			EnableWarning,
			PopupField
		},
		methods: {
			onBack() {
				this.$emit('back');
			},
			/**
			 * @abstract
			 */
			getMode() {
				throw new Error('Abstract method "getMode" must be implemented');
			},
			getEnableOptions() {
				return {};
			},
			onEnableSuccess() {
				this.$Bitrix.Application.instance.sendEnableDoneEvent(this.getMode(), 'success');
				const slider = BX.SidePanel.Instance.getTopSlider();
				if (slider) {
					slider.getData().set('isInventoryManagementEnabled', true);
					slider.getData().set('inventoryManagementMode', this.getMode());
					slider.close();
				}
			},
			onEnableError(error) {
				this.$Bitrix.Application.instance.sendEnableDoneEvent(this.getMode(), `error_${error?.customData?.analyticsCode ?? 'unknown'}`);
				top.BX.UI.Notification.Center.notify({
					content: main_core.Text.encode(error.message)
				});
			},
			enable() {
				if (this.isEnabling) {
					return;
				}
				this.isEnabling = true;
				this.$Bitrix.Application.instance.sendEnableProceededEvent(this.getMode());
				Service.enable({
					analyticsLabel: this.makeAnalyticsData(),
					data: {
						mode: this.getMode(),
						options: this.getEnableOptions()
					}
				}).then(() => this.onEnableSuccess()).catch(error => this.onEnableError(error)).finally(() => {
					this.isEnabling = false;
					this.isShownPopup = false;
				});
			},
			makeAnalyticsData() {
				const result = {
					iME: 'inventoryManagementEnabled'
				};
				if (this.options.inventoryManagementSource) {
					result.inventoryManagementSource = this.options.inventoryManagementSource;
				}
				return result;
			},
			openHelp() {
				if (top.BX && top.BX.Helper) {
					top.BX.Helper.show(this.getHelpLink());
				}
			},
			/**
			 * @abstract
			 */
			getHelpLink() {
				throw new Error('Abstract method "getHelpLink" must be implemented');
			}
		}
	};

	class ModeList {
		static MODE_B24 = 'B24';
		static MODE_1C = '1C';
	}

	const EnableB24 = {
		data() {
			return {
				costPriceMethod: ''
			};
		},
		mixins: [EnableTrait, ReplaceLangPhraseTrait],
		computed: {
			popupTitle() {
				if (this.options.hasConductedDocumentsOrQuantities) {
					return this.$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_DATA_WILL_BE_DELETED_MSGVER_1');
				}
				return null;
			},
			popupTexts() {
				const result = [];
				if (this.options.hasConductedDocumentsOrQuantities) {
					result.push({
						text: this.$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_DELETE_DOCUMENTS_AND_QUANTITY_TEXT_ON_ENABLE_B24_MSGVER_1'),
						hint: this.$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_DISABLE_CONFIRMATION_TEXT_2')
					});
				}
				return result;
			},
			startEnablingButtonClass() {
				return {
					'ui-btn-clock': this.isEnabling && !this.isShownPopup,
					'ui-btn-disabled': !this.isFormValid
				};
			},
			startEnablingButtonTitle() {
				if (this.isFormValid) {
					return null;
				}
				return this.$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_B24_ENABLE_COST_PRICE_METHOD_REQUIRED');
			},
			isFormValid() {
				return main_core.Type.isStringFilled(this.costPriceMethod);
			}
		},
		methods: {
			startEnabling() {
				if (!this.isFormValid) {
					return;
				}
				if (this.options.isPlanRestricted) {
					top.BX.UI.InfoHelper.show('limit_store_inventory_management');
					return;
				}

				// enabling right away because we have nothing to warn about
				if (this.popupTexts.length === 0) {
					this.enable();
					return;
				}
				this.isShownPopup = true;
			},
			getMode() {
				return ModeList.MODE_B24;
			},
			getEnableOptions() {
				return {
					costPriceCalculationMethod: this.costPriceMethod
				};
			},
			getHelpLink() {
				return 'redirect=detail&code=17858278';
			}
		},
		template: `
		<div class="inventory-management__card-item --active --inner-field">
			<div class="inventory-management__card-item-inner">
				<div class="inventory-management__card-logo"></div>
				<div class="inventory-management__card-title">
					{{$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_INNER_TITLE')}}
				</div>
				<div 
					class="inventory-management__card-desc" 
					v-html="this.$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_INNER_DESC_1')"
				>
				</div>
				<div
					class="inventory-management__card-desc"
					v-html="replaceLangPhrase('CATALOG_INVENTORY_MANAGEMENT_INNER_DESC_2')"
				>
				</div>
				<a
					@click="openHelp"
					href="#" class="inventory-management__card-link"
				>
					{{$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_DETAILS')}}
				</a>
				<div class="inventory-management__card-select-field">
					<div class="inventory-management__card-select-title">
						{{$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_INNER_SELECT_TITLE')}}
					</div>
					<div class="ui-ctl ui-ctl-after-icon ui-ctl-dropdown ui-ctl-w100">
						<div class="ui-ctl-after ui-ctl-icon-angle"></div>
						<select
							v-model="costPriceMethod"
							class="ui-ctl-element"
						>
							<option value="">
								{{$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_COST_PRICE_METHOD_NOT_SELECTED')}}
							</option>
							<option
								v-for="(name, value) in options.costPriceMethodList"
								:value="value"
								:key="value"
							>
								{{name}}
							</option>
						</select>
					</div>
				</div>
			</div>
			<div class="ui-btn-container inventory-management__card-footer">
				<button
					v-if="!options.isBlocked"
					@click="onBack"
					class="ui-btn ui-btn-light-border ui-btn-round ui-btn-lg"
				>
					{{$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_BUTTON_BACK')}}
				</button>
				<button
					@click="startEnabling"
					class="ui-btn ui-btn-primary ui-btn-round ui-btn-lg"
					:class="startEnablingButtonClass"
					:title="startEnablingButtonTitle"
				>
					{{$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_BUTTON_START')}}
				</button>
			</div>
		</div>
		<popup-field
			@enable="enable"
			@cancel="isShownPopup = false"
			:isShown="isShownPopup"
			:isLoading="isEnabling"
			:title="popupTitle"
			:texts="popupTexts"
			:primaryButtonText="$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_POPUP_BUTTON_NEXT')"
		/>
	`
	};

	const OTHER_VERSION = 'OTHER';
	const EnableOnec = {
		mixins: [EnableTrait, ReplaceLangPhraseTrait],
		data() {
			return {
				isAppInstalled: false,
				isAppStatusChecking: false,
				version: Object.keys(this.options.versionList)[0],
				isDemoEnabledFromSlider: false
			};
		},
		computed: {
			isLoading() {
				return this.isEnabling || this.isAppStatusChecking;
			},
			popupPrimaryButtonText() {
				return this.$Bitrix.Loc.getMessage(this.popupTexts > 0 ? 'CATALOG_INVENTORY_MANAGEMENT_POPUP_BUTTON_NEXT' : 'CATALOG_INVENTORY_MANAGEMENT_POPUP_BUTTON_NEXT_2');
			},
			popupTitle() {
				if (this.options.hasConductedDocumentsOrQuantities) {
					if (this.options.areTherePublishedShops) {
						return this.$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_1C_POPUP_WARNING_TITLE_1');
					}
					return this.$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_1C_POPUP_WARNING_TITLE_2');
				}
				if (this.options.areTherePublishedShops) {
					return this.$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_1C_POPUP_WARNING_TITLE_3');
				}
				if (this.options.areThereActiveProducts) {
					return this.$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_1C_POPUP_WARNING_TITLE_4');
				}
				return '';
			},
			popupTexts() {
				const result = [];
				if (this.options.hasConductedDocumentsOrQuantities) {
					if (this.options.currentMode === ModeList.MODE_B24) {
						if (this.options.areTherePublishedShops && this.options.areThereActiveProducts) {
							result.push({
								text: this.$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_1C_POPUP_WARNING_TEXT_1'),
								hint: this.$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_DISABLE_CONFIRMATION_TEXT_2')
							});
						} else {
							result.push({
								text: this.$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_1C_POPUP_WARNING_TEXT_1')
							}, {
								text: this.$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_1C_POPUP_WARNING_TEXT_11'),
								hint: this.$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_DISABLE_CONFIRMATION_TEXT_2')
							});
						}
					} else {
						result.push({
							text: this.$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_1C_POPUP_WARNING_TEXT_2'),
							hint: this.$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_DISABLE_CONFIRMATION_TEXT_2')
						});
					}
				}
				if (this.options.areTherePublishedShops) {
					result.push({
						text: this.$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_1C_POPUP_WARNING_TEXT_3')
					});
				}
				if (this.options.areThereActiveProducts) {
					result.push({
						text: this.replaceLangPhrase('CATALOG_INVENTORY_MANAGEMENT_1C_POPUP_WARNING_TEXT_4'),
						hint: this.$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_1C_POPUP_WARNING_TEXT_4_HINT')
					});
				}
				return result;
			},
			startEnablingButtonClass() {
				return {
					'ui-btn-clock': this.isLoading && !this.isShownPopup,
					'ui-btn-disabled': !this.isFormValid
				};
			},
			isFormValid() {
				return true;
			}
		},
		methods: {
			startEnabling() {
				if (!this.isFormValid) {
					return;
				}
				if (this.options.isPlanRestricted && !this.isDemoEnabledFromSlider) {
					catalog_toolAvailabilityManager.OneCPlanRestrictionSlider.show({
						onActivateSuccessHandler: () => {
							this.isDemoEnabledFromSlider = true;
							this.startEnabling();
						}
					});
					return;
				}

				// enabling right away because we have nothing to warn about
				if (this.popupTexts.length === 0) {
					this.onecEnable();
					return;
				}
				this.isShownPopup = true;
			},
			onecEnable() {
				this.checkIfOnecAppInstalled().then(() => this.enableOrInstall()).catch(error => console.error(error));
			},
			checkIfOnecAppInstalled() {
				this.isAppStatusChecking = true;
				return new Promise(resolve => {
					Service.isOnecAppInstalled().then(isInstalled => {
						this.isAppInstalled = isInstalled;
					}).catch(error => console.error(error)).finally(() => {
						this.isAppStatusChecking = false;
						resolve();
					});
				});
			},
			enableOrInstall() {
				if (this.isAppInstalled) {
					this.enable();
				} else {
					this.isShownPopup = false;
					BX.SidePanel.Instance.open(this.options.installUrl, {
						cacheable: false,
						allowChangeHistory: false,
						width: 1000,
						events: {
							onCloseComplete: () => {
								if (!this.isAppInstalled) {
									return;
								}
								this.enable();
							}
						}
					});
					top.BX.addCustomEvent(top, 'Rest:AppLayout:ApplicationInstall', (installed, eventResult) => {
						this.isAppInstalled = Boolean(installed);
					});
				}
			},
			getModeLimitationTexts() {
				return [{
					text: this.$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_LANDING_SHOP_PUBLICATION_WARNING'),
					hint: this.$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_LANDING_SHOP_PUBLICATION_WARNING_HINT')
				}];
			},
			getMode() {
				return ModeList.MODE_1C;
			},
			getEnableOptions() {
				return {
					version: this.version
				};
			},
			getHelpLink() {
				return 'redirect=detail&code=20233716';
			},
			openHelp() {
				if (top.BX && top.BX.Helper) {
					top.BX.Helper.show(this.getHelpLink());
				}
			}
		},
		watch: {
			version(newValue) {
				if (newValue === OTHER_VERSION) {
					main_core.Runtime.loadExtension(['ui.feedback.form']).then(() => {
						BX.UI.Feedback.Form.open({
							id: 'catalog-enable-wizard-1c-other-version',
							forms: [{
								zones: ['ru', 'by', 'kz'],
								title: '',
								id: 704,
								lang: 'ru',
								sec: 'phfehj'
							}],
							presets: main_core.Extension.getSettings('catalog.store-enable-wizard').get('feedbackFormOtherVersion1CPresets')
						});
					}).catch(error => console.error(error));
				}
			}
		},
		template: `
		<div class="inventory-management__card-item --1c --active --inner-field">
			<div class="inventory-management__card-item-inner">
				<div class="inventory-management__card-logo"></div>
				<div class="inventory-management__card-title">
					{{$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_INNER_TITLE_1C')}}
				</div>
				<div class="inventory-management__card-desc">
					{{$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_INNER_DESC_1C')}}
				</div>
				<a
					@click="openHelp"
					href="#" class="inventory-management__card-link"
				>
					{{$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_DETAILS')}}
				</a>
				<div class="inventory-management__card-select-field">
					<div class="inventory-management__card-select-title-wo-star">
						{{$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_INNER_SELECT_TITLE_1C')}}
					</div>
					<div class="ui-ctl ui-ctl-after-icon ui-ctl-dropdown ui-ctl-w100">
						<div class="ui-ctl-after ui-ctl-icon-angle"></div>
						<select
							v-model="version"
							class="ui-ctl-element"
						>
							<option
								v-for="(name, value) in options.versionList"
								:value="value"
								:key="value"
							>
								{{name}}
							</option>
						</select>
					</div>
				</div>
				<enable-warning
					v-for="warning in getModeLimitationTexts()"
					:text="warning.text"
					:hint="warning.hint"
					:help-link="getHelpLink()"
				>
				</enable-warning>
			</div>
			<div class="ui-btn-container inventory-management__card-footer">
				<button
					v-if="!options.isBlocked"
					@click="onBack"
					class="ui-btn ui-btn-light-border ui-btn-round ui-btn-lg"
				>
					{{$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_BUTTON_BACK')}}
				</button>
				<button
					@click="startEnabling"
					class="ui-btn ui-btn-primary ui-btn-round ui-btn-lg"
					:class="startEnablingButtonClass"
				>
					{{$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_POPUP_BUTTON_NEXT')}}
				</button>
			</div>
		</div>
		<popup-field
			@enable="onecEnable"
			@cancel="isShownPopup = false"
			:isShown="isShownPopup"
			:isLoading="isLoading"
			:title="popupTitle"
			:texts="popupTexts"
			:primaryButtonText="popupPrimaryButtonText"
		/>
	`
	};

	const TitleBox = {
		props: {
			options: {
				type: Object,
				required: true
			}
		},
		template: `
		<div v-if="options !== null" class="inventory-management-card-title-box">
			<div v-html="options.title" class="inventory-management-card-title"></div>
			<div
				v-if="options.subTitle"
				v-html="options.subTitle" class="inventory-management-card-subtitle">
			</div>
		</div>
	`
	};

	const InventoryCardBox = {
		created() {
			if (this.initEnableMode) {
				this.startEnable(this.initEnableMode);
			}
		},
		mounted() {
			if (this.enableMode === null) {
				this.$Bitrix.Application.instance.sendOpenedEvent();
			}
		},
		props: {
			initEnableMode: {
				type: String,
				required: false,
				default: null
			},
			availableModes: {
				type: Object,
				required: true
			},
			currentMode: {
				type: String,
				required: true
			},
			hasConductedDocumentsOrQuantities: {
				type: Boolean,
				required: true
			},
			areTherePublishedShops: {
				type: Boolean,
				required: true
			},
			areThereActiveProducts: {
				type: Boolean,
				required: true
			},
			inventoryManagementSource: {
				type: String,
				required: false,
				default: ''
			}
		},
		data() {
			return {
				enableMode: null,
				hoveredMode: null
			};
		},
		components: {
			CardBoxB24,
			CardBoxB24Solo,
			CardBoxOnec,
			EnableB24,
			EnableOnec,
			TitleBox
		},
		computed: {
			b24Mode() {
				return ModeList.MODE_B24;
			},
			onecMode() {
				return ModeList.MODE_1C;
			},
			titleBoxOptions() {
				if (this.enableMode) {
					if (this.enableMode === ModeList.MODE_1C) {
						return {
							title: this.$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_SLIDER_TITLE_ENABLE_1C')
						};
					}
					return {
						title: this.$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_SLIDER_TITLE_ENABLE_B24'),
						subTitle: this.$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_SLIDER_SUBTITLE_ENABLE_B24')
					};
				}
				if (!this.isAvailable(ModeList.MODE_1C)) {
					return null;
				}
				return {
					title: this.$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_SLIDER_TITLE'),
					subTitle: this.$Bitrix.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_SLIDER_SUBTITLE')
				};
			}
		},
		methods: {
			isHovered(mode) {
				if (mode === this.b24Mode) {
					return this.hoveredMode === mode || !this.hoveredMode && (this.currentMode === mode || !this.currentMode);
				}
				return this.hoveredMode === mode || !this.hoveredMode && this.currentMode === mode;
			},
			isAvailable(mode) {
				return Boolean(this.availableModes[mode]);
			},
			isActive(mode) {
				return this.currentMode === mode;
			},
			isEnabling(mode) {
				return this.enableMode === mode;
			},
			getEnableOptions(mode) {
				const result = this.availableModes[mode] ?? {};
				result.currentMode = this.currentMode;
				result.isBlocked = main_core.Type.isStringFilled(this.initEnableMode);
				result.inventoryManagementSource = this.inventoryManagementSource;
				result.hasConductedDocumentsOrQuantities = this.hasConductedDocumentsOrQuantities;
				result.areTherePublishedShops = this.areTherePublishedShops;
				result.areThereActiveProducts = this.areThereActiveProducts;
				return result;
			},
			discardEnable() {
				if (this.initEnableMode) {
					return;
				}
				this.enableMode = null;
			},
			enableB24() {
				this.startEnable(ModeList.MODE_B24);
			},
			enableOnec() {
				this.startEnable(ModeList.MODE_1C);
			},
			startEnable(mode) {
				if (this.currentMode === mode) {
					return;
				}
				this.$Bitrix.Application.instance.sendStep2ProceededEvent(mode);
				this.enableMode = mode;
			},
			onCardBoxEnter(mode) {
				this.hoveredMode = mode;
			},
			onCardBoxLeave() {
				this.hoveredMode = null;
			},
			getModesAccessibleName() {
				return main_core.Loc.getMessage('CATALOG_STORE_ENABLE_WIZARD_MODES_ARIA');
			},
			isModeTabStop(mode) {
				if (mode === this.onecMode) {
					return this.isActive(this.onecMode);
				}
				return !this.isActive(this.onecMode);
			},
			/**
			 * The mode cards form a radio group: arrows and Home/End move focus between the modes with a roving
			 * tab stop, Space or Enter picks the focused mode.
			 */
			onModeGroupKeydown(event) {
				const radios = [...this.$refs.modeGroup.querySelectorAll('[role="radio"]')];
				const index = radios.indexOf(document.activeElement);
				if (index < 0 || event.altKey || event.ctrlKey || event.metaKey) {
					return;
				}
				const last = radios.length - 1;
				const targets = {
					ArrowRight: index === last ? 0 : index + 1,
					ArrowDown: index === last ? 0 : index + 1,
					ArrowLeft: index === 0 ? last : index - 1,
					ArrowUp: index === 0 ? last : index - 1,
					Home: 0,
					End: last
				};
				const target = targets[event.key];
				if (main_core.Type.isUndefined(target)) {
					return;
				}
				event.preventDefault();
				radios.forEach((radio, radioIndex) => {
					radio.setAttribute('tabindex', radioIndex === target ? '0' : '-1');
				});
				radios[target].focus();
			}
		},
		template: `
		<title-box :options="titleBoxOptions"></title-box>
		<div v-if="enableMode" class="inventory-management__inner">
			<enable-b24
				v-if="isEnabling(b24Mode)"
				:options="getEnableOptions(b24Mode)"
				@back="discardEnable"
			>
			</enable-b24>
			<enable-onec
				v-if="isEnabling(onecMode)"
				:options="getEnableOptions(onecMode)"
				@back="discardEnable"
			>
			</enable-onec>
		</div>
		<template v-else>
			<div
				v-if="isAvailable(onecMode)"
				ref="modeGroup"
				class="inventory-management__card-box"
				role="radiogroup"
				:aria-label="getModesAccessibleName()"
				@keydown="onModeGroupKeydown"
			>
				<card-box-b24
					:isActive="isActive(b24Mode)"
					:isHovered="isHovered(b24Mode)"
					:isTabStop="isModeTabStop(b24Mode)"
					@pick="enableB24"
					@enter="onCardBoxEnter(b24Mode)"
					@leave="onCardBoxLeave()"
				>
				</card-box-b24>
				<card-box-onec
					:isActive="isActive(onecMode)"
					:isHovered="isHovered(onecMode)"
					:isTabStop="isModeTabStop(onecMode)"
					@pick="enableOnec"
					@enter="onCardBoxEnter(onecMode)"
					@leave="onCardBoxLeave()"
				>
				</card-box-onec>
			</div>
			<card-box-b24-solo
				v-else
				:isActive="isActive(b24Mode)"
				:isHovered="isHovered(b24Mode)"
				@pick="enableB24"
			>
			</card-box-b24-solo>
		</template>
	`
	};

	class EnableWizard {
		#params;
		#analytics;
		#template;
		constructor(params, analytics) {
			this.#params = params;
			this.#analytics = analytics;
		}
		getCardTemplate() {
			const app = this;
			if (!this.#template) {
				this.#template = main_core.Tag.render`<div id="inventory-management-card-wrap"></div>`;
				ui_vue3.BitrixVue.createApp({
					...InventoryCardBox,
					beforeCreate() {
						this.$bitrix.Application.set(app);
					}
				}, this.#params).mount(this.#template);
			}
			return this.#template;
		}
		render(node) {
			main_core.Dom.append(this.getCardTemplate(), node);
		}
		sendOpenedEvent() {
			this.#sendEvent({
				...this.#analytics,
				event: 'opened'
			});
		}
		sendStep2ProceededEvent(mode) {
			this.#sendEvent({
				...this.#analytics,
				event: 'step2_proceeded',
				p2: `choose_${mode}`
			});
		}
		sendEnableProceededEvent(mode) {
			this.#sendEvent({
				...this.#analytics,
				event: 'enable_proceeded',
				p2: `choose_${mode}`
			});
		}
		sendEnableDoneEvent(mode, status) {
			this.#sendEvent({
				...this.#analytics,
				event: 'enable_done',
				status,
				p2: `choose_${mode}`
			});
		}
		#sendEvent(data) {
			main_core.Runtime.loadExtension('ui.analytics').then(exports => {
				const {
					sendData
				} = exports;
				sendData(data);
			});
		}
	}

	class Disabler {
		#popup;
		#options;
		constructor(options = {}) {
			this.#options = options;
			const hasCriticalErrors = this.#getPopupTexts().some(text => text.critical === true);
			this.#popup = new Popup({
				helpCode: this.#getSetting('availableModes').length > 1 ? '20233748' : '15992592',
				width: hasCriticalErrors ? null : 'auto',
				title: this.#getPopupTitle(),
				texts: this.#getPopupTexts(),
				hideHelp: !hasCriticalErrors,
				hideIcon: !hasCriticalErrors,
				primaryButtonText: hasCriticalErrors ? main_core.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_POPUP_BUTTON_TURN_OFF_ANYWAY') : main_core.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_POPUP_BUTTON_TURN_OFF'),
				primaryButtonClass: hasCriticalErrors ? 'ui-btn-danger' : 'ui-btn-primary',
				secondaryButtonText: main_core.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_POPUP_BUTTON_CANCEL'),
				events: {
					onPrimaryClick: () => this.#disable(),
					onSecondaryClick: () => this.#popup.show(false),
					onClose: () => {}
				}
			});
		}
		open() {
			this.#popup.show(true);
		}
		sendDisableDoneEvent(status) {
			this.#sendEvent({
				tool: 'inventory',
				category: 'settings',
				event: 'disable_done',
				c_section: 'settings',
				p1: `mode_${this.#getSetting('currentMode')}`,
				status
			});
		}
		#getPopupTitle() {
			if (this.#getSetting('currentMode') === ModeList.MODE_B24) {
				if (this.#getSetting('isWithOrdersMode') === true) {
					return main_core.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_NOT_ABLE_TO_TURN_BACK_TITLE').replace('[break]', '<br>');
				}
				if (this.#hasConductedDocumentsOrQuantities()) {
					return main_core.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_DATA_WILL_BE_DELETED_2').replace('[break]', '<br>');
				}
			}
			return '';
		}
		#getPopupTexts() {
			const result = [];
			if (this.#getSetting('currentMode') === ModeList.MODE_B24) {
				if (this.#hasConductedDocumentsOrQuantities()) {
					result.push({
						critical: true,
						text: main_core.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_DELETE_DOCUMENTS_AND_QUANTITY_TEXT_ON_DISABLE_B24_TEXT_1')
					}, {
						critical: true,
						text: main_core.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_DELETE_DOCUMENTS_AND_QUANTITY_TEXT_ON_DISABLE_B24_TEXT_2')
					});
				}
				if (this.#getSetting('isWithOrdersMode') === true) {
					result.push({
						critical: true,
						text: main_core.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_NOT_ABLE_TO_TURN_BACK_TEXT').replace('[break]', '<br>')
					});
				}
			}
			if (result.length === 0) {
				result.push({
					text: main_core.Loc.getMessage('CATALOG_INVENTORY_MANAGEMENT_DISABLE_CONFIRMATION_TEXT')
				});
			}
			return result;
		}
		#disable() {
			this.#popup.load(true);
			Service.disable().then(() => {
				this.sendDisableDoneEvent('success');
				this.#options.events?.onDisabled?.();
			}).catch(error => {
				this.sendDisableDoneEvent(`error_${error?.customData?.analyticsCode ?? 'unknown'}`);
				top.BX.UI.Notification.Center.notify({
					content: main_core.Text.encode(error.message)
				});
			}).finally(() => {
				this.#popup.load(false);
				this.#popup.show(false);
			});
		}
		#getSetting(name) {
			return main_core.Extension.getSettings('catalog.store-enable-wizard').get(name);
		}
		#sendEvent(data) {
			main_core.Runtime.loadExtension('ui.analytics').then(exports => {
				const {
					sendData
				} = exports;
				sendData(data);
			});
		}
		#hasConductedDocumentsOrQuantities() {
			if (main_core.Type.isBoolean(this.#options.hasConductedDocumentsOrQuantities)) {
				return this.#options.hasConductedDocumentsOrQuantities;
			}
			return true;
		}
	}

	exports.AnalyticsContextList = AnalyticsContextList;
	exports.Disabler = Disabler;
	exports.EnableWizard = EnableWizard;
	exports.EnableWizardOpener = EnableWizardOpener;
	exports.ModeList = ModeList;

})(this.BX.Catalog.Store = this.BX.Catalog.Store || {}, BX, BX.Main, BX.UI.IconSet, BX.UI, BX.UI, BX, BX.Catalog.StoreA11y, BX.Catalog, window, window, window, BX.Vue3);
//# sourceMappingURL=index.bundle.js.map
