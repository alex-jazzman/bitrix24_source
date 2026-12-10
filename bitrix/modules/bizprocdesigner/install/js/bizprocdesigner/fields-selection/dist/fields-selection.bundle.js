/* eslint-disable */
this.BX = this.BX || {};
(function (exports, ui_designTokens, main_core, ui_a11y, bizproc_fields) {
	'use strict';

	const WRAPPER_CLASS = 'bizprocdesigner-fields-selection';
	const WRAPPER_TESTID = 'bizprocdesigner-fields-selection-wrap';
	const INSERT_BUTTON_CLASS = 'bizprocdesigner-fields-selection__insert';
	const INSERT_BUTTON_TESTID = 'bizprocdesigner-fields-selection-insert';
	const BUILDER_EXTENSION = 'bizprocdesigner.expression-builder';
	const VUE_EXTENSION = 'ui.vue3';
	function resolveFieldName(context, target, property) {
		const {
			fieldName
		} = context;
		if (main_core.Type.isStringFilled(fieldName)) {
			return fieldName;
		}
		const {
			Id: id
		} = property;
		if (main_core.Type.isStringFilled(id)) {
			return id;
		}
		if (main_core.Type.isNull(target)) {
			return '';
		}
		return target.name.endsWith('[]') ? target.name.slice(0, -2) : target.name;
	}
	function buildBuilderProps(params) {
		const {
			bindElement,
			target,
			sourcesProvider,
			close
		} = params;
		return {
			bindElement,
			initialValue: !main_core.Type.isNull(target) && bizproc_fields.isExpressionValue(target.value) ? target.value : '',
			sourcesProvider,
			onApply: value => {
				if (!main_core.Type.isNull(target) && target.isConnected) {
					bizproc_fields.writeApplied(target, value);
				}
				close();
			},
			onClose: close
		};
	}
	function reportFailedOpening(error) {
		console.error('[bizprocdesigner.fields-selection] the value constructor could not be loaded, ' + 'the click opened nothing', error);
	}
	function watchFocus() {
		let lastFocused = document.activeElement;
		const onFocusIn = event => {
			lastFocused = event.target;
		};
		main_core.Event.bind(document, 'focusin', onFocusIn, true);
		return {
			getLastFocused: () => lastFocused,
			release: () => main_core.Event.unbind(document, 'focusin', onFocusIn, true)
		};
	}
	class DesignerSelectionProvider {
		#sourcesProvider;
		#window = null;
		#openRequest = 0;
		constructor(options) {
			this.#sourcesProvider = options.sourcesProvider;
		}
		isAvailable() {
			return true;
		}
		supports(_property) {
			return true;
		}
		decorate(controlNode, property, context) {
			const target = context.writeTarget ?? null;
			const fieldName = resolveFieldName(context, target, property);
			if (main_core.Type.isNull(target)) {
				return controlNode;
			}
			if (!main_core.Type.isFunction(bizproc_fields.writeApplied)) {
				return controlNode;
			}
			const button = this.#renderInsertButton(fieldName);
			const wrapper = main_core.Tag.render`
			<div class="${WRAPPER_CLASS}" data-testid="${WRAPPER_TESTID}"></div>
		`;
			main_core.Dom.append(controlNode, wrapper);
			main_core.Dom.append(button, wrapper);
			main_core.Event.bind(button, 'click', () => {
				this.#showWindow(button, target, property, context).catch(reportFailedOpening);
			});
			return wrapper;
		}
		decorateByRole(_role, controlNode, property, context) {
			return this.decorate(controlNode, property, context);
		}
		openSelection(anchor, property, context, options) {
			this.#mountWindow(anchor, close => {
				const closeAndRestoreFocus = () => {
					close();
					if (anchor.isConnected) {
						anchor.focus();
					}
				};
				return {
					bindElement: anchor,
					initialValue: options.initialValue,
					sourcesProvider: () => this.#sourcesProvider(property, context),
					onApply: value => {
						options.onApply(value);
						closeAndRestoreFocus();
					},
					onClose: closeAndRestoreFocus
				};
			}).catch(reportFailedOpening);
		}
		release() {
			this.#cancelOpening();
			this.#closeWindow();
		}
		async #showWindow(bindElement, target, property, context) {
			await this.#mountWindow(bindElement, close => buildBuilderProps({
				bindElement,
				target,
				sourcesProvider: () => this.#sourcesProvider(property, context),
				close
			}));
		}
		async #mountWindow(bindElement, buildProps) {
			const request = this.#cancelOpening();
			this.#closeWindow();
			const loaded = await main_core.Runtime.loadExtension([BUILDER_EXTENSION, VUE_EXTENSION]);
			const builder = loaded;
			if (request !== this.#openRequest || !bindElement.isConnected) {
				return;
			}
			const focusWatch = watchFocus();
			const container = document.createElement('div');
			main_core.Dom.append(container, document.body);
			try {
				const app = builder.BitrixVue.createApp(builder.ExpressionBuilder, buildProps(() => {
					this.#closeWindow();
				}));
				app.mount(container);
				main_core.Dom.attr(bindElement, 'aria-expanded', 'true');
				const observer = new MutationObserver(() => {
					if (!bindElement.isConnected) {
						this.#closeWindowFollowingAnchor();
					}
				});
				observer.observe(document.body, {
					childList: true,
					subtree: true
				});
				this.#window = {
					app,
					container,
					bindElement,
					observer,
					focusWatch
				};
			} catch (error) {
				focusWatch.release();
				main_core.Dom.remove(container);
				throw error;
			}
		}
		#cancelOpening() {
			this.#openRequest += 1;
			return this.#openRequest;
		}
		#closeWindowFollowingAnchor() {
			if (main_core.Type.isNull(this.#window)) {
				return;
			}
			const focusedBeforeClosing = this.#focusBeforeClosing(this.#window.focusWatch);
			this.#closeWindow();
			if (this.#closingDroppedFocus(focusedBeforeClosing)) {
				ui_a11y.FocusMonitor.Instance.restoreFocus();
			}
		}
		#focusBeforeClosing(focusWatch) {
			const lastFocused = focusWatch.getLastFocused();
			if (main_core.Type.isElementNode(lastFocused) && !lastFocused.isConnected) {
				return lastFocused;
			}
			return document.activeElement;
		}
		#closingDroppedFocus(focusedBeforeClosing) {
			const wasHeld = main_core.Type.isElementNode(focusedBeforeClosing) && focusedBeforeClosing !== document.body;
			const focused = document.activeElement;
			const isHeldNow = main_core.Type.isElementNode(focused) && focused !== document.body;
			return wasHeld && !isHeldNow;
		}
		#closeWindow() {
			if (main_core.Type.isNull(this.#window)) {
				return;
			}
			const {
				app,
				container,
				bindElement,
				observer,
				focusWatch
			} = this.#window;
			this.#window = null;
			observer.disconnect();
			focusWatch.release();
			main_core.Dom.attr(bindElement, 'aria-expanded', 'false');
			app.unmount();
			main_core.Dom.remove(container);
		}
		#renderInsertButton(fieldName) {
			const testId = fieldName === '' ? INSERT_BUTTON_TESTID : `${INSERT_BUTTON_TESTID}-${fieldName}`;
			const button = main_core.Tag.render`
			<button
				type="button"
				class="${INSERT_BUTTON_CLASS}"
				aria-label="${main_core.Text.encode(main_core.Loc.getMessage('BIZPROCDESIGNER_FIELDS_SELECTION_BUILD_VALUE') ?? '')}"
				aria-haspopup="dialog"
				aria-expanded="false"
				data-testid="${main_core.Text.encode(testId)}"
			>
				<div class="ui-icon-set --o-sigma-summ" aria-hidden="true"></div>
			</button>
		`;
			return button;
		}
	}

	exports.DesignerSelectionProvider = DesignerSelectionProvider;

})(this.BX.Bizprocdesigner = this.BX.Bizprocdesigner || {}, window, BX, BX.UI.Accessibility, BX.Bizproc.Fields);
//# sourceMappingURL=fields-selection.bundle.js.map
