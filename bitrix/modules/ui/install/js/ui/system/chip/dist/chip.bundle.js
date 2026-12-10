/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
this.BX.UI.System = this.BX.UI.System || {};
(function (exports, ui_iconSet_api_vue, ui_iconSet_outline, main_core, ui_iconSet_api_core) {
	'use strict';

	const ChipDesign = Object.freeze({
		Filled: 'filled',
		FilledSuccess: 'filled-success',
		FilledAlert: 'filled-alert',
		FilledWarning: 'filled-warning',
		FilledNoAccent: 'filled-no-accent',
		FilledInverted: 'filled-inverted',
		FilledSuccessInverted: 'filled-success-inverted',
		FilledAlertInverted: 'filled-alert-inverted',
		FilledWarningInverted: 'filled-warning-inverted',
		FilledNoAccentInverted: 'filled-no-accent-inverted',
		FilledBitrixGpt: 'filled-bitrix-gpt',
		Tinted: 'tinted',
		TintedSuccess: 'tinted-success',
		TintedAlert: 'tinted-alert',
		TintedWarning: 'tinted-warning',
		TintedNoAccent: 'tinted-no-accent',
		TintedBitrixGpt: 'tinted-bitrix-gpt',
		OutlineAccent: 'outline-accent',
		OutlineAccent2: 'outline-accent-2',
		OutlineSuccess: 'outline-success',
		OutlineAlert: 'outline-alert',
		OutlineWarning: 'outline-warning',
		Outline: 'outline',
		OutlineNoAccent: 'outline-no-accent',
		OutlineCopilot: 'outline-copilot',
		OutlineBitrixGpt: 'outline-bitrix-gpt',
		ShadowNoAccent: 'shadow-no-accent',
		Shadow: 'shadow',
		ShadowAccent: 'shadow-accent',
		ShadowDisabled: 'shadow-disabled',
		ShadowOutlineAccent2: 'shadow-outline-accent-2',
		ShadowOutline: 'shadow-outline',
		Disabled: 'disabled'
	});
	const ChipSize = Object.freeze({
		Lg: 'l',
		Md: 'm',
		Sm: 's',
		Xs: 'xs'
	});
	const IMAGE_STACK_LIMIT = 3;

	const Chip$1 = {
		name: 'UiChip',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			size: {
				type: String,
				default: ChipSize.Lg
			},
			design: {
				type: String,
				default: ChipDesign.Outline
			},
			icon: {
				type: String,
				default: null
			},
			iconColor: {
				type: String,
				default: null
			},
			iconBackground: {
				type: String,
				default: null
			},
			image: {
				type: Object,
				default: null
			},
			images: {
				type: Array,
				default: () => []
			},
			text: {
				type: String,
				default: ''
			},
			rounded: {
				type: Boolean,
				default: false
			},
			collapsed: {
				type: Boolean,
				default: false
			},
			withClear: {
				type: Boolean,
				default: false
			},
			dropdown: {
				type: Boolean,
				default: false
			},
			lock: {
				type: Boolean,
				default: false
			},
			compact: {
				type: Boolean,
				default: true
			},
			trimmable: {
				type: Boolean,
				default: false
			}
		},
		emits: ['click', 'clear'],
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		computed: {
			displayText() {
				return this.text ?? '';
			},
			stackedImages() {
				return this.images.slice(0, IMAGE_STACK_LIMIT);
			},
			hasStackedImages() {
				return this.stackedImages.length > 0;
			}
		},
		methods: {
			handleKeydown(event) {
				if (event.key === 'Enter' && !(event.ctrlKey || event.metaKey)) {
					this.$emit('click');
				}
			}
		},
		template: `
		<div
			class="ui-chip"
			:class="[
				'--' + design,
				'--' + size,
				{
					'--rounded': rounded,
					'--collapsed': collapsed,
					'--compact': compact,
					'--trimmable': trimmable,
					'--with-right-icon': withClear || dropdown,
					'--no-text': displayText.length === 0,
				},
			]"
			tabindex="0"
			@keydown="handleKeydown"
			@click="$emit('click')"
		>
			<div v-if="hasStackedImages" class="ui-chip-icon-stack">
				<img
					v-for="(stackedImage, index) in stackedImages"
					:key="index"
					class="ui-chip-icon --image"
					:src="stackedImage.src"
					:alt="stackedImage.alt || ''"
				>
			</div>
			<img v-else-if="image" class="ui-chip-icon --image" :src="image.src" :alt="image.alt || ''">
			<div
				v-else-if="icon"
				class="ui-chip-icon"
				:class="{ '--with-background': Boolean(iconBackground) }"
				:style="{ '--icon-background': iconBackground }"
			>
				<BIcon :name="icon" :color="iconColor"/>
			</div>
			<div class="ui-chip-text">{{ displayText }}</div>
			<BIcon v-if="dropdown" class="ui-chip-right-icon" :name="Outline.CHEVRON_DOWN_M"/>
			<BIcon v-if="withClear" class="ui-chip-right-icon" :name="Outline.CROSS_M" @click.stop="$emit('clear')"/>
			<BIcon v-if="lock" class="ui-chip-lock" :name="Outline.LOCK_M"/>
		</div>
	`
	};

	var vue = Object.freeze({
		__proto__: null,
		Chip: Chip$1,
		ChipDesign: ChipDesign,
		ChipSize: ChipSize,
		IMAGE_STACK_LIMIT: IMAGE_STACK_LIMIT
	});

	class Chip {
		static #instances = new WeakMap();
		#size;
		#design;
		#icon = null;
		#iconColor = null;
		#iconBackground = null;
		#image = null;
		#images = [];
		#text;
		#rounded;
		#collapsed;
		#withClear;
		#dropdown;
		#dropdownActive;
		#lock;
		#compact;
		#trimmable;
		#onClick = null;
		#onClear = null;
		#wrapper = null;
		#iconElement = null;
		#dropdownIconElement = null;
		#iconInstance = null;
		constructor(options = {}) {
			this.#size = options.size ?? ChipSize.Lg;
			this.#design = options.design ?? ChipDesign.Outline;
			this.#icon = options.icon ?? null;
			this.#iconColor = options.iconColor ?? null;
			this.#iconBackground = options.iconBackground ?? null;
			this.#image = options.image ?? null;
			this.#images = options.images ?? [];
			this.#text = Chip.#normalizeText(options.text);
			this.#rounded = options.rounded === true;
			this.#collapsed = options.collapsed === true;
			this.#withClear = options.withClear === true;
			this.#dropdown = options.dropdown === true;
			this.#dropdownActive = options.dropdownActive === true;
			this.#lock = options.lock === true;
			this.#compact = options.compact ?? true;
			this.#trimmable = options.trimmable === true;
			this.#onClick = options.onClick ?? null;
			this.#onClear = options.onClear ?? null;
		}
		static #normalizeText(text) {
			return main_core.Type.isNil(text) ? '' : String(text);
		}
		static getByNode(node) {
			if (!main_core.Type.isDomNode(node)) {
				return null;
			}
			const chipNode = node.closest('.ui-chip');
			return chipNode ? Chip.#instances.get(chipNode) ?? null : null;
		}
		render() {
			if (this.#wrapper) {
				return this.#wrapper;
			}
			const wrapper = main_core.Tag.render`
			<div class="ui-chip ${this.#getModifierClasses()}">
				${this.#renderIcon()}
				${this.#renderText()}
				${this.#renderDropdownIcon()}
				${this.#renderClearIcon()}
				${this.#renderLock()}
			</div>
		`;
			this.#wrapper = wrapper;
			main_core.Dom.attr(wrapper, 'tabindex', '0');
			Chip.#instances.set(wrapper, this);
			this.#bindEvents();
			return wrapper;
		}
		#getModifierClasses() {
			const classes = [`--${this.#design}`, `--${this.#size}`];
			if (this.#rounded) {
				classes.push('--rounded');
			}
			if (this.#collapsed) {
				classes.push('--collapsed');
			}
			if (this.#compact) {
				classes.push('--compact');
			}
			if (this.#trimmable) {
				classes.push('--trimmable');
			}
			if (this.#withClear || this.#dropdown) {
				classes.push('--with-right-icon');
			}
			if (this.#text.length === 0) {
				classes.push('--no-text');
			}
			return classes.join(' ');
		}
		#renderIcon() {
			if (this.#images.length > 0) {
				const stack = main_core.Tag.render`<div class="ui-chip-icon-stack"></div>`;
				this.#images.slice(0, IMAGE_STACK_LIMIT).forEach(image => {
					main_core.Dom.append(this.#renderImage(image), stack);
				});
				this.#iconElement = stack;
				return stack;
			}
			if (this.#image) {
				const imageElement = this.#renderImage(this.#image);
				this.#iconElement = imageElement;
				return imageElement;
			}
			if (this.#icon) {
				const iconElement = main_core.Tag.render`<div class="ui-chip-icon"></div>`;
				this.#iconElement = iconElement;
				if (this.#iconBackground) {
					main_core.Dom.addClass(iconElement, '--with-background');
					main_core.Dom.style(iconElement, '--icon-background', this.#iconBackground);
				}
				const iconInstance = new ui_iconSet_api_core.Icon({
					icon: this.#icon,
					color: this.#iconColor || undefined
				});
				this.#iconInstance = iconInstance;
				iconInstance.renderTo(iconElement);
				return iconElement;
			}
			return null;
		}
		#renderImage(image) {
			return main_core.Tag.render`
			<img class="ui-chip-icon --image" src="${image.src}" alt="${image.alt || ''}">
		`;
		}
		#renderText() {
			const textElement = main_core.Tag.render`<div class="ui-chip-text"></div>`;
			textElement.textContent = this.#text;
			return textElement;
		}
		#renderDropdownIcon() {
			if (this.#dropdown) {
				const element = main_core.Tag.render`<div class="ui-chip-right-icon ui-chip-dropdown-icon"></div>`;
				this.#dropdownIconElement = element;
				const instance = new ui_iconSet_api_core.Icon({
					icon: ui_iconSet_api_core.Outline.CHEVRON_DOWN_M
				});
				instance.renderTo(element);
				this.#updateDropdownStyle();
				return element;
			}
			return null;
		}
		#renderClearIcon() {
			if (this.#withClear) {
				const element = main_core.Tag.render`<div class="ui-chip-right-icon ui-chip-clear-icon"></div>`;
				const instance = new ui_iconSet_api_core.Icon({
					icon: ui_iconSet_api_core.Outline.CROSS_M
				});
				instance.renderTo(element);
				return element;
			}
			return null;
		}
		#renderLock() {
			if (this.#lock) {
				const element = main_core.Tag.render`<div class="ui-chip-lock"></div>`;
				const instance = new ui_iconSet_api_core.Icon({
					icon: ui_iconSet_api_core.Outline.LOCK_M
				});
				instance.renderTo(element);
				return element;
			}
			return null;
		}
		#bindEvents() {
			if (this.#wrapper) {
				main_core.Event.bind(this.#wrapper, 'click', this.#handleClick.bind(this));
				main_core.Event.bind(this.#wrapper, 'keydown', this.#handleKeydown.bind(this));
				this.#bindClearEvent();
			}
		}
		#bindClearEvent() {
			if (this.#withClear && this.#wrapper) {
				const clearIcon = this.#wrapper.querySelector('.ui-chip-clear-icon');
				if (clearIcon) {
					main_core.Event.bind(clearIcon, 'click', this.#handleClear.bind(this));
				}
			}
		}
		#unbindClearEvent() {
			if (this.#wrapper) {
				const clearIcon = this.#wrapper.querySelector('.ui-chip-clear-icon');
				if (clearIcon) {
					main_core.Event.unbindAll(clearIcon);
				}
			}
		}
		#handleClick(event) {
			if (main_core.Type.isFunction(this.#onClick)) {
				this.#onClick(event);
			}
		}
		#handleKeydown(event) {
			if (event.key === 'Enter' && !(event.ctrlKey || event.metaKey) && main_core.Type.isFunction(this.#onClick)) {
				this.#onClick(event);
			}
		}
		#handleClear(event) {
			event.stopPropagation();
			if (main_core.Type.isFunction(this.#onClear)) {
				this.#onClear(event);
			}
		}
		#updateClasses() {
			if (!this.#wrapper) {
				return;
			}
			this.#wrapper.className = `ui-chip ${this.#getModifierClasses()}`;
		}
		getWrapper() {
			return this.#wrapper;
		}
		setSize(size) {
			this.#size = size;
			this.#updateClasses();
		}
		getSize() {
			return this.#size;
		}
		setDesign(design) {
			this.#design = design;
			this.#updateClasses();
		}
		getDesign() {
			return this.#design;
		}
		setIcon(icon) {
			this.#icon = icon;
			this.#updateIcon();
		}
		getIcon() {
			return this.#icon;
		}
		setIconColor(color) {
			this.#iconColor = color;
			if (this.#iconInstance) {
				this.#iconInstance.setColor(color ?? '');
			}
		}
		getIconColor() {
			return this.#iconColor;
		}
		setIconBackground(background) {
			this.#iconBackground = background;
			this.#updateIcon();
		}
		getIconBackground() {
			return this.#iconBackground;
		}
		setImage(image) {
			this.#image = image;
			this.#updateIcon();
		}
		getImage() {
			return this.#image;
		}
		setImages(images) {
			this.#images = images ?? [];
			this.#updateIcon();
		}
		getImages() {
			return this.#images;
		}
		setText(text) {
			this.#text = Chip.#normalizeText(text);
			if (this.#wrapper) {
				const textElement = this.#wrapper.querySelector('.ui-chip-text');
				if (textElement) {
					textElement.textContent = this.#text;
				}
				this.#updateClasses();
			}
		}
		getText() {
			return this.#text;
		}
		setRounded(rounded) {
			this.#rounded = rounded === true;
			this.#updateClasses();
		}
		isRounded() {
			return this.#rounded;
		}
		setCollapsed(collapsed) {
			this.#collapsed = collapsed === true;
			this.#updateClasses();
		}
		isCollapsed() {
			return this.#collapsed;
		}
		setWithClear(withClear) {
			this.#withClear = withClear === true;
			this.#updateClearIcon();
			this.#updateClasses();
		}
		isWithClear() {
			return this.#withClear;
		}
		setDropdown(dropdown) {
			this.#dropdown = dropdown === true;
			this.#updateDropdownIcon();
			this.#updateClasses();
		}
		isDropdown() {
			return this.#dropdown;
		}
		setDropdownActive(active) {
			this.#dropdownActive = active === true;
			this.#updateDropdownStyle();
		}
		isDropdownActive() {
			return this.#dropdownActive;
		}
		setLock(lock) {
			this.#lock = lock === true;
			this.#updateLock();
			this.#updateClasses();
		}
		isLock() {
			return this.#lock;
		}
		setCompact(compact = true) {
			this.#compact = compact;
			this.#updateClasses();
		}
		isCompact() {
			return this.#compact;
		}
		setTrimmable(trimmable) {
			this.#trimmable = trimmable === true;
			this.#updateClasses();
		}
		isTrimmable() {
			return this.#trimmable;
		}
		setOnClick(callback) {
			this.#onClick = callback;
		}
		setOnClear(callback) {
			this.#onClear = callback;
		}
		#updateIcon() {
			if (!this.#wrapper) {
				return;
			}
			if (this.#iconElement) {
				main_core.Dom.remove(this.#iconElement);
			}
			this.#iconInstance = null;
			this.#iconElement = null;
			const newIcon = this.#renderIcon();
			if (newIcon) {
				const textElement = this.#wrapper.querySelector('.ui-chip-text');
				if (textElement) {
					main_core.Dom.insertBefore(newIcon, textElement);
				} else {
					this.#wrapper.prepend(newIcon);
				}
			}
			this.#updateClasses();
		}
		#updateDropdownIcon() {
			if (!this.#wrapper) {
				return;
			}
			const oldDropdownIcon = this.#wrapper.querySelector('.ui-chip-dropdown-icon');
			if (oldDropdownIcon) {
				main_core.Dom.remove(oldDropdownIcon);
			}
			this.#dropdownIconElement = null;
			const newDropdownIcon = this.#renderDropdownIcon();
			if (newDropdownIcon) {
				const clearIcon = this.#wrapper.querySelector('.ui-chip-clear-icon');
				const lockElement = this.#wrapper.querySelector('.ui-chip-lock');
				if (clearIcon) {
					main_core.Dom.insertBefore(newDropdownIcon, clearIcon);
				} else if (lockElement) {
					main_core.Dom.insertBefore(newDropdownIcon, lockElement);
				} else {
					this.#wrapper.append(newDropdownIcon);
				}
			}
		}
		#updateClearIcon() {
			if (!this.#wrapper) {
				return;
			}
			const oldClearIcon = this.#wrapper.querySelector('.ui-chip-clear-icon');
			if (oldClearIcon) {
				this.#unbindClearEvent();
				main_core.Dom.remove(oldClearIcon);
			}
			const newClearIcon = this.#renderClearIcon();
			if (newClearIcon) {
				const lockElement = this.#wrapper.querySelector('.ui-chip-lock');
				if (lockElement) {
					main_core.Dom.insertBefore(newClearIcon, lockElement);
				} else {
					this.#wrapper.append(newClearIcon);
				}
				this.#bindClearEvent();
			}
		}
		#updateLock() {
			if (!this.#wrapper) {
				return;
			}
			const oldLock = this.#wrapper.querySelector('.ui-chip-lock');
			if (oldLock) {
				main_core.Dom.remove(oldLock);
			}
			const newLock = this.#renderLock();
			if (newLock) {
				this.#wrapper.append(newLock);
			}
		}
		#updateDropdownStyle() {
			if (this.#dropdownIconElement && this.#dropdownActive) {
				main_core.Dom.style(this.#dropdownIconElement, 'transform', 'rotate(180deg)');
			} else if (this.#dropdownIconElement) {
				main_core.Dom.style(this.#dropdownIconElement, 'transform', '');
			}
		}
		destroy() {
			if (this.#wrapper) {
				Chip.#instances.delete(this.#wrapper);
				main_core.Event.unbindAll(this.#wrapper);
				if (this.#withClear) {
					const clearIcon = this.#wrapper.querySelector('.ui-chip-clear-icon');
					if (clearIcon) {
						main_core.Event.unbindAll(clearIcon);
					}
				}
				main_core.Dom.remove(this.#wrapper);
			}
			this.#iconInstance = null;
			this.#wrapper = null;
			this.#iconElement = null;
			this.#dropdownIconElement = null;
		}
	}

	exports.Chip = Chip;
	exports.ChipDesign = ChipDesign;
	exports.ChipSize = ChipSize;
	exports.Vue = vue;

})(this.BX.UI.System.Chip = this.BX.UI.System.Chip || {}, BX.UI.IconSet, window, BX, BX.UI.IconSet);
//# sourceMappingURL=chip.bundle.js.map
