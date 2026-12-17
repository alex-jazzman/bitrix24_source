(function() {

	"use strict";

	/**
	 * @namespace BX.Disk.Document
	 */
	BX.namespace("BX.Disk.Document");

	var markup = function ()
	{
		if (!BX.Disk.DialogMarkup)
		{
			throw new Error('BX.Disk.Document.CreateProcess: extension "disk.dialog-markup" is not loaded.');
		}

		return BX.Disk.DialogMarkup;
	};

	/**
	 *
	 * @param {object} parameters
	 * @extends {BX.Disk.Document.EditProcess}
	 * @constructor
	 */
	BX.Disk.Document.CreateProcess = function(parameters)
	{
		BX.Disk.Document.EditProcess.apply(this, arguments);

		this.targetFolderId = parameters.targetFolderId;
		this.collabId = parameters.collabId ?? null;
		this.serviceCode = parameters.serviceCode;
		this.additionalQueryParameters = parameters.additionalQueryParameters || {};
		this.service = null;
		this.popupConfirm = null;
		this.isCreate = true;

		if (BX.type.isFunction(parameters.onAfterCreateFile))
		{
			this.onAfterCreateFile = parameters.onAfterCreateFile;
		}
	};

	BX.Disk.Document.CreateProcess.prototype =
	{
		__proto__: BX.Disk.Document.EditProcess.prototype,
		constructor: BX.Disk.Document.CreateProcess,

		getSliderQueryParameters: function()
		{
			return Object.assign({
				action: 'disk.api.documentService.goToCreate',
				serviceCode: this.serviceCode,
				typeFile: this.typeFile,
				targetFolderId: this.targetFolderId,
				...(this.collabId > 0 ? { collabId: this.collabId } : {}),
				...(this.analytics ? { analytics: this.analytics } : {}),
				_uls: this.uls ?? '',
			}, this.additionalQueryParameters, {
				sessid: BX.bitrix_sessid(),
			});
		},

		openInNewTab: function ()
		{
			const newTab = window.open('', '_blank');
			let hasNavigated = false;

			const data = {
				serviceCode: this.serviceCode,
				typeFile: this.typeFile,
				targetFolderId: this.targetFolderId,
				...(this.collabId > 0 ? { collabId: this.collabId } : {}),
				createByUnifiedLink: true,
				analytics: this.analytics,
			};

			BX.ajax.runAction('disk.api.documentService.goToCreate', {
				getParameters: {
					_uls: this.uls ?? '',
				},
				data,
			}).then((response) => {
				const openUrl = response?.data?.openUrl;
				if (!openUrl)
				{
					newTab?.close();

					return;
				}

				if (newTab && !newTab.closed)
				{
					newTab.location.href = new URL(openUrl, window.location.href).href;
					hasNavigated = true;
				}

				if (BX.type.isFunction(this.onAfterCreateFile))
				{
					this.onAfterCreateFile(response);
				}
			}).catch((error) => {
				if (!hasNavigated)
				{
					newTab?.close();
				}

				// A rejection carrying errors is the answer of the action and holds the reason of the
				// refusal; a thrown exception is not, and its raw text must not reach the user.
				if (BX.Type.isArrayFilled(error?.errors))
				{
					BX.Disk.showModalWithStatusAction(error);

					return;
				}

				console.error(error);
			});
		},

		getSliderData: function ()
		{
			return {
				process: 'create',
			}
		},

		buildModalWindow: function ()
		{
			return this.openModal(BX.util.add_url_param('/bitrix/services/main/ajax.php', this.getSliderQueryParameters()));
		},

		getConfirmMessages: function ()
		{
			return {
				title: BX.message('JS_DISK_DOC_PROCESS_NOW_CREATING_IN_SERVICE').replace('#SERVICE#', this.service.name),
				text: BX.message('JS_DISK_DOC_PROCESS_CREATE_DESCR_SAVE_DOC_F').replace('#SAVE_AS_DOC#', BX.message('JS_DISK_DOC_PROCESS_SAVE_AS')),
				saveButton: BX.message('JS_DISK_DOC_PROCESS_SAVE_AS')
			};
		},

		save: function ()
		{
			// The name is asked before the draft is saved: a document saved under the name of the editor
			// and renamed afterwards needs a right to change it, which a user who may only add lacks.
			var data = this.getDataForCommit() || {};
			var promise = new BX.Promise();

			this.showSaveFileDialog({
				nameWithoutExtension: data.nameWithoutExtension || '',
				extension: String(this.typeFile || '').replace(/^\./, '').toLowerCase()
			});
			promise.fulfill();

			return promise;
		},

		showSaveFileDialog: function (params)
		{
			var extension = params.extension;
			var nameWithoutExtension = params.nameWithoutExtension;
			var titleId = 'document-save-as-confirm-title';

			var saveDialog = BX.create('div', {
				props: {
					className: 'bx-disk-document-edit-confirm'
				},
				attrs: {
					'data-testid': 'disk-save-as-dialog'
				},
				children: [
					BX.create('h3', {
						props: {
							className: 'bx-disk-document-edit-confirm-title'
						},
						attrs: {id: titleId},
						// the class the title has always carried says nothing about margins: a heading
						// brings its own from the browser, and the box around it is laid out without one
						style: {margin: '0'},
						text: BX.message('JS_DISK_DOC_PROCESS_NOW_CREATING_IN_SERVICE').replace('#SERVICE#', this.service.name),
						children: []
					}),
					markup().renderSaveAsField({
						nameWithoutExtension: nameWithoutExtension,
						extension: extension
					})
				]
			});

			var self = this;
			var nameFieldId = markup().SAVE_AS_FIELD_ID;
			// The state belongs to one showing of the window: the document is saved once, either by the
			// button or, if the window is closed before that, under the name of the editor.
			var isSaved = false;
			var isSaving = false;
			var isClosed = false;
			var saveButton = null;

			var showRefusal = function (response) {
				BX.Disk.showModalWithStatusAction(response && response.status ? response : {status: 'error'});
			};

			var saveUnder = function (options) {
				isSaving = true;

				var onRefusal = function (response) {
					isSaving = false;
					if (isClosed)
					{
						showRefusal(response);
						self.closeModal();

						return;
					}

					saveButton.removeClassName('ui-btn-clock');
					showRefusal(response);
				};

				self.commit(options).then(
					function (response) {
						if (!response || response.status !== 'success')
						{
							onRefusal(response);

							return;
						}

						isSaving = false;
						isSaved = true;
						self.objectId = response.objectId;
						self.objectUls = response.uls || null;

						if (BX.type.isFunction(self.onAfterSave))
						{
							// Shaped as the answer of the rename the window made before, which is
							// what the callers have always read.
							self.onAfterSave.call(self, {
								status: 'success',
								objectId: response.objectId,
								newName: response.name,
								uls: self.objectUls,
								object: {
									id: response.objectId,
									name: response.name,
									size: response.sizeInt,
									uls: self.objectUls
								}
							}, {
								object: {
									id: response.objectId,
									name: response.name,
									size: response.size,
									sizeInt: response.sizeInt,
									extension: response.extension
								},
								folderName: response.folderName
							});
						}

						if (isClosed)
						{
							self.closeModal();
						}
						else
						{
							saveFileDialog.close();
						}
					},
					onRefusal
				);
			};

			// The buttons of the window are native ones so that the keyboard reaches them; the class
			// the popup puts on them carries a look of its own, so it is taken back off.
			saveButton = new BX.PopupWindowButton({
				text: BX.message('DISK_JS_BTN_SAVE'),
				className: 'ui-btn ui-btn-success',
				events: {
					click: function () {
						if (isSaving)
						{
							return;
						}

						var newName = BX(nameFieldId).value.trim();
						if (!newName) {
							BX.focus(BX(nameFieldId));
							return;
						}

						this.addClassName('ui-btn-clock');
						// The name goes with the saving only when the user changed it: otherwise the server
						// keeps the name the document got in the editor.
						saveUnder(newName !== nameWithoutExtension ? {newName: newName} : {});
					}
				}
			});
			saveButton.removeClassName('popup-window-button');
			saveButton.getContainer().setAttribute('data-testid', 'disk-save-as-save-btn');

			var closeButton = new BX.PopupWindowButton({
				text: BX.message('DISK_JS_BTN_CLOSE'),
				className: 'ui-btn ui-btn-link',
				events: {
					click: function () {
						saveFileDialog.close();
					}
				}
			});
			closeButton.removeClassName('popup-window-button');
			closeButton.getContainer().setAttribute('data-testid', 'disk-save-as-close-btn');

			var saveFileDialog = BX.PopupWindowManager.create('document-save-as-confirm', null, {
	 			content: saveDialog,
				ariaLabelledBy: titleId,
				overlay: true,
				buttons: [saveButton, closeButton],
	 			autoHide: false,
				closeByEsc: true,
				focusTrap: true,
				events: {
					// The field carries `data-autofocus` for the focus trap of the window to find, and
					// takes the focus here as well: what the trap does with it hangs on an option of
					// the window, and the field taking the focus is what the window is opened for.
					onPopupShow: function () {
						BX.focus(BX(nameFieldId));
					},
					onPopupClose: function () {
						this.destroy();
						isClosed = true;

						// The editor is closed by now, so closing the window keeps the document under the
						// name of the editor; a saving under way finishes as such a closing.
						if (isSaved || isSaving)
						{
							return;
						}

						saveUnder({});
					}
				}
			});

			saveFileDialog.show();
		},

		commit: function (options)
		{
			var fakePromise = new BX.Promise();
			var parameters = this.getDataForCommit() || {};
			var idDoc = parameters.idDoc || parameters.id;
			if (!idDoc)
			{
				fakePromise.fulfill({status: 'error'});

				return fakePromise;
			}

			var data = {
				commit: 1,
				editSessionId: parameters.editSessionId,
				id: idDoc,
				sessid: BX.bitrix_sessid()
			};

			var newName = options && options.newName;
			if (BX.type.isNotEmptyString(newName))
			{
				data.newName = newName;
			}

			return BX.ajax.promise({
				method: 'POST',
				dataType: 'json',
				url: this.buildLinkToCommit(),
				data: data
			});
		},

		buildLinkToCommit: function ()
		{
			const commitData = this.getDataForCommit() || {};
			const targetFolderId = commitData.targetFolderId ?? this.targetFolderId;

			const url = this.urlHelper().getUrlCommitBlank(
				BX.Disk.Document.EditProcess.prototype.buildLinkToCommit.apply(this),
				this.typeFile,
				targetFolderId
			);

			return BX.Uri.addParam(url, {
				_uls: this.uls ?? '',
			});
		},

		buildLinkToDiscard: function ()
		{
			return this.urlHelper().getUrlDiscardBlankFile(
				this.buildLinkToCommit()
			);
		}
	};
})();
