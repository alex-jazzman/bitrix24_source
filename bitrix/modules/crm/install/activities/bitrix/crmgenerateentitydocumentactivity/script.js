;(function(){
	"use strict";

	BX.namespace('BX.Crm.Activity');

	if(typeof BX.Crm.Activity.CrmGenerateEntityDocumentActivity !== "undefined")
	{
		return;
	}

	BX.Crm.Activity.CrmGenerateEntityDocumentActivity = {};

	BX.Crm.Activity.CrmGenerateEntityDocumentActivity.init = function(params)
	{
		this.documentType = params.documentType;
		this.entityType = params.entityType;
		this.entityTypeId = params.entityTypeId;
		this.selectTemplateNodeId = params.selectTemplateNodeId;
		this.selectMyCompanyNodeId = params.selectMyCompanyNodeId;
		this.selectMyCompanyRequisiteNodeId = params.selectMyCompanyRequisiteNodeId;
		this.selectMyCompanyBankDetailNodeId = params.selectMyCompanyBankDetailNodeId;
		this.selectFieldNodeId = params.selectFieldNodeId;
		this.textFieldNodeId = params.textFieldNodeId;
		this.deleteRowClassName = params.deleteRowClassName;
		this.openFieldInfoUrlClassName = params.openFieldInfoUrlClassName;
		this.addNewFieldButtonNodeId = params.addNewFieldButtonNodeId;
		this.fieldTableRowClassName = params.fieldTableRowClassName;
		this.fieldTableRowTagName = params.fieldTableRowTagName || 'tr';
		this.isRobot = params.isRobot === true;
		this.isUnifiedEditor = params.isUnifiedEditor === true;
		if(this.isUnifiedEditor && params.styleUrl)
		{
			BX.loadCSS(params.styleUrl);
		}
		this.styleUrl = params.styleUrl;
		this.valuesContainerNodeId = params.valuesContainerNodeId;
		this.requisitesMap = params.requisitesMap;
		this.unifiedTemplateFieldsRequestId = (this.unifiedTemplateFieldsRequestId || 0) + 1;
		this.unifiedGeneration = (this.unifiedGeneration || 0) + 1;
		this.unifiedPendingFields = Object.create(null);
		this.requestErrorMessage = params.requestErrorMessage;
		this.fieldCodeTitle = params.fieldCodeTitle;
		this.addFieldTitle = params.addFieldTitle;
		this.addFieldButtonText = params.addFieldButtonText;

		this.initEvents();
		if(this.isUnifiedEditor)
		{
			this.formatUnifiedFieldLabels(BX(this.valuesContainerNodeId));
			this.updateUnifiedFieldsVisibility();
		}
	};

	BX.Crm.Activity.CrmGenerateEntityDocumentActivity.updateUnifiedFieldsVisibility = function()
	{
		var container = BX('crm_geda_values_container');
		var template = BX(this.selectTemplateNodeId);
		var row = container && BX.findParent(container, {tagName: 'tr'});
		if(row && template)
		{
			if(template.value > 0)
			{
				row.style.removeProperty('display');
			}
			else
			{
				row.style.setProperty('display', 'none', 'important');
			}
		}
	};

	BX.Crm.Activity.CrmGenerateEntityDocumentActivity.formatUnifiedFieldLabels = function(container)
	{
		if(!container)
		{
			return;
		}
		var removers = container.querySelectorAll('a.bizproc-automation-popup-settings-delete');
		for(var j = 0; j < removers.length; j++)
		{
			var remove = removers[j];
			var label = remove.textContent.trim();
			var button = BX.create('button', {
				attrs: {
					type: 'button',
					className: 'bizproc-automation-popup-settings-delete crm-geda-field-remove',
					'aria-label': label,
					title: label,
					'data-testid': 'crm-document-fields-remove',
				},
				children: [BX.create('span', {attrs: {
					className: 'ui-icon-set --cross-m',
					'aria-hidden': 'true',
				}})],
			});
			remove.parentNode.replaceChild(button, remove);
		}
		var titles = container.querySelectorAll('.bizproc-automation-popup-settings-title');
		for(var i = 0; i < titles.length; i++)
		{
			var title = titles[i];
			var separator = title.querySelector('br');
			if(!separator)
			{
				continue;
			}
			var code = BX.create('span', {attrs: {
				className: 'crm-geda-field-code',
				'data-testid': 'crm-document-fields-label-code',
			}});
			var caption = BX.create('span', {attrs: {
				className: 'crm-geda-field-caption',
				'data-testid': 'crm-document-fields-caption',
			}});
			while(title.firstChild && title.firstChild !== separator)
			{
				code.appendChild(title.firstChild);
			}
			BX.remove(separator);
			while(title.firstChild)
			{
				caption.appendChild(title.firstChild);
			}
			var info = code.querySelector('a');
			if(info)
			{
				var placeholder = info.textContent.trim();
				info.removeAttribute('title');
				info.setAttribute('data-hint', placeholder);
				info.setAttribute('data-hint-no-icon', 'Y');
				info.setAttribute('aria-label', placeholder);
				info.setAttribute('data-testid', 'crm-document-fields-info');
				BX.addClass(info, 'crm-geda-field-info');
				BX.cleanNode(info);
				info.appendChild(BX.create('span', {attrs: {
					className: 'ui-icon-set --o-info-circle',
					'aria-hidden': 'true',
				}}));
				title.parentNode.appendChild(info);
				BX.UI.Hint.initNode(info);
				BX.bind(info, 'focus', function()
				{
					BX.UI.Hint.show(this, BX.util.htmlspecialchars(this.getAttribute('data-hint')), false, true);
				});
				BX.bind(info, 'blur', function() { BX.UI.Hint.hide(); });
				BX.bind(info, 'click', function() { BX.UI.Hint.hide(); });
			}
			code.hidden = true;
			title.appendChild(caption);
			title.appendChild(code);
			BX.addClass(title, 'crm-geda-field-label');
		}
	};

	BX.Crm.Activity.CrmGenerateEntityDocumentActivity.initEvents = function()
	{
		if(BX(this.selectTemplateNodeId))
		{
			BX.bind(
				BX(this.selectTemplateNodeId),
				'change',
				BX.proxy(this.isUnifiedEditor ? this.getUnifiedTemplateFields : this.getTemplateFields, this),
			);
		}
		if(BX(this.selectFieldNodeId) && BX(this.textFieldNodeId))
		{
			BX.bind(BX(this.selectFieldNodeId), 'change', BX.proxy(function()
			{
				if(BX(this.selectFieldNodeId).value.length > 0)
				{
					BX(this.textFieldNodeId).value = BX(this.selectFieldNodeId).value;
				}
			}, this));
		}

		if(this.deleteRowClassName)
		{
			BX.bindDelegate(document, 'click', {className: this.deleteRowClassName}, function(event)
			{
				event.preventDefault();
				BX.remove(event.target.parentNode.parentNode);
			});
		}
		if(this.isUnifiedEditor)
		{
			BX.bindDelegate(BX(this.valuesContainerNodeId), 'click', {className: 'bizproc-automation-popup-settings-delete'}, function(event)
			{
				event.preventDefault();
				var row = BX.findParent(event.target, {className: 'bizproc-automation-popup-settings'});
				var addButton = BX(this.addNewFieldButtonNodeId);
				if(addButton)
				{
					addButton.focus();
				}
				BX.remove(row);
			}.bind(this));
		}

		if(this.openFieldInfoUrlClassName)
		{
			BX.bindDelegate(
				this.isUnifiedEditor ? BX(this.valuesContainerNodeId) : document,
				'click',
				{className: this.openFieldInfoUrlClassName},
				function(event)
			{
				event.preventDefault();
				if(BX.SidePanel)
				{
					BX.SidePanel.Instance.open(event.target.getAttribute('href'), {width: 845, cacheable: true});
				}
				else
				{
					location.href = event.target.getAttribute('href');
				}
			});
		}

		if(BX(this.addNewFieldButtonNodeId))
		{
			BX.bind(BX(this.addNewFieldButtonNodeId), 'click', BX.proxy(this.isUnifiedEditor ? this.openUnifiedFieldPicker : this.addNewField, this));
		}
		BX.bind(BX(this.selectMyCompanyNodeId), 'change', function(event) {
			event.preventDefault();
			var myCompanyId = parseInt(BX(this.selectMyCompanyNodeId).value);
			var requisites = this.requisitesMap.myCompanyRequisites[myCompanyId];
			this.adjustSelect(BX(this.selectMyCompanyRequisiteNodeId), requisites);
			this.adjustSelect(BX(this.selectMyCompanyBankDetailNodeId));
		}.bind(this));

		BX.bind(BX(this.selectMyCompanyRequisiteNodeId), 'change', function(event) {
			event.preventDefault();
			var requisiteId = parseInt(BX(this.selectMyCompanyRequisiteNodeId).value);
			var bankDetails = this.requisitesMap.myCompanyBankDetails[requisiteId];
			this.adjustSelect(BX(this.selectMyCompanyBankDetailNodeId), bankDetails);
		}.bind(this));
	};

	BX.Crm.Activity.CrmGenerateEntityDocumentActivity.adjustSelect = function(selectNodeId, variants)
	{
		var selectNode = BX(selectNodeId);
		if(!selectNode)
		{
			return;
		}
		var options = [selectNode.querySelector('option')];
		if(variants)
		{
			for(var variantId in variants)
			{
				if(variants.hasOwnProperty(variantId))
				{
					options.push(BX.Dom.create('option', {
						attrs: {
							value: parseInt(variantId),
						},
						text: variants[variantId]
					}));
				}
			}
		}
		BX.clean(selectNode);
		options.forEach(function(node) {
			selectNode.appendChild(node);
		}.bind(this));
	};

	BX.Crm.Activity.CrmGenerateEntityDocumentActivity.addNewField = function(event)
	{
		event.preventDefault();
		if(BX(this.textFieldNodeId).value.length <= 0)
		{
			return;
		}
		var name = BX(this.textFieldNodeId).value;
		var fieldRows = BX.findChildrenByClassName(document, this.fieldTableRowClassName, true);
		if(fieldRows.length > 1)
		{
			for(var i = 1; i < fieldRows.length; i++)
			{
				if(fieldRows[i].children && fieldRows[i].children[0] && fieldRows[i].children[0].dataset['placeholder'] === name)
				{
					return;
				}
			}
		}

		var requestData = {
			'site_id': BX.message('SITE_ID'),
			'sessid' : BX.bitrix_sessid(),
			'document_type' : this.documentType,
			'activity': 'CrmGenerateEntityDocumentActivity',
			'entity_type': this.entityType,
			'content_type': 'html',
			'customer_action' : 'getValuePropertyDialog',
			'placeholder': BX('add_new_field_text').value,
			'templateId': BX('id_template_id').value,
			'isRobot': this.isRobot === true ? 'y' : 'n',
		};
		var editorTemplateContext = BX.Reflection.getClass('BX.Bizproc.EditorTemplateContext');

		BX.ajax.post(
			'/bitrix/tools/bizproc_activity_ajax.php',
			editorTemplateContext ? editorTemplateContext.appendTo(requestData) : requestData,
			BX.proxy(function(response)
			{
				if(response)
				{
					var fieldRows = BX.findChildrenByClassName(document, this.fieldTableRowClassName, true);
					var fieldToInsert = fieldRows[fieldRows.length - 1] || BX('add_new_field_tr');
					var newNode = BX.create(this.fieldTableRowTagName, {
						attrs: {
							className: this.fieldTableRowClassName
						},
						html: response
					});
					BX.insertAfter(newNode, fieldToInsert);

					if(BX.getClass('BX.Bizproc.Automation.Designer'))
					{
						var dlg = BX.Bizproc.Automation.Designer.getInstance().getRobotSettingsDialog();
						if (dlg)
						{
							dlg.template.initRobotSettingsControls(dlg.robot, newNode);
						}
					}
				}
			}, this)
		);
	};

	BX.Crm.Activity.CrmGenerateEntityDocumentActivity.getTemplateFields = function()
	{
		var templateId = BX(this.selectTemplateNodeId).value;
		if(templateId > 0 && this.entityTypeId > 0)
		{
			BX.ajax.runAction('crm.documentgenerator.template.getFields', {
				data: {
					id: templateId,
					entityTypeId: this.entityTypeId,
				}
			}).then(BX.proxy(function(response)
			{
				BX.cleanNode(BX(this.selectFieldNodeId));
				var options = [
					BX.create('option', {
						attrs: {
							value: ''
						},
						text: ''
					})
				];
				for(var i in response.data.templateFields)
				{
					if(response.data.templateFields.hasOwnProperty(i))
					{
						if(response.data.templateFields[i]['type'] && (response.data.templateFields[i]['type'] == 'IMAGE' || response.data.templateFields[i]['type'] == 'STAMP'))
						{
							continue;
						}
						options.push(BX.create('option', {
							attrs: {
								value: i
							},
							text: i + (response.data.templateFields[i].title ? ' (' + response.data.templateFields[i].title + ')' : '')
						}));
					}
				}
				var selectNode = BX(this.selectFieldNodeId);
				BX.adjust(selectNode, {
					children: options
				});
			}, this)).then(function(response)
			{
				alert(response.errors.pop().message);
			});
		}
	};

	BX.Crm.Activity.CrmGenerateEntityDocumentActivity.hasUnifiedField = function(name)
	{
		var container = BX(this.valuesContainerNodeId);
		var rows = container ? container.querySelectorAll('[data-placeholder]') : [];
		for(var i = 0; i < rows.length; i++)
		{
			if(rows[i].getAttribute('data-placeholder') === name)
			{
				return true;
			}
		}
		return false;
	};

	BX.Crm.Activity.CrmGenerateEntityDocumentActivity.openUnifiedFieldPicker = function(event)
	{
		event.preventDefault();
		var button = BX(this.addNewFieldButtonNodeId);
		var select = BX(this.selectTemplateNodeId);
		var fields = BX(this.selectFieldNodeId);
		if(!button || !select || !(select.value > 0) || !fields || this.unifiedFieldSlider)
		{
			return;
		}
		if(this.unifiedFieldMenu)
		{
			this.unifiedFieldMenu.close();
			return;
		}
		var generation = this.unifiedGeneration;
		var templateId = select.value;
		var items = [];
		Array.prototype.forEach.call(fields.options, function(option)
		{
			if(!option.value || this.hasUnifiedField(option.value) || this.unifiedPendingFields[option.value])
			{
				return;
			}
			items.push({
				text: BX.util.htmlspecialchars(
					option.text.indexOf(option.value + ' (') === 0
						? option.text.slice(option.value.length + 2, -1) : option.text,
				),
				title: option.value,
				dataset: {testid: 'crm-document-fields-menu-item', placeholder: option.value},
				onclick: function(click, item)
				{
					item.getMenuWindow().close();
					if(generation === this.unifiedGeneration && select.value === templateId)
					{
						this.addUnifiedField(click, null, option.value);
					}
				}.bind(this),
			});
		}.bind(this));
		items.push({
			text: BX.util.htmlspecialchars(this.fieldCodeTitle),
			dataset: {testid: 'crm-document-fields-custom-code'},
			onclick: function(click, item)
			{
				item.getMenuWindow().close();
				if(generation === this.unifiedGeneration && select.value === templateId)
				{
					this.openUnifiedCustomFieldPicker(click);
				}
			}.bind(this),
		});
		var id = 'crm-document-fields-menu-' + BX.util.getRandomString(12);
		this.unifiedFieldMenu = BX.PopupMenu.create({
			id: id,
			bindElement: button,
			className: 'crm-geda-field-menu',
			autoHide: true,
			closeByEsc: true,
			focusTrap: {initialFocus: 'container', restoreFocus: false},
			items: items,
			events: {
				onPopupClose: function()
				{
					this.unifiedFieldMenu = null;
					BX.PopupMenu.destroy(id);
					if(button.isConnected)
					{
						button.focus();
					}
				}.bind(this),
			},
		});
		this.unifiedFieldMenu.show();
	};

	BX.Crm.Activity.CrmGenerateEntityDocumentActivity.openUnifiedCustomFieldPicker = function(event)
	{
		event.preventDefault();
		var picker = BX('crm_geda_field_picker');
		var select = BX(this.selectTemplateNodeId);
		if(!picker || !select || !(select.value > 0) || this.unifiedFieldSlider)
		{
			return;
		}
		var content = picker.cloneNode(true);
		content.removeAttribute('id');
		content.className = 'crm-geda-field-picker-panel';
		content.hidden = false;
		var fieldSelect = content.querySelector('select');
		var fieldCode = content.querySelector('input');
		fieldSelect.remove();
		fieldCode.id = 'crm-document-field-code-' + BX.util.getRandomString(12);
		content.querySelector('label').htmlFor = fieldCode.id;
		fieldCode.value = '';
		var active = true;
		var generation = this.unifiedGeneration;
		var templateId = select.value;
		var url = 'crm-document-field-' + BX.util.getRandomString(12);
		this.unifiedFieldSlider = url;
		BX.SidePanel.Instance.open(url, {
			title: this.addFieldTitle,
			width: 600,
			cacheable: false,
			contentCallback: function(slider)
			{
				return BX.UI.SidePanel.Layout.createContent({
					extensions: ['ui.forms'],
					title: this.addFieldTitle,
					content: function()
					{
						var style = BX.create('link', {attrs: {rel: 'stylesheet', href: this.styleUrl}});
						var wrapper = BX.create('div');
						wrapper.appendChild(style);
						wrapper.appendChild(content);
						return wrapper;
					}.bind(this),
					buttons: function()
					{
						return [
							new BX.UI.Button({
								text: this.addFieldButtonText,
								color: BX.UI.Button.Color.SUCCESS,
								props: {'data-testid': 'crm-document-fields-confirm'},
								onclick: function()
								{
									if(generation !== this.unifiedGeneration || select.value !== templateId)
									{
										slider.close();
										return;
									}
									this.addUnifiedField(
										{preventDefault: function() {}}, slider, fieldCode.value,
										function() { return active; },
									);
								}.bind(this),
							}),
							new BX.UI.CancelButton({onclick: function() { slider.close(); }}),
						];
					}.bind(this),
				});
			}.bind(this),
			events: {
				onClose: function() { active = false; },
				onCloseComplete: function()
				{
					this.unifiedFieldSlider = null;
					var button = BX(this.addNewFieldButtonNodeId);
					if(button && button.isConnected)
					{
						button.focus();
					}
				}.bind(this),
			},
		});
	};

	BX.Crm.Activity.CrmGenerateEntityDocumentActivity.addUnifiedField = function(event, slider, placeholder, isActive)
	{
		event.preventDefault();
		var name = (placeholder === undefined ? BX(this.textFieldNodeId).value : placeholder).trim();
		var templateId = BX(this.selectTemplateNodeId).value;
		var container = BX(this.valuesContainerNodeId);
		if(!name || !(templateId > 0) || !container
			|| this.unifiedPendingFields[name] || this.hasUnifiedField(name))
		{
			return;
		}

		var generation = this.unifiedGeneration;
		var pendingFields = this.unifiedPendingFields;
		pendingFields[name] = true;
		var requestData = {
			site_id: BX.message('SITE_ID'),
			sessid: BX.bitrix_sessid(),
			document_type: this.documentType,
			activity: 'CrmGenerateEntityDocumentActivity',
			entity_type: this.entityType,
			content_type: 'html',
			customer_action: 'getValuePropertyDialog',
			placeholder: name,
			templateId: templateId,
			isRobot: 'y',
		};
		var editorTemplateContext = BX.Reflection.getClass('BX.Bizproc.EditorTemplateContext');
		var isCurrent = function()
		{
			return (!isActive || isActive()) && generation === this.unifiedGeneration
				&& BX(this.valuesContainerNodeId) === container
				&& BX(this.selectTemplateNodeId).value === templateId;
		}.bind(this);
		var fail = function()
		{
			delete pendingFields[name];
			if(isCurrent())
			{
				alert(this.requestErrorMessage);
			}
		}.bind(this);

		BX.ajax({
			url: '/bitrix/tools/bizproc_activity_ajax.php',
			method: 'POST',
			dataType: 'html',
			data: editorTemplateContext ? editorTemplateContext.appendTo(requestData) : requestData,
			onsuccess: function(response)
			{
				delete pendingFields[name];
				if(!isCurrent() || this.hasUnifiedField(name))
				{
					return;
				}
				var node = BX.create('div', {html: response || ''});
				var field = node.querySelector('[data-placeholder]');
				if(!field || field.getAttribute('data-placeholder') !== name)
				{
					fail();
					return;
				}
				this.formatUnifiedFieldLabels(node);
				BX.append(node, container);
				requestAnimationFrame(function()
				{
					if(isCurrent())
					{
						var addButton = BX(this.addNewFieldButtonNodeId);
						if(addButton)
						{
							addButton.scrollIntoView({block: 'nearest', inline: 'nearest'});
						}
					}
				}.bind(this));
				if(slider)
				{
					slider.close();
				}
			}.bind(this),
			onfailure: fail,
		});
	};

	BX.Crm.Activity.CrmGenerateEntityDocumentActivity.getUnifiedTemplateFields = function()
	{
		if(this.unifiedFieldMenu)
		{
			this.unifiedFieldMenu.close();
		}
		this.updateUnifiedFieldsVisibility();
		var templateId = BX(this.selectTemplateNodeId).value;
		var select = BX(this.selectFieldNodeId);
		var requestId = ++this.unifiedTemplateFieldsRequestId;
		var generation = ++this.unifiedGeneration;
		this.unifiedPendingFields = Object.create(null);
		BX.cleanNode(select);
		select.appendChild(BX.create('option', {attrs: {value: ''}, text: ''}));
		if(!(templateId > 0) || !(this.entityTypeId > 0))
		{
			return;
		}
		var isCurrent = function()
		{
			return requestId === this.unifiedTemplateFieldsRequestId
				&& generation === this.unifiedGeneration
				&& BX(this.selectFieldNodeId) === select
				&& BX(this.selectTemplateNodeId).value === templateId;
		}.bind(this);

		Promise.resolve(BX.ajax.runAction('crm.documentgenerator.template.getFields', {
			data: {id: templateId, entityTypeId: this.entityTypeId},
		})).then(function(response)
		{
			if(!isCurrent())
			{
				return;
			}
			var fields = response.data.templateFields;
			Object.keys(fields).forEach(function(placeholder)
			{
				var field = fields[placeholder];
				if(field.type !== 'IMAGE' && field.type !== 'STAMP')
				{
					select.appendChild(BX.create('option', {
						attrs: {value: placeholder},
						text: placeholder + (field.title ? ' (' + field.title + ')' : ''),
					}));
				}
			});
		}).catch(function()
		{
			if(isCurrent())
			{
				alert(this.requestErrorMessage);
			}
		}.bind(this));
	};

})(window);
