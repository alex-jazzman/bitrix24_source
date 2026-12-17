;(function() {
	if (BX.DiskUpload)
		return;

	var repo = [];
	BX.DiskUpload = function(params)
	{
		this.bp = params.bp;
		this.bpParameters = params.bpParameters;
		this.bpParametersRequired = params.bpParametersRequired;
		this.signedDocumentType = params.signedDocumentType;
		this.signedDocumentId = params.signedDocumentId;

		this.storageId = params["storageId"];
		this.ajaxUrl = '/bitrix/components/bitrix/disk.folder.list/ajax.php';
		this.CID = params["CID"];
		this.nodeContent = BX.create('DIV', {
			style : { display : "none"},
			attrs : { id : params["CID"] + 'ContentNode'},
			html : BX.message('DFU_TEMPLATE').replace(/#id#/gi, this.CID)
				+ '<div class="wduf-uploader area" aria-hidden="true">' + BX.message('DFU_DND_TEMPLATE') + '</div>'});
		document.body.appendChild(this.nodeContent);
		this.counter = {
			all : [],
			uploaded : [],
			uploading : []
		};
		this.errorTexts = {};
		this.init(params);
		return this;
	};
	BX.DiskUpload.prototype = {
		_isReadableErrorText : function(text)
		{
			return typeof text == "string" && text.length > 0 && text !== "#error#";
		},
		_getErrorText : function(result)
		{
			if (!result || typeof result != "object")
			{
				return null;
			}

			if (this._isReadableErrorText(result["error"]))
			{
				return result["error"];
			}

			if (this._isReadableErrorText(result["message"]))
			{
				return result["message"];
			}

			if (BX.type.isArray(result["errors"]) && result["errors"].length > 0)
			{
				var errors = [];
				for (var ii = 0; ii < result["errors"].length; ii++)
				{
					if (result["errors"][ii] && this._isReadableErrorText(result["errors"][ii]["message"]))
					{
						errors.push(result["errors"][ii]["message"]);
					}
				}

				if (errors.length > 0)
				{
					return errors.join(' ');
				}
			}

			return null;
		},
		_rememberErrorText : function(item, text)
		{
			if (!item || !this._isReadableErrorText(text))
			{
				return;
			}

			item.__diskUploadErrorText = text;
			this.errorTexts[item.id] = text;
		},
		_getRememberedErrorText : function(item)
		{
			if (!item)
			{
				return null;
			}

			if (this._isReadableErrorText(item.__diskUploadErrorText))
			{
				return item.__diskUploadErrorText;
			}

			if (this._isReadableErrorText(this.errorTexts[item.id]))
			{
				return this.errorTexts[item.id];
			}

			return null;
		},
		_rememberErrorTextFromRow : function(row, item)
		{
			var errorNode = BX.findChild(row, { className : 'bx-disk-popup-upload-file-progress-line-error' }, true);

			if (errorNode)
			{
				this._rememberErrorText(item, errorNode.textContent || errorNode.innerText || errorNode.innerHTML);
			}
		},
		_camelToSNAKE : function(obj)
		{
			var o = {}, i, k;
			for (i in obj)
			{
				if (obj.hasOwnProperty(i))
				{
					k = i.replace(/(.)([A-Z])/g, "$1_$2").toUpperCase();
					o[k] = obj[i];
					o[i] = obj[i];
				}
			}

			return o;
		},
		initAttempt : 0,
		init : function(params)
		{
			this.initAttempt++;
			if (this.initAttempt > 10 || this.agent)
				return;
			this.placeHolder = BX(this.CID + 'PlaceHolder');
			if (this.placeHolder)
			{
				this.templates = {
					'new' : BX.message('DFU_NODE_TEMPLATE'),
					done : BX.message('DFU_NODE_TEMPLATE_DONE'),
					canceled : BX.message('DFU_NODE_TEMPLATE_CANCELED'),
					error : BX.message('DFU_NODE_TEMPLATE_ERROR'),
					error_double : BX.message('DFU_NODE_TEMPLATE_ERROR_DOUBLE')
				};
				var i, j, match, attrs, ii, match1;
				for (i in this.templates)
				{
					attrs = {};
					if (this.templates.hasOwnProperty(i))
					{
						j = this.templates[i];
						if (/^<tr(.*?)>/ig.test(j))
						{
							match = /^<tr(.*?)>/ig.exec(j);
							match = match[1].split(" ");
							if (match && match.length > 0)
							{
								for (ii = 0; ii < match.length; ii++)
								{
									match1 = match[ii].split("=");
									if (match1 && match1.length == 2)
									{
										match1[0] = match1[0].replace(/['"]/gi, "");
										match1[1] = match1[1].replace(/['"]/gi, "");
										attrs[match1[0]] = match1[1];
									}
								}
							}
						}
						this.templates[i] = {
							node : "TR",
							attrs : attrs,
							text : j.replace(/^<tr(.*?)>/i, "").replace(/<\/tr>$/i, "")
						}
					}
				}

				this.agent = BX.Uploader.getInstance({
					id : this.CID,
					streams : 1,
					allowUpload : "A",
					uploadFormData : "Y",
					uploadMethod : (this.bp ? ((this.bpParameters) ? "deferred" : "immediate") : "immediate"),
					uploadFileUrl : params["urlUpload"],
					showImage : false,
					sortItems : false,
					input : params["input"],
					dropZone : params["dropZone"],
					placeHolder : this.placeHolder,
					phpMaxFileUploads : 1,
					queueFields : {
						thumb : {
							tagName : "TR",
							className : "bxu-item"
						}
					},
					fields : {
						thumb : {
							tagName : "",
							template : this.templates["new"].text
						}
					}
				});

				BX.onCustomEvent(window, 'onDiskUploadAgentInitialized', [this]);

				this._onItemIsAdded = BX.delegate(this.onItemIsAdded, this);
				this._onFileIsInited = BX.delegate(this.onFileIsInited, this);
				this._onStart = BX.delegate(this.onStart, this);
				this._onError = BX.delegate(this.onError, this);

				if (BX(this.agent.fileInput) && !this.agent.fileInput.hasAttribute("id"))
					this.agent.fileInput.setAttribute("id", "diskUbloadFileInput" + this.CID);
				BX.addCustomEvent(this.agent, "onItemIsAdded", this._onItemIsAdded);
				BX.addCustomEvent(this.agent, "onFileIsInited", this._onFileIsInited);
				BX.addCustomEvent(this.agent, "onStart", this._onStart);
				BX.addCustomEvent(this.agent, "onError", this._onError);

				BX.addCustomEvent("Disk.Page:onChangeFolder", function(folder, newFolder){
					this.changeTargetFolderId(newFolder.id);
					this.updateUls(newFolder.uls);
				}.bind(this));

				this._onFileIsAppended = BX.delegate(this.onFileIsAppended, this);
				this._onUploadStart = BX.delegate(this.onUploadStart, this);
				this._onUploadProgress = BX.delegate(this.onUploadProgress, this);
				this._onUploadDone = BX.delegate(this.onUploadDone, this);
				this._onUploadError = BX.delegate(this.onUploadError, this);

				this._onUploadWindowClose = BX.delegate(this.onUploadWindowClose, this);
				this._onUploadWindowFirstShow = BX.delegate(this.onUploadWindowFirstShow, this);
				this._onStartBizproc = BX.delegate(this.onStartBizproc, this);

				if (BX(params["dropZone"]))
				{
					var
						divDrop = BX.create('DIV', {
							attrs : {className : "wduf-uploader area", "aria-hidden" : "true"},
							html : BX.message('DFU_DND_TEMPLATE')
						}),
						pos = BX.pos(params["dropZone"]);
					BX.adjust(params["dropZone"], {style : {position : "relative"}, children: [divDrop]});
					BX.addCustomEvent(this.agent.dropZone, 'dragEnter', function() {
						var windowSize =  BX.GetWindowInnerSize(),
							windowScroll = BX.GetWindowScrollPos();
						pos["height"] = windowSize["innerHeight"] - (pos["top"] - windowScroll["scrollTop"]);
						divDrop.style.height = pos["height"] + 'px';
					});
				}
			}
			else
			{
				setTimeout(BX.delegate(function(){this.init(params);}, this), 500);
			}
		},
		changeTargetFolderId: function(folderId)
		{
			if(this.agent.form && this.agent.form.targetFolderId)
			{
				this.agent.form.targetFolderId.value = folderId;

				var items = this.agent.getItems().items;
				for(var i in items)
				{
					if(!items.hasOwnProperty(i))
					{
						continue;
					}

					var item = items[i];
					var nodeAndItem = this.agent.getItem(item.id);
					if (nodeAndItem.node)
					{
						BX.remove(nodeAndItem.node);
					}
				}
			}
		},
		onItemIsAdded : async function()
		{
			// Every file of one choice comes here in a row while the starter below is still loading:
			// the window is made for the first file only, and the next ones get into it as rows.
			BX.removeCustomEvent(this.agent, "onItemIsAdded", this._onItemIsAdded);

			if (this.popup)
			{
				this.popup.show();
			}
			else if (this.bp && this.bpParameters)
			{
				const content = BX.findChildren(this.nodeContent);

				let showAutoStartParametersSlider = null;
				await this.loadBPStarter()
					.then(({ callback }) => {
						showAutoStartParametersSlider = callback;
					})
					.catch(() => {})
				;

				content.unshift(BX('parametersFormBp'));

				this.popup = BX.Disk.modalWindow({
					modalId: 'bx-dfu-upload-' + this.CID,
					closeIcon: false,
					title: BX.message('DFU_UPLOAD_TITLE1'),
					contentClassName: ' tac bx-disk-upload-file',
					withoutWindowManager: true,
					content,
					events: {
						onPopupFirstShow: this._onUploadWindowFirstShow,
						onPopupShow: () => {
							if (showAutoStartParametersSlider)
							{
								showAutoStartParametersSlider();
							}
						},
						onPopupClose: function () {
							BX.reload();
						},
					},
					zIndex: -200,
					htmlButtons: [
						BX.create('A', {
							text: BX.message("DFU_SAVE_BP"),
							props: {
								className: 'bx-disk-btn bx-disk-btn-big bx-disk-btn-green mb0'
							},
							events : {
								click : this._onStartBizproc
							},
							attrs: {
								id: 'bx-disk-savebp-button'
							}
						}),
						BX.create('LABEL', {
							text: BX.message("DFU_UPLOAD"),
							props: {
								className: 'bx-disk-btn bx-disk-btn-big bx-disk-btn-green mb0 bx-hide-button'
							},
							attrs : {
								id: 'bx-disk-upload-button',
								"for" : this.agent.fileInput.getAttribute("id")
							}
						}),
						BX.create('A', {
							text: BX.message("DFU_CLOSE"),
							props: {
								className: 'bx-disk-btn bx-disk-btn-big bx-disk-btn-gray mb0'
							},
							attrs : {
								id : this.CID + 'ButtonClose',
								'aria-disabled' : String(this.counter.uploading.length > 0)
							},
							events : {
								click : this._onUploadWindowClose
							}
						})
					]
				});
			}
			else
			{
				this.popup = BX.Disk.modalWindow({
					modalId: 'bx-dfu-upload-' + this.CID,
					closeIcon: false,
					title: BX.message('DFU_UPLOAD_TITLE1'),
					contentClassName: ' tac bx-disk-upload-file',
					content: BX.findChildren(this.nodeContent),
					events : {
						onPopupFirstShow : this._onUploadWindowFirstShow,
						onPopupClose : BX.delegate(function(){
							BX.addCustomEvent(this.agent, "onItemIsAdded", this._onItemIsAdded);
						}, this)
					},
					htmlButtons: [
						BX.create('LABEL', {
							text: BX.message("DFU_UPLOAD"),
							props: {
								className: 'bx-disk-btn bx-disk-btn-big bx-disk-btn-green mb0'
							},
							attrs : {
								"for" : this.agent.fileInput.getAttribute("id")
							}
						}),
						BX.create('A', {
							text: BX.message("DFU_CLOSE"),
							props: {
								className: 'bx-disk-btn bx-disk-btn-big bx-disk-btn-gray mb0'
							},
							attrs : {
								id : this.CID + 'ButtonClose',
								'aria-disabled' : String(this.counter.uploading.length > 0)
							},
							events : {
								click : this._onUploadWindowClose
							}
						})
					]
				});
			}

			this.popup.destroy = BX.DoNothing;
		},
		async loadBPStarter() {
			const contentNode = BX('divStartBizProc');
			if (!contentNode || !this.signedDocumentType)
			{
				return Promise.reject();
			}

			let showParametersSliderCallback = null;
			let slider = null;
			let button = null;

			await BX.Runtime.loadExtension('bizproc.workflow.starter').then(({ Starter }) => {
				if (Starter)
				{
					// see CBPDocumentEventType::Create = 1; CBPDocumentEventType::Edit = 2;
					const autoExecuteType = BX.Type.isStringFilled(this.signedDocumentId) ? 2 : 1;

					const starter = new Starter({
						signedDocumentType: this.signedDocumentType,
						signedDocumentId: this.signedDocumentId,
					});

					const renderHiddenFields = () => {
						return BX.Tag.render`
							<div>
								<input type="hidden" value="1" name="checkBp"/>
								<input
									type="hidden"
									value="${autoExecuteType === 1 ? 'create' : 'edit'}"
									name="autoExecute"
								/>
							</div>
						`;
					};

					const rememberParametersCallback = ({ parameters }) => {
						if (parameters)
						{
							BX.Dom.clean(contentNode);
							BX.Dom.append(
								BX.Tag.render`
									<div>
										<input
											type="hidden"
											name="workflowParameters"
											value="${BX.Text.encode(parameters)}"
										/>
										${renderHiddenFields()}
									</div>
								`,
								contentNode,
							);
							button.setText(BX.Loc.getMessage('DFU_CHANGE_BP_PARAMETERS'));
						}
					};

					showParametersSliderCallback = (b, event) => {
						if (event && event.preventDefault)
						{
							event.preventDefault();
						}

						if (slider)
						{
							BX.SidePanel.Instance.open(slider.getUrl());

							return;
						}

						starter.showAutoStartParametersPopup(autoExecuteType, {
							callback: rememberParametersCallback,
						});

						slider = BX.SidePanel.Instance.getTopSlider();
						if (slider)
						{
							slider.setCacheable(true);
							BX.Event.EventEmitter.subscribe(slider, 'SidePanel.Slider:onCloseComplete', () => {
								const dictionary = slider.getData();
								if (dictionary && dictionary.has('data'))
								{
									rememberParametersCallback({
										parameters: dictionary.get('data').signedParameters || null,
									});
								}
							});
						}
					};

					BX.Dom.clean(contentNode);
					BX.Dom.append(renderHiddenFields(), contentNode);

					button = new BX.UI.Button({
						text: BX.Loc.getMessage('DFU_FILL_BP_PARAMETERS'),
						color: BX.UI.Button.Color.PRIMARY,
						size: BX.UI.Button.Size.SMALL,
						events: {
							click: showParametersSliderCallback,
						},
					});
					BX.Dom.prepend(button.render(), BX('parametersFormBp'));
					BX.Dom.style(BX('parametersFormBp'), 'text-align', 'left');
				}
			})
				.catch(() => {})
			;

			return (
				showParametersSliderCallback
					? Promise.resolve({ callback: showParametersSliderCallback })
					: Promise.reject()
			);
		},
		onStartBizproc : function()
		{
			if(BX('formPostAjax').getElementsByTagName('div').length)
			{
				BX('formPostAjax').removeChild(BX('divStartBizProc'));
			}
			var newForm = BX('divStartBizProc').cloneNode(true),
				textarea = BX('parametersFormBp').querySelectorAll('textarea'),
				select = BX('parametersFormBp').querySelectorAll('select'),
				textareaNew = newForm.querySelectorAll('textarea'),
				selectNew = newForm.querySelectorAll('select'),
				k;
			if(textarea.length)
			{
				for(k in textarea)
				{
					if (textarea.hasOwnProperty(k))
					{
						textareaNew[k].value = textarea[k].value;
					}
				}
			}
			if (select.length)
			{
				for (k in select)
				{
					if (select.hasOwnProperty(k))
					{
						selectNew[k].value = select[k].value;
					}
				}
			}
			BX('formPostAjax').appendChild(newForm);
			var data = BX.ajax.prepareForm(BX('formPostAjax')),
				agent = this.agent;
			BX.Disk.ajax({
				method: 'POST',
				dataType: 'json',
				url: BX.Disk.addToLinkParam(this.ajaxUrl, 'action', 'validateParameterAutoloadBizProc'),
				data: {
					required: this.bpParametersRequired,
					data: data,
					storageId: this.storageId
				},
				onsuccess: function (result) {
					if(result.status == 'success')
					{
						agent.submit();
						BX('formPostAjax').removeChild(BX('divStartBizProc'));
						if (BX('errorTd'))
						{
							BX('errorTd').innerHTML = '';
						}

						if(!BX.hasClass(BX('bx-disk-savebp-button'), 'bx-hide-button'))
						{
							BX.toggleClass(BX('bx-disk-upload-button'), 'bx-hide-button');
							BX.toggleClass(BX('bx-disk-savebp-button'), 'bx-hide-button');
						}
					}
					else
					{
						if(BX('formPostAjax').getElementsByTagName('div').length)
						{
							BX('formPostAjax').removeChild(BX('divStartBizProc'));
						}
						for(k in result["errors"])
						{
							if (result["errors"].hasOwnProperty(k))
							{
								BX('errorTd').innerHTML = result["errors"][k].message;
							}
						}
						if(BX.hasClass(BX('bx-disk-savebp-button'), 'bx-hide-button'))
						{
							BX.toggleClass(BX('bx-disk-upload-button'), 'bx-hide-button');
							BX.toggleClass(BX('bx-disk-savebp-button'), 'bx-hide-button');
						}
					}
				}
			});
		},
		onFileIsInited : function(id, file)
		{
			this.counter.all.push(id);
			BX.addCustomEvent(file, 'onFileIsAppended', this._onFileIsAppended);
			BX.addCustomEvent(file, 'onUploadStart', this._onUploadStart);
			BX.addCustomEvent(file, 'onUploadProgress', this._onUploadProgress);
			BX.addCustomEvent(file, 'onUploadDone', this._onUploadDone);
			BX.addCustomEvent(file, 'onUploadError', this._onUploadError);

			this.__checkButton();
			if(this.bp && this.bpParameters && this.popup)
			{
				this.onStartBizproc();
			}
		},
		onFileIsAppended : function(id, item)
		{
			var node = this.agent.getItem(id);
			this.__markupRow(node.node, item, 'new');
			this.__bindEventsToNode(node.node, item);
		},
		onUploadStart : function(item)
		{
			this.counter.uploading.push(item.id);
			item.__progressBar = BX(item.id + 'Progress');
			item.__progressBarWidth = 5;
			if (item.__progressBar)
			{
				item.__progressBar.style.width = item.__progressBarWidth + '%';
				item.__progressBar.setAttribute('aria-valuenow', String(item.__progressBarWidth));
			}
			this.__checkButton();
		},
		onUploadProgress : function(item, progress)
		{
			progress = Math.min(progress, 96);
			if (progress > item.__progressBarWidth)
			{
				item.__progressBarWidth = Math.ceil(progress);
				item.__progressBarWidth = (item.__progressBarWidth > 100 ? 100 : item.__progressBarWidth);
				item.__progressBar = BX(item.id + 'Progress');
				if (item.__progressBar)
				{
					item.__progressBar.style.width = item.__progressBarWidth + '%';
					item.__progressBar.setAttribute('aria-valuenow', String(item.__progressBarWidth));
				}
			}
		},
		onUploadDone : function(item, result)
		{
			if (!this.agent.getItem(item.id))
			{
				return;
			}
			item.__progressBar = BX(item.id + 'Progress');
			if (item.__progressBar)
			{
				item.__progressBar.style.width = '100%';
				item.__progressBar.setAttribute('aria-valuenow', '100');
			}
			this.counter.uploading = BX.util.deleteFromArray(this.counter.uploading, BX.util.array_search(item.id, this.counter.uploading));
			this.counter.uploaded.push(item.id);
			item.fileId = result["file"]["fileId"];
			item.uniqueCode = result["file"]["uniqueCode"];
			item.uls = result["file"]["uls"];
			this.__sendVideoFrame(item);
			var node = this.agent.getItem(item.id).node, file = this._camelToSNAKE(result["file"]);
			if (BX(node))
			{
				var html = this.__applyTemplate(this.templates.done.text, [file]);
				var TR, wasFocused = this.__isRowFocused(node);
				if (BX.browser.IsIE8())
				{
					TR = node;
					while (TR.cells.length > 0)
					{
						TR.deleteCell(0);
					}
					var cellIndex = 0;
					html.replace(/<\/td>/gi, "\002").replace(/<td([^>]+)>([^\002]+)\002/gi, function(str, attrs, innerH)
					{
						var TD = TR.insertCell(cellIndex);
						TD.innerHTML = innerH;
						attrs.replace(/class=["']([a-z\-\s]+)['"]/, function(str, className) { TD.className = className; });
						cellIndex++;
						return '';
					});
				}
				else
				{
					TR = BX.create('TR', { attrs: this.templates.done.attrs, html: html } );
					TR.setAttribute("id", node.getAttribute("id"));
					node.parentNode.replaceChild(TR, node);
				}
				this.__markupRow(TR, item, 'done');
				var progressContainer = BX.findChild(
					TR,
					{className : 'bx-disk-popup-upload-file-progress-container'},
					true
				);
				if (progressContainer && !BX.findChild(TR, {className : 'bx-disk-popup-upload-visually-hidden'}, true))
				{
					progressContainer.appendChild(BX.create('SPAN', {
						props : {className : 'bx-disk-popup-upload-visually-hidden'},
						text : BX.message('DFU_FILE_UPLOADED')
					}));
				}
				this.__restoreRowFocus(TR, wasFocused, false);
			}
			else
			{
				this.onUploadError(item, result);
			}
			this.__bindEventsToNode(node, item);
			this.__checkButton();
		},
		__sendVideoFrame : function(item)
		{
			var fileId = parseInt(item.fileId, 10);
			if (
				!(fileId > 0)
				|| !(item.file instanceof Blob)
				|| !BX.getClass('BX.Disk.Thumbnail.VideoFrameSender')
			)
			{
				return;
			}

			// Fire and forget: a failed frame never affects the upload.
			BX.Disk.Thumbnail.VideoFrameSender.send(item.file, item.name, fileId);
		},
		onUploadError : function(item, result, specify)
		{
			this.counter.uploading = BX.util.deleteFromArray(this.counter.uploading, BX.util.array_search(item.id, this.counter.uploading));
			result = (typeof result == "object" && result ? result : {});
			var node = this.agent.getItem(item.id).node, file = this._camelToSNAKE(result);
			var errorText = this._getErrorText(result) || this._getRememberedErrorText(item);
			if (!this._isReadableErrorText(errorText))
			{
				errorText = BX.message('UPLOADER_UPLOADING_ERROR') || 'Upload error.';
			}
			this._rememberErrorText(item, errorText);
			if (BX(node) && (specify == true || !BX(node).hasAttribute("bx-disk-error")))
			{
				file = (!!file && typeof file == "object" ? file : {});
				file["error"] = errorText;
				var
					isDouble = !!(file["file"] && file["file"]["isNotUnique"]),
					template = (isDouble ? this.templates.error_double : this.templates.error),
					itemFields = {}, ii;
				for (ii in item)
				{
					if (item.hasOwnProperty(ii) && typeof item[ii] == "string")
					{
						itemFields[ii] = item[ii];
					}
				}
				var html = this.__applyTemplate(template.text, [itemFields, file, file["file"], {error : errorText}]);
				var TR = BX.create('TR', { attrs: template.attrs, html: html } );
				TR.setAttribute("id", node.getAttribute("id"));
				TR.setAttribute("bx-disk-error", "Y");
				var wasFocused = this.__isRowFocused(node);
				node.parentNode.replaceChild(TR, node);
				this.__markupRow(TR, item, (isDouble ? 'error_double' : 'error'));
				this.__bindEventsToNode(TR, item);
				this.__checkButton();
				this.__restoreRowFocus(TR, wasFocused, true);

				if (this.uploadParams.errored <= 0)
				{
					var pos = BX.pos(TR),
						pos2 = BX.pos(this.placeHolder);
					this.placeHolder.parentNode.scrollTop = (pos.top - pos2.top);
				}
				this.uploadParams.errored++;
			}
			else
			{
				BX.debug('BX.Disk.Upload: node for error does not exist.');
			}
		},
		uploadParams : {errored : 0},
		onStart : function()
		{
			this.uploadParams.errored = 0;
		},
		onError : function(stream, pIndex, data)
		{
			if(data && data.status === "restriction" && BX('bx-bitrix24-business-tools-info'))
			{
				BX.PopupWindowManager.create('bx-disk-business-tools-info', null, {
					content: BX('bx-bitrix24-business-tools-info'),
					closeIcon: true,
					onPopupClose: function ()
					{
						this.destroy();
					},
					autoHide: true
				}).show();
			}

			var defaultErrorText = 'Uploading error.',
				errorText = defaultErrorText,
				item, id;

			if (data)
			{
				if (data["error"] && typeof data["error"] == "string")
					errorText = data["error"];
				else if (data["message"] && typeof data["message"] == "string")
					errorText = data["message"];
				else if (BX.type.isArray(data["errors"]) && data["errors"].length > 0)
				{
					errorText = [];
					for (var ii = 0; ii < data["errors"].length; ii++)
					{
						if (typeof data["errors"][ii] == "object" && data["errors"][ii]["message"])
							errorText.push(data["errors"][ii]["message"]);
					}
					if (errorText.length <= 0)
						errorText.push(defaultErrorText);
					errorText = errorText.join(' ');
				}
			}
			stream["files"] = (stream.files || {});

			for (id in stream["files"])
			{
				if (stream["files"].hasOwnProperty(id))
				{
					item = this.agent.queue.items.getItem(id);
					this.onUploadError(item, {error : errorText}, (errorText != defaultErrorText));
				}
			}
		},
		deleteFile : function(row, item)
		{
			this.__focusAfterRowDelete(row);
			BX.addClass(row, "bx-disk-popup-upload-file-delete-event");
			var
				editLink = BX.findChild(row, {'className' : 'file-delete'}, true),
				key = BX.util.array_search(item.id, this.counter.uploaded);
			if (key >= 0)
				this.counter.uploaded = BX.util.deleteFromArray(this.counter.uploaded, key);
			key = BX.util.array_search(item.id, this.counter.uploading);
			if (key >= 0)
				this.counter.uploading = BX.util.deleteFromArray(this.counter.uploading, key);
			this.counter.all = BX.util.deleteFromArray(this.counter.all, BX.util.array_search(item.id, this.counter.all));
			delete item.hash;
			setTimeout(function(){item.deleteFile('deleteFile');}, 400);
			if (!!editLink && editLink.getAttribute("href").length > 0)
				BX.ajax.post(editLink.href, {sessid : BX.bitrix_sessid()});
			this.__checkButton();
		},
		replaceFile : function(row, item)
		{
			if (BX(row))
			{
				var html = this.__applyTemplate(this.templates["new"].text, [item]);
				var TR = BX.create('TR', { attrs: this.templates["new"].attrs, html: html } );
				TR.setAttribute("id", row.getAttribute("id"));
				var wasFocused = this.__isRowFocused(row);
				row.parentNode.replaceChild(TR, row);
				this.__markupRow(TR, item, 'new');
				this.__bindEventsToNode(row, item);
				this.__checkButton();
				this.__restoreRowFocus(TR, wasFocused, false);
				var status = item.file.uploadStatus;
				this.agent.queue.restoreFiles(new BX.UploaderUtils.Hash(item.id, item), true);
				item.file.uploadStatus = status;
				if (this.agent.post)
				{
					this.agent.post.data["REPLACE_FILE"] = (this.agent.post.data["REPLACE_FILE"] || []);
					this.agent.post.data["REPLACE_FILE"].push(item.id);
				}
				var node;
				if (this.agent.form)
				{
					node = BX.create("INPUT", {
						attrs : { id : 'input' + item.id},
						props : { name : 'REPLACE_FILE[]', value : item.id}
					});
					this.agent.form.appendChild(node);
				}

				this.agent.submit();

				if (this.agent.post)
				{
					this.agent.post.data["REPLACE_FILE"].pop();
				}
				if (this.agent.form)
				{
					BX.remove(node);
				}
			}
		},
		restoreFile : function(row, item)
		{
			if (!BX(row))
			{
				return;
			}
			// The server keeps a file that has already been handled for this hash, so continuing an
			// errored upload never asks the handler again: such a row is uploaded from scratch.
			var startAgain = row.getAttribute("bx-disk-error") === "Y";
			this._rememberErrorTextFromRow(row, item);
			var html = this.__applyTemplate(this.templates["new"].text, [item]);
			var TR = BX.create('TR', { attrs: this.templates["new"].attrs, html: html } );
			TR.setAttribute("id", row.getAttribute("id"));
			var wasFocused = this.__isRowFocused(row);
			row.parentNode.replaceChild(TR, row);
			this.__markupRow(TR, item, 'new');
			this.__bindEventsToNode(TR, item);
			this.__checkButton();
			this.__restoreRowFocus(TR, wasFocused, true);
			var status = item.file.uploadStatus;
			this.agent.queue.restoreFiles(new BX.UploaderUtils.Hash(item.id, item), true, startAgain);
			if (!startAgain)
			{
				item.file.uploadStatus = status;
			}
			item.__progressBar = BX(item.id + 'Progress');
			item.__progressBarWidth = 5;
			this.agent.submit();
		},
		__applyTemplate : function(html, sources)
		{
			// A single pass with a replacer function: the inserted values are never scanned for tokens again,
			// and the $ sequences of a replacement string are not expanded.
			return html.replace(/#([A-Za-z0-9_]+)#/g, function(token, key) {
				var lowerKey = key.toLowerCase(), source, ii, jj;
				for (ii = 0; ii < sources.length; ii++)
				{
					source = sources[ii];
					if (!source || typeof source != "object")
					{
						continue;
					}
					for (jj in source)
					{
						if (source.hasOwnProperty(jj) && jj.toLowerCase() === lowerKey)
						{
							return BX.util.htmlspecialchars(source[jj]);
						}
					}
				}
				return token;
			});
		},
		__formatPhrase : function(code, fileName)
		{
			return String(BX.message(code)).replace(/#FILE_NAME#/g, function() { return fileName; });
		},
		__markupRow : function(row, item, state)
		{
			if (!BX(row))
			{
				return;
			}
			var
				labels = {
					Cancel : (state == 'new' ? 'DFU_CANCEL_UPLOAD_ARIA' : 'DFU_REMOVE_FROM_LIST_ARIA'),
					Restore : 'DFU_RETRY_UPLOAD_ARIA',
					Replace : 'DFU_REPLACE_FILE_ARIA'
				},
				suffix, node,
				nameNode = BX.findChild(row, {attribute: { id : item.id + 'Name'} }, true),
				progressBar = BX.findChild(row, {attribute: { id : item.id + 'Progress'} }, true);
			for (suffix in labels)
			{
				if (labels.hasOwnProperty(suffix))
				{
					node = BX.findChild(row, {attribute: { id : item.id + suffix} }, true);
					if (node)
					{
						node.setAttribute("aria-label", this.__formatPhrase(labels[suffix], item.name));
					}
				}
			}
			if (!nameNode)
			{
				// the row is drawn by this script, not by core_uploader: its name node gets the id
				nameNode = BX.findChild(row, {className : 'bx-disk-popup-upload-file-progress-filename'}, true);
				if (nameNode)
				{
					nameNode.setAttribute("id", item.id + 'Name');
				}
			}
			if (progressBar && nameNode)
			{
				progressBar.setAttribute("aria-labelledby", item.id + 'Name');
			}
		},
		__checkButton : function()
		{
			var button = BX(this.CID + 'ButtonClose'),
				number = BX(this.CID + 'Number'),
				count = BX(this.CID + 'Count');

			// the counter is a live region: it is written only when its value changes
			if (button)
				button.setAttribute('aria-disabled', String(this.counter.uploading.length > 0));
			if (number && number.textContent !== String(this.counter.uploaded.length))
				number.textContent = this.counter.uploaded.length;
			if (count && count.textContent !== String(this.counter.all.length))
				count.textContent = this.counter.all.length;
		},
		__isHiddenInPanel : function(node, panel)
		{
			for (; node && node !== panel; node = node.parentNode)
			{
				if (BX.hasClass(node, 'bx-hide-button'))
				{
					return true;
				}
			}
			return false;
		},
		__getUploadMoreTarget : function()
		{
			var
				container = (this.popup ? this.popup.popupContainer : null),
				panel = (container ? BX.findChild(container, {className : 'bx-disk-popup-buttons'}, true) : null),
				inputId = (this.agent && this.agent.fileInput ? this.agent.fileInput.getAttribute("id") : null),
				nodes, ii;
			if (!panel)
			{
				return container;
			}
			nodes = panel.getElementsByTagName('LABEL');
			for (ii = 0; ii < nodes.length; ii++)
			{
				if (inputId && nodes[ii].getAttribute("for") === inputId)
				{
					if (!this.__isHiddenInPanel(nodes[ii], panel))
					{
						return nodes[ii];
					}
					break;
				}
			}
			// "Upload more" is hidden by its class in the business process branch: the first visible control
			nodes = panel.getElementsByTagName('*');
			for (ii = 0; ii < nodes.length; ii++)
			{
				if (nodes[ii].tabIndex >= 0 && !this.__isHiddenInPanel(nodes[ii], panel))
				{
					return nodes[ii];
				}
			}
			return container;
		},
		__isRowFocused : function(row)
		{
			return !!(row && document.activeElement && row.contains(document.activeElement));
		},
		__restoreRowFocus : function(TR, wasFocused, toFirstButton)
		{
			if (!wasFocused)
			{
				return;
			}
			var target = (toFirstButton && TR ? TR.getElementsByTagName('BUTTON')[0] : null);
			target = (target || this.__getUploadMoreTarget());
			if (target)
			{
				target.focus();
			}
		},
		__focusAfterRowDelete : function(row)
		{
			if (!this.__isRowFocused(row))
			{
				return;
			}
			var target = null, sibling, buttons, directions = ['nextSibling', 'previousSibling'], ii;
			for (ii = 0; ii < directions.length && !target; ii++)
			{
				for (sibling = row[directions[ii]]; sibling && !target; sibling = sibling[directions[ii]])
				{
					if (
						sibling.nodeType === 1
						&& sibling.tagName === 'TR'
						&& !BX.hasClass(sibling, 'bx-disk-popup-upload-file-delete-event')
					)
					{
						buttons = sibling.getElementsByTagName('BUTTON');
						target = (buttons.length > 0 ? buttons[0] : null);
					}
				}
			}
			target = (target || this.__getUploadMoreTarget());
			if (target)
			{
				target.focus();
			}
		},
		__bindEventsToNode : function(row, item)
		{
			var
				delFunc = function() { this.deleteFile(row, item); }.bind(this),
				replaceFunc = function(e) { BX.PreventDefault(e); this.replaceFile(row, item); return false;}.bind(this),
				restoreFunc = function(e) { BX.PreventDefault(e); this.restoreFile(row, item); return false;}.bind(this),
				closeBtn = BX.findChild(row, {attribute: { id : item.id + 'Cancel'} }, true),
				replaceBtn = BX.findChild(row, {attribute: { id : item.id + 'Replace'} }, true),
				restoreBtn = BX.findChild(row, {attribute: { id : item.id + 'Restore'} }, true);
			if (closeBtn && !closeBtn.hasAttribute("bx-bound"))
			{
				closeBtn.setAttribute("bx-bound", "Y");
				BX.bind(closeBtn, 'click', delFunc);
			}
			if (replaceBtn && !replaceBtn.hasAttribute("bx-bound"))
			{
				replaceBtn.setAttribute("bx-bound", "Y");
				BX.bind(replaceBtn, 'click', replaceFunc);
			}
			if (restoreBtn && !restoreBtn.hasAttribute("bx-bound"))
			{
				restoreBtn.setAttribute("bx-bound", "Y");
				BX.bind(restoreBtn, 'click', restoreFunc);
			}
		},
		onUploadWindowFirstShow : function(popup)
		{
			this.agent.initDropZone(popup.contentContainer);
			if(this.bp && this.bpParameters)
			{
				var htmlEditor = BX.findChildrenByClassName(BX('parametersFormBp'), 'bx-html-editor'),
					editorId;
				for(var k in htmlEditor)
				{
					if (htmlEditor.hasOwnProperty(k))
					{
						editorId = htmlEditor[k].getAttribute('id').replace("bx-html-editor-", "");
						window["BXHtmlEditor"].editors[editorId].CheckAndReInit();
					}
				}
			}
		},
		onUploadWindowClose : function()
		{
			if (this.popup && this.counter.uploading.length <= 0)
			{
				this.popup.close();
				if (this.counter.uploaded.length > 0)
				{
					var url, item, uploadedFile;
					var countOfUploadedFiles = this.counter.uploaded.length;
					while ((item = this.agent.getItem(this.counter.uploaded.pop())) && item && item["item"] && (item = item["item"]))
					{
						if (item["fileId"])
						{
							uploadedFile = {
								id: item["fileId"],
								uniqueCode: item["uniqueCode"],
								uls: item["uls"],
							};
							url = BX.Disk.getUrlToShowObjectInGrid(item["fileId"]);
							break;
						}
					}

					if (countOfUploadedFiles === 1 && BX.SidePanel.Instance.getSliderByWindow(window))
					{
						BX.SidePanel.Instance.postMessageAll(window, 'Disk.File:onNewVersionUploaded', {
							object: {
								id: item["fileId"],
								uniqueCode: item["uniqueCode"],
								uls: item["uls"],
							}
						});
					}

					BX.onCustomEvent("onPopupFileUploadClose", [this, item["fileId"], uploadedFile]);
				}
			}
		},
		updateUls: function (uls)
		{
			if (!BX.type.isStringFilled(uls) || !this.agent?.uploadFileUrl) return;

			const url = new URL(this.agent.uploadFileUrl, location.origin);

			url.searchParams.set('_uls', uls);

			this.agent.uploadFileUrl = `${url.pathname}${url.search}`;
		}
	};
	BX.DiskUpload.initialize = function(params)
	{
		params['CID'] = (params['CID'] ? params['CID'] : 'DiskUpload');

		var input = BX.create('INPUT', {
			attrs: {id: ('inputContainer' + params['CID'])},
			props: {type: 'file', multiple: true, title: BX.message("DFU_UPLOAD_TITLE1")}
		});
		var form = BX.create('FORM', {
			attrs: {
				id: 'formPostAjax'
			},
			style: {
				display: 'none'
			},
			children: [
				input,
				(params['targetFileId'] ?
						BX.create('INPUT', {
							props: {
								type: "hidden",
								name: "targetFileId",
								value: params['targetFileId']
							}
						}) :
						BX.create('INPUT', {
							props: {
								type: "hidden",
								name: "targetFolderId",
								value: params['targetFolderId']
							}
						})
				)
			]
		});
		var label = BX.create('LABEL', {
			attrs: {
				id: ('inputContainerLabel' + params['CID']),
				title: BX.message("DFU_UPLOAD_TITLE1"),
				"for": 'inputContainer' + params['CID']
			},
			children: []
		});
		var hiddenDiv = BX.create('DIV', {
			style: {display: "none"}
		});
		document.body.appendChild(hiddenDiv);

		if (params["inputContainer"])
		{
			var inputContainer = BX(params["inputContainer"]);
			BX.adjust(label, {
				attrs: {
					className: inputContainer.className,
					id: inputContainer.id,
					title: BX.message("DFU_UPLOAD_TITLE1"),
					"for": 'inputContainer' + params['CID']
				},
				html: inputContainer.innerHTML
			});
			label.appendChild(form);
			inputContainer.parentNode.replaceChild(label, inputContainer);
		}
		else
		{
			label.appendChild(form);
			hiddenDiv.appendChild(label);

			BX.addCustomEvent(window, "onDiskUploadPopupShow", function(node)
			{
				if (!label.parentNode.classList.contains('disk-documents-control-panel-card'))
				{
					node.appendChild(label);
				}
			});
			BX.addCustomEvent(window, "onDiskUploadPopupClose", function(node){ hiddenDiv.appendChild(label) });
		}
		params['input'] = input;

		if(!repo[params['CID']])
		{
			repo[params['CID']] = new BX.DiskUpload(params);
		}
		return repo[params['CID']];
	};
	BX.DiskUpload.getObj = function(cid)
	{
		return repo[cid]
	};
})();
