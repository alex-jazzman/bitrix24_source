/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, main_core, ui_buttons, ui_system_typography, disk_dockedUploader_internal_lib_loadTimeout, disk_dockedUploader_internal_lib_zIndex) {
	'use strict';

	const SLIDER_ID = 'disk-docked-uploader-bizproc-drawer';
	const DRAWER_WIDTH = 820;
	const DRAWER_TITLE_SIZE = 'lg';
	const TEMPLATE_TITLE_SIZE = 'xs';
	const FIELD_TYPE_EXTENSION = 'bp_field_type';
	const SIDEPANEL_EXTENSION = 'ui.sidepanel';
	const FIELD_CONTROL_SELECTOR = 'input:not([type="hidden"]), select, textarea';
	let drawerSequence = 0;
	function makeButton(options) {
		return new ui_buttons.Button({
			text: options.text,
			color: options.color,
			onclick: options.onclick,
			dataset: {
				testid: options.testid
			}
		});
	}
	function getFieldTypeApi() {
		const topScope = window.top ?? window;
		return topScope.BX?.Bizproc?.FieldType ?? window.BX?.Bizproc?.FieldType ?? null;
	}
	function getSidePanel() {
		const topScope = window.top ?? window;
		return topScope.BX?.SidePanel?.Instance ?? window.BX?.SidePanel?.Instance ?? null;
	}
	function toProperty(descriptor) {
		return {
			Name: descriptor.name,
			Description: descriptor.description,
			Type: descriptor.type,
			Required: descriptor.required,
			Multiple: descriptor.multiple,
			Default: descriptor.default,
			Options: descriptor.options
		};
	}
	class BizProcDrawer {
		#descriptors;
		#values;
		#content;
		#form;
		#generalError = main_core.Tag.render`
		<div
			class="disk-docked-uploader-bizproc-drawer__general-error"
			data-testid="disk-docked-uploader-drawer-general-error"
			role="alert"
		></div>
	`;
		#fields = [];
		#waiter = null;
		#declined = false;
		#fieldTypePromise = null;
		#slider = null;
		#instanceId = ++drawerSequence;
		constructor(descriptors, values = {}) {
			this.#descriptors = descriptors;
			this.#values = values;
			this.#form = main_core.Tag.render`<form class="disk-docked-uploader-bizproc-drawer__form"></form>`;
			this.#content = this.#render();
		}
		getContentNode() {
			return this.#content;
		}
		open() {
			void this.renderFields();
			void this.#openSlider();
		}
		async #openSlider() {
			const sidePanel = await this.#loadSidePanel();
			const opened = sidePanel?.open(SLIDER_ID, {
				width: DRAWER_WIDTH,
				cacheable: false,
				contentCallback: () => this.#content,
				events: {
					onOpenStart: event => {
						this.#slider = event.getSlider();
						disk_dockedUploader_internal_lib_zIndex.raiseAboveWidget(this.#slider?.getOverlay());
					},
					onClose: () => this.#onSliderClose(),
					onCloseComplete: event => disk_dockedUploader_internal_lib_zIndex.lowerBelowWidget(event.getSlider()?.getOverlay())
				}
			});
			if (opened !== true || this.#slider === null) {
				this.#onSliderClose();
			}
		}
		close() {
			const slider = this.#slider;
			if (slider !== null) {
				slider.close();
				return;
			}
			this.#onSliderClose();
		}
		waitForContinue() {
			if (this.#declined) {
				return Promise.resolve(null);
			}
			return new Promise(resolve => {
				this.#waiter = resolve;
			});
		}
		async renderFields() {
			const fieldType = await this.#loadFieldType();
			this.#fields.forEach(field => {
				main_core.Dom.clean(field.control);
				main_core.Dom.append(this.#renderControl(fieldType, field), field.control);
				this.#nameControls(field);
			});
		}
		#nameControls(field) {
			const {
				name,
				required
			} = field.descriptor;
			if (name === '') {
				return;
			}
			field.control.querySelectorAll(FIELD_CONTROL_SELECTOR).forEach(control => {
				main_core.Dom.attr(control, 'aria-label', name);
				main_core.Dom.attr(control, 'aria-required', required ? 'true' : null);
			});
		}
		#markFieldError(field, invalid) {
			field.control.querySelectorAll(FIELD_CONTROL_SELECTOR).forEach(control => {
				main_core.Dom.attr(control, 'aria-invalid', invalid ? 'true' : null);
				main_core.Dom.attr(control, 'aria-describedby', invalid ? field.errorId : null);
			});
		}
		collectValues() {
			const formData = new FormData(this.#form);
			const values = {};
			this.#fields.forEach(({
				descriptor
			}) => {
				const collected = [...formData.getAll(descriptor.id), ...formData.getAll(`${descriptor.id}[]`)].filter(value => typeof value === 'string');
				values[descriptor.id] = descriptor.multiple ? collected.filter(value => value !== '') : collected[0] ?? '';
			});
			return values;
		}
		showErrors(errors) {
			this.#fields.forEach(field => {
				main_core.Dom.removeClass(field.wrapper, '--error');
				field.error.textContent = '';
				main_core.Dom.style(field.error, 'display', 'none');
				this.#markFieldError(field, false);
			});
			const unmatched = [];
			const refused = new Set();
			errors.forEach(error => {
				const field = this.#fields.find(({
					descriptor
				}) => descriptor.id === error.paramId || descriptor.paramId === error.paramId);
				if (field) {
					main_core.Dom.addClass(field.wrapper, '--error');
					field.error.textContent = error.message;
					main_core.Dom.style(field.error, 'display', 'block');
					this.#markFieldError(field, true);
					refused.add(field);
				} else {
					unmatched.push(error);
				}
			});
			this.#showGeneralError(unmatched);
			const first = this.#fields.find(field => refused.has(field));
			first?.control.querySelector(FIELD_CONTROL_SELECTOR)?.focus();
		}
		#showGeneralError(errors) {
			const fallback = main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_BIZPROC_DRAWER_GENERAL_ERROR') ?? '';
			const messages = errors.map(error => error.message === '' ? fallback : error.message).filter(message => message !== '');
			if (messages.length === 0) {
				this.#generalError.textContent = '';
				main_core.Dom.style(this.#generalError, 'display', 'none');
				return;
			}
			main_core.Dom.style(this.#generalError, 'display', 'block');
			this.#generalError.textContent = messages.join('\n');
		}
		submit() {
			this.#settle(this.collectValues());
		}
		#onSliderClose() {
			this.#slider = null;
			this.#declined = true;
			this.#settle(null);
		}
		#settle(value) {
			const waiter = this.#waiter;
			this.#waiter = null;
			waiter?.(value);
		}
		#loadFieldType() {
			if (this.#fieldTypePromise === null) {
				this.#fieldTypePromise = disk_dockedUploader_internal_lib_loadTimeout.withLoadTimeout(main_core.Runtime.loadExtension(FIELD_TYPE_EXTENSION)).then(() => getFieldTypeApi()).catch(() => null);
			}
			return this.#fieldTypePromise;
		}
		#loadSidePanel() {
			return disk_dockedUploader_internal_lib_loadTimeout.withLoadTimeout(main_core.Runtime.loadExtension(SIDEPANEL_EXTENSION)).then(() => getSidePanel()).catch(() => null);
		}
		#renderControl(fieldType, field) {
			const value = this.#valueOf(field.descriptor);
			if (fieldType === null) {
				return main_core.Tag.render`
				<input
					class="disk-docked-uploader-bizproc-drawer__fallback-input"
					type="text"
					name="${main_core.Text.encode(field.descriptor.id)}"
					value="${main_core.Text.encode(String(value ?? ''))}"
				/>
			`;
			}
			return fieldType.renderControl(field.documentType, toProperty(field.descriptor), field.descriptor.id, value, 'public');
		}
		#valueOf(descriptor) {
			return Object.hasOwn(this.#values, descriptor.id) ? this.#values[descriptor.id] : descriptor.default;
		}
		#render() {
			this.#fields = [];
			this.#descriptors.templates.forEach(template => {
				main_core.Dom.append(this.#renderTemplate(template), this.#form);
			});
			main_core.Dom.style(this.#generalError, 'display', 'none');
			return main_core.Tag.render`
			<div class="disk-docked-uploader-bizproc-drawer" data-testid="disk-docked-uploader-bizproc-drawer">
				<div class="disk-docked-uploader-bizproc-drawer__scroll" data-testid="disk-docked-uploader-drawer-scroll">
					${this.#renderHeader()}
					${this.#renderBreadcrumbs()}
					${this.#generalError}
					<div class="disk-docked-uploader-bizproc-drawer__block-wrap">
						${this.#form}
					</div>
				</div>
				${this.#renderFooter()}
			</div>
		`;
		}
		#renderHeader() {
			const title = ui_system_typography.Headline.render(main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_BIZPROC_DRAWER_TITLE') ?? '', {
				tag: 'div',
				size: DRAWER_TITLE_SIZE,
				className: 'disk-docked-uploader-bizproc-drawer__header-title'
			});
			main_core.Dom.attr(title, 'data-testid', 'disk-docked-uploader-drawer-header-title');
			return main_core.Tag.render`
			<div class="disk-docked-uploader-bizproc-drawer__header">
				<div class="disk-docked-uploader-bizproc-drawer__header-avatar"></div>
				<div class="disk-docked-uploader-bizproc-drawer__header-text">
					${title}
					<div class="disk-docked-uploader-bizproc-drawer__header-desc">
						${main_core.Text.encode(main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_BIZPROC_DRAWER_DESC') ?? '')}
					</div>
				</div>
			</div>
		`;
		}
		#renderBreadcrumbs() {
			return main_core.Tag.render`
			<div
				class="disk-docked-uploader-bizproc-drawer__breadcrumbs"
				data-testid="disk-docked-uploader-drawer-breadcrumbs"
			>
				${main_core.Text.encode(main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_BIZPROC_DRAWER_STEP') ?? '')}
			</div>
		`;
		}
		#renderTemplate(template) {
			const index = this.#descriptors.templates.indexOf(template);
			const title = ui_system_typography.Headline.render(template.name, {
				tag: 'div',
				size: TEMPLATE_TITLE_SIZE,
				className: 'disk-docked-uploader-bizproc-drawer__template-title'
			});
			const section = main_core.Tag.render`
			<div
				class="disk-docked-uploader-bizproc-drawer__template"
				data-testid="disk-docked-uploader-drawer-template-${index}"
			>
				${title}
			</div>
		`;
			template.parameters.forEach(descriptor => {
				main_core.Dom.append(this.#renderField(descriptor, template.documentType), section);
			});
			return section;
		}
		#renderField(descriptor, documentType) {
			const fieldIndex = this.#fields.length;
			const errorId = `disk-docked-uploader-drawer-${this.#instanceId}-field-${fieldIndex}-error`;
			const control = main_core.Tag.render`<div class="disk-docked-uploader-bizproc-drawer__control"></div>`;
			const error = main_core.Tag.render`<div class="disk-docked-uploader-bizproc-drawer__field-error"></div>`;
			const requiredMark = descriptor.required ? main_core.Tag.render`<span class="disk-docked-uploader-bizproc-drawer__field-required"> *</span>` : '';
			const wrapper = main_core.Tag.render`
			<div
				class="disk-docked-uploader-bizproc-drawer__field"
				data-testid="disk-docked-uploader-drawer-const-input-${fieldIndex}"
			>
				<div class="disk-docked-uploader-bizproc-drawer__field-label">
					${main_core.Text.encode(descriptor.name)}${requiredMark}
				</div>
				${control}
				${error}
			</div>
		`;
			main_core.Dom.attr(error, 'id', errorId);
			main_core.Dom.style(error, 'display', 'none');
			this.#fields.push({
				descriptor,
				documentType,
				control,
				wrapper,
				error,
				errorId
			});
			return wrapper;
		}
		#renderFooter() {
			const backButton = makeButton({
				text: main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_BIZPROC_DRAWER_BACK') ?? '',
				color: ui_buttons.Button.Color.LIGHT_BORDER,
				testid: 'disk-docked-uploader-drawer-back-btn',
				onclick: () => this.close()
			});
			const continueButton = makeButton({
				text: main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_BIZPROC_DRAWER_CONTINUE') ?? '',
				color: ui_buttons.Button.Color.PRIMARY,
				testid: 'disk-docked-uploader-drawer-continue-btn',
				onclick: () => this.submit()
			});
			const footer = main_core.Tag.render`
			<div
				class="disk-docked-uploader-bizproc-drawer__footer"
				data-testid="disk-docked-uploader-drawer-footer"
			></div>
		`;
			main_core.Dom.append(backButton.render(), footer);
			main_core.Dom.append(continueButton.render(), footer);
			return footer;
		}
	}
	function openBizProcDrawer(descriptors, values) {
		const drawer = new BizProcDrawer(descriptors, values ?? {});
		drawer.open();
		return {
			waitForContinue: () => drawer.waitForContinue(),
			showErrors: errors => drawer.showErrors(errors),
			close: () => drawer.close()
		};
	}

	exports.BizProcDrawer = BizProcDrawer;
	exports.openBizProcDrawer = openBizProcDrawer;

})(this.BX.Disk.DockedUploaderInternal.Component = this.BX.Disk.DockedUploaderInternal.Component || {}, BX, BX.UI, BX.UI.System.Typography, BX.Disk.DockedUploaderInternal.Lib, BX.Disk.DockedUploaderInternal.Lib);
//# sourceMappingURL=bizproc-drawer.bundle.js.map
