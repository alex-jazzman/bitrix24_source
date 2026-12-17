/* eslint-disable */
this.BX = this.BX || {};
this.BX.Crm = this.BX.Crm || {};
this.BX.Crm.ItemDetailsComponent = this.BX.Crm.ItemDetailsComponent || {};
(function (exports, crm_categoryModel, crm_common, main_core, main_core_events, main_popup, ui_notification, ui_dialogs_messagebox) {
	'use strict';

	class Logger {
		#prefix;
		constructor(prefix) {
			this.#prefix = prefix;
		}
		warn(message, ...params) {
			// eslint-disable-next-line no-console
			console.warn(this.#format(message), ...params);
		}
		error(message, ...params) {
			// eslint-disable-next-line no-console
			console.error(this.#format(message), ...params);
		}
		#format(message) {
			return `${this.#prefix}: ${message}`;
		}
	}
	const logger = new Logger('crm.item-details-component.pagetitle');

	const pageReloader = {
		reload: () => window.location.reload()
	};
	/**
	 * Renders category change control, typically in the details card header near title.
	 * WARNING! On successful change, the page is reloaded with window.location.reload or window.location.href.
	 * It's a feature :)
	 *
	 * @memberOf BX.Crm.ItemDetailsComponent.PageTitle
	 *
	 * @mixes EventEmitter
	 *
	 * @emits BX.Crm.ItemDetailsComponent.CategoryChanger:onProgressStart
	 * @emits BX.Crm.ItemDetailsComponent.CategoryChanger:onProgressStop
	 */
	class CategoryChanger {
		#entityTypeId;
		#id;
		#categoryId;
		#categories;
		#editorGuid = null;
		#labelTemplate;
		#menuId;
		#logger;
		#isProgress = false;
		constructor({
			entityTypeId,
			entityId,
			categoryId,
			categories,
			editorGuid,
			labelTemplate
		}) {
			this.#entityTypeId = entityTypeId;
			this.#id = entityId;
			this.#categoryId = categoryId;
			this.#categories = categories;
			this.#editorGuid = editorGuid;
			this.#labelTemplate = main_core.Type.isStringFilled(labelTemplate) ? labelTemplate : '#CATEGORY#';
			this.#menuId = `item-category-changer-${this.#entityTypeId}-${this.#id}`;
			this.#logger = logger;
			main_core_events.EventEmitter.makeObservable(this, 'BX.Crm.ItemDetailsComponent.CategoryChanger');
		}
		static renderToTarget(target, params) {
			const changer = new CategoryChanger({
				...params,
				categories: params.categories.map(category => new crm_categoryModel.CategoryModel(category))
			});
			const realTarget = main_core.Type.isDomNode(target) ? target : document.querySelector(target);
			if (!realTarget) {
				logger.warn('target not found, skip rendering');
				return null;
			}
			main_core.Dom.append(changer.render(), realTarget);
			return changer;
		}
		static rerenderToTarget(target, params) {
			const realTarget = main_core.Type.isDomNode(target) ? target : document.querySelector(target);
			if (!realTarget) {
				logger.warn('target not found, skip rerendering');
				return null;
			}
			main_core.Dom.clean(realTarget);
			const changer = CategoryChanger.renderToTarget(realTarget, params);
			// the menu of the previous control is cached by its id and holds the previous categories
			main_popup.MenuManager.destroy(changer.#menuId);
			return changer;
		}
		render() {
			const current = this.#getCurrentCategory();
			if (!current) {
				this.#logger.warn('current category not found, skip rendering');
				return null;
			}
			this.#showDeletedCategoryMoveError();
			const label = this.#labelTemplate.replace('#CATEGORY#', current.getName());
			const element = main_core.Tag.render`
			<div class="crm-details-pagetitle-legend-container">
				<a href="#" onclick="${this.#onCategorySelectorClick.bind(this)}">
					${main_core.Text.encode(label)}
				</a>
			</div>
		`;
			if (this.#isNew()) {
				main_core.Dom.addClass(element, '--new');
			}
			return element;
		}
		#onCategorySelectorClick(event) {
			const items = [];
			for (const category of this.#categories) {
				items.push({
					text: category.getName(),
					onclick: this.#onCategorySelect.bind(this, category.getId())
				});
			}
			main_popup.MenuManager.show({
				id: this.#menuId,
				bindElement: event.target,
				items
			});
		}
		#onCategorySelect(wantCategoryId) {
			if (wantCategoryId === this.#categoryId) {
				main_popup.MenuManager.destroy(this.#menuId);
				return;
			}
			if (this.#isProgress) {
				return;
			}
			if (this.#isEditorChanged()) {
				this.#showUnsavedChangesDialog(this.#changeCategory.bind(this, wantCategoryId));
			} else {
				this.#changeCategory(wantCategoryId);
			}
		}
		#changeCategory(wantCategoryId) {
			this.#startProgress();
			if (this.#isNew()) {
				this.#reloadPageWhenCategoryChanged(wantCategoryId);
			} else {
				this.#changeCategoryViaAjax(wantCategoryId);
			}
		}
		#reloadPageWhenCategoryChanged(wantCategoryId) {
			const url = new main_core.Uri(window.location.href);
			// for factory-based details
			url.setQueryParam('categoryId', wantCategoryId);
			// for crm.deal.details
			url.setQueryParam('category_id', wantCategoryId);
			setTimeout(() => {
				window.location.href = url.toString();
				this.#stopProgress();
			});
		}
		#changeCategoryViaAjax(wantCategoryId) {
			main_core.ajax.runAction('crm.controller.item.update', {
				analyticsLabel: 'crmItemDetailsChangeCategory',
				data: {
					entityTypeId: this.#entityTypeId,
					id: this.#id,
					fields: {
						categoryId: wantCategoryId
					}
				}
			}).then(() => {
				if (main_core.Type.isInteger(this.#entityTypeId) && this.#entityTypeId > 0 && main_core.Type.isInteger(this.#id) && this.#id > 0) {
					BX.Crm.EntityEvent.fireUpdate(this.#entityTypeId, this.#id, '');
				}
				setTimeout(() => {
					pageReloader.reload();
					this.#stopProgress();
				});
			}).catch(response => {
				this.#logger.warn('error changing category via ajax', response);
				if (response?.errors?.some(error => error.code === 'CRM_FIELD_ERROR_VALUE_NOT_VALID' && error.customData?.fieldName === 'CATEGORY_ID')) {
					this.#rememberDeletedCategory(wantCategoryId);
					pageReloader.reload();
					return;
				}
				const message = response?.errors?.[0]?.message || 'Something went wrong';
				BX.UI.Notification.Center.notify({
					content: message,
					position: 'top-right',
					autoHideDelay: 3000
				});
				this.#stopProgress();
			});
		}
		#getDeletedCategoryStorageKey() {
			return `crm-category-changer-deleted-${this.#entityTypeId}-${this.#id}`;
		}
		#rememberDeletedCategory(categoryId) {
			try {
				const category = this.#categories.find(item => item.getId() === categoryId);
				window.sessionStorage.setItem(this.#getDeletedCategoryStorageKey(), JSON.stringify({
					id: categoryId,
					name: category.getName()
				}));
			} catch (error) {
				this.#logger.warn('could not store deleted category', error);
			}
		}
		#showDeletedCategoryMoveError() {
			let category = null;
			try {
				const key = this.#getDeletedCategoryStorageKey();
				const record = window.sessionStorage.getItem(key);
				window.sessionStorage.removeItem(key);
				category = JSON.parse(record);
			} catch (error) {
				this.#logger.warn('could not read deleted category', error);
				return;
			}
			if (!main_core.Type.isPlainObject(category) || !main_core.Type.isNumber(category.id) || !main_core.Type.isString(category.name) || this.#categories.some(item => item.getId() === category.id)) {
				return;
			}
			const entityTypeName = BX.CrmEntityType?.resolveName(this.#entityTypeId);
			const key = 'CRM_ITEM_PAGETITLE_CATEGORY_CHANGER_DELETED_CATEGORY_MOVE_ERROR';
			const dynamicKey = `${key}_${entityTypeName}`;
			const message = main_core.Loc.getMessage(main_core.Loc.hasMessage(dynamicKey) ? dynamicKey : key, {
				'#CATEGORY_NAME#': main_core.Text.encode(category.name)
			});
			BX.UI.Notification.Center.notify({
				content: message,
				position: 'top-right',
				autoHideDelay: 6000
			});
		}
		#showUnsavedChangesDialog(onOk) {
			const entityTypeName = BX.CrmEntityType?.resolveName(this.#entityTypeId);
			const dynamicKey = `CRM_ITEM_PAGETITLE_CATEGORY_CHANGER_CONFIRM_DIALOG_MESSAGE_${entityTypeName}`;
			const message = main_core.Loc.hasMessage(dynamicKey) ? main_core.Loc.getMessage(dynamicKey) : main_core.Loc.getMessage('CRM_ITEM_PAGETITLE_CATEGORY_CHANGER_CONFIRM_DIALOG_MESSAGE');
			ui_dialogs_messagebox.MessageBox.show({
				modal: true,
				title: main_core.Loc.getMessage('CRM_ITEM_PAGETITLE_CATEGORY_CHANGER_CONFIRM_DIALOG_TITLE'),
				message,
				minHeight: 100,
				buttons: ui_dialogs_messagebox.MessageBoxButtons.OK_CANCEL,
				okCaption: main_core.Loc.getMessage('CRM_ITEM_PAGETITLE_CATEGORY_CHANGER_CONFIRM_DIALOG_OK_BTN'),
				onOk: messageBox => {
					messageBox.close();
					onOk();
				},
				onCancel: messageBox => messageBox.close()
			});
		}
		#startProgress() {
			if (this.#isProgress) {
				return;
			}
			this.#isProgress = true;
			this.emit('onProgressStart');
		}
		#stopProgress() {
			if (!this.#isProgress) {
				return;
			}
			this.#isProgress = false;
			this.emit('onProgressStop');
		}
		#isEditorChanged() {
			const editor = this.#getEditor();
			return Boolean(editor?.hasChangedControls() || editor?.hasChangedControllers());
		}
		#getEditor() {
			if (this.#editorGuid) {
				return BX.Crm?.EntityEditor?.get(this.#editorGuid);
			}
			return BX.Crm?.EntityEditor?.getDefault();
		}
		#isNew() {
			return this.#id <= 0;
		}
		#getCurrentCategory() {
			return this.#categories.find(category => category.getId() === this.#categoryId);
		}
	}

	exports.CategoryChanger = CategoryChanger;

})(this.BX.Crm.ItemDetailsComponent.PageTitle = this.BX.Crm.ItemDetailsComponent.PageTitle || {}, BX.Crm.Models, BX, BX, BX.Event, BX.Main, BX.UI.Notification, BX.UI.Dialogs);
//# sourceMappingURL=pagetitle.bundle.js.map
