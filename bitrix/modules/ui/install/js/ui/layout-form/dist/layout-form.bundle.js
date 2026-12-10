/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_designTokens, ui_forms, main_core_events) {
	'use strict';

	const animations = new WeakMap();
	const boundRows = new WeakSet();
	const handledEvents = new WeakMap();
	function getCheckbox(node) {
		return node.querySelector(LayoutForm.CHECKBOX_SELECTOR);
	}
	function getToggleableBlock(node) {
		const block = node.nextElementSibling;
		return block && block.scrollHeight > 0 ? block : null;
	}
	function isBlockOpen(block) {
		const animation = animations.get(block);
		if (animation) {
			return animation.phase === 'opening';
		}
		return main_core.Dom.hasClass(block, LayoutForm.SHOW_CLASS);
	}
	function isBlockFullyOpen(block) {
		const animation = animations.get(block);
		if (animation) {
			return animation.phase === 'closing' && animation.wasOpen;
		}
		return main_core.Dom.hasClass(block, LayoutForm.SHOW_CLASS);
	}
	function stopAnimation(block) {
		const animation = animations.get(block);
		if (!animation) {
			return;
		}
		if (animation.phase === 'opening') {
			main_core.Event.unbind(block, 'transitionend', animation.onEnd);
			main_core.Event.unbind(block, 'transitioncancel', animation.onEnd);
		} else {
			cancelAnimationFrame(animation.frame);
		}
		animations.delete(block);
	}
	function hasTransition(block) {
		if (!main_core.Type.isFunction(block.getAnimations)) {
			return true;
		}
		return block.getAnimations().some(animation => 'transitionProperty' in animation);
	}
	function getContentHeight(block) {
		const style = getComputedStyle(block);
		if (style.boxSizing === 'border-box') {
			return block.scrollHeight;
		}
		return block.scrollHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
	}
	function finishOpening(block) {
		stopAnimation(block);
		main_core.Dom.style(block, 'height', 'auto');
	}
	function isInsideNestedRow(node, target) {
		let element = main_core.Type.isElementNode(target) ? target : null;
		while (element && element !== node) {
			const previous = element.previousElementSibling;
			if (boundRows.has(element) || previous !== null && boundRows.has(previous)) {
				return true;
			}
			element = element.parentElement;
		}
		return false;
	}
	function setOpen(node, open) {
		const checkbox = getCheckbox(node);
		const block = getToggleableBlock(node);
		if (!checkbox || !block) {
			return false;
		}
		const height = getContentHeight(block);
		const wasFullyOpen = isBlockFullyOpen(block);
		const isClosed = !animations.has(block) && !main_core.Dom.hasClass(block, LayoutForm.SHOW_CLASS);
		stopAnimation(block);
		checkbox.checked = open;
		if (!open && isClosed) {
			return true;
		}
		if (!open) {
			main_core.Dom.style(block, 'height', `${height}px`);
			block.getBoundingClientRect();
			const frame = requestAnimationFrame(() => {
				animations.delete(block);
				main_core.Dom.style(block, 'height', '0');
				main_core.Dom.removeClass(block, LayoutForm.SHOW_CLASS);
			});
			animations.set(block, {
				phase: 'closing',
				frame,
				wasOpen: wasFullyOpen
			});
		} else if (wasFullyOpen) {
			main_core.Dom.style(block, 'height', 'auto');
			main_core.Dom.addClass(block, LayoutForm.SHOW_CLASS);
		} else {
			main_core.Dom.style(block, 'height', `${height}px`);
			main_core.Dom.addClass(block, LayoutForm.SHOW_CLASS);
			const onEnd = event => {
				const isCutShortClosing = event.type === 'transitioncancel' && block.getClientRects().length > 0;
				if (event.target !== block || isCutShortClosing) {
					return;
				}
				finishOpening(block);
			};
			animations.set(block, {
				phase: 'opening',
				onEnd
			});
			main_core.Event.bind(block, 'transitionend', onEnd);
			main_core.Event.bind(block, 'transitioncancel', onEnd);
			if (!hasTransition(block)) {
				finishOpening(block);
			}
		}
		return true;
	}
	function followCheckbox(node) {
		const checkbox = getCheckbox(node);
		const block = getToggleableBlock(node);
		if (!checkbox || !block) {
			return false;
		}
		return isBlockOpen(block) === checkbox.checked || setOpen(node, checkbox.checked);
	}
	function closeUncheckedBlock(node) {
		const checkbox = getCheckbox(node);
		const block = node.nextElementSibling;
		if (!checkbox || checkbox.checked || !block || !isBlockOpen(block)) {
			return false;
		}
		return setOpen(node, false);
	}
	class LayoutForm extends main_core_events.EventEmitter {
		static HIDDEN_ATTRIBUTE = 'data-form-row-hidden';
		static SHOW_CLASS = 'ui-form-row-hidden-show';
		static CHECKBOX_SELECTOR = '.ui-ctl-element[type="checkbox"]';
		params;
		container;
		nodes;
		#boundNodes = new WeakSet();
		constructor(params) {
			super();
			this.setEventNamespace('BX.UI.LayoutForm');
			this.params = params ?? {};
			this.container = this.params.container ?? document.documentElement;
			this.nodes = null;
			this.init();
		}
		init() {
			this.nodes = [...this.container.querySelectorAll(`[${LayoutForm.HIDDEN_ATTRIBUTE}]`)];
			this.nodes.forEach(node => {
				const checkbox = getCheckbox(node);
				if (!checkbox) {
					return;
				}
				main_core.Dom.style(checkbox, 'pointerEvents', 'none');
				if (this.#boundNodes.has(node)) {
					this.checkInitialBlockVisibility(node);
					return;
				}
				this.#boundNodes.add(node);
				boundRows.add(node);
				main_core.Event.bind(node, 'click', event => this.#onClick(node, event));
				main_core.Event.bind(node, 'change', event => this.#onChange(node, event));
				this.checkInitialBlockVisibility(node);
			});
		}
		checkInitialBlockVisibility(node) {
			const checkbox = getCheckbox(node);
			if (checkbox && checkbox.checked) {
				const block = node.nextElementSibling;
				if (block && (animations.get(block)?.phase !== 'opening' || !hasTransition(block))) {
					stopAnimation(block);
					main_core.Dom.style(block, 'height', 'auto');
					main_core.Dom.addClass(block, LayoutForm.SHOW_CLASS);
				}
			}
		}
		toggleBLock(node) {
			const checkbox = getCheckbox(node);
			return checkbox ? setOpen(node, !checkbox.checked) : false;
		}
		#onClick(node, event) {
			if (isInsideNestedRow(node, event.target)) {
				return;
			}
			const checkbox = getCheckbox(node);
			if (checkbox?.matches(':disabled')) {
				event.preventDefault();
				this.#toggleOnce(event, checkbox, () => closeUncheckedBlock(node));
				return;
			}
			if (checkbox !== null && event.target === checkbox && event.isTrusted) {
				if (!getToggleableBlock(node)) {
					event.preventDefault();
				}
				return;
			}
			event.preventDefault();
			this.#toggleOnce(event, checkbox, () => this.toggleBLock(node) !== false);
		}
		#onChange(node, event) {
			if (isInsideNestedRow(node, event.target)) {
				return;
			}
			const checkbox = getCheckbox(node);
			if (!checkbox || event.target !== checkbox || !event.isTrusted) {
				return;
			}
			this.#toggleOnce(event, checkbox, () => followCheckbox(node));
		}
		#toggleOnce(event, checkbox, toggle) {
			if (!handledEvents.has(event)) {
				handledEvents.set(event, toggle());
			}
			if (handledEvents.get(event)) {
				this.emit('onToggle', {
					checkbox
				});
			}
		}
	}

	exports.LayoutForm = LayoutForm;

})(this.BX.UI = this.BX.UI || {}, BX, window, BX, BX.Event);
//# sourceMappingURL=layout-form.bundle.js.map
