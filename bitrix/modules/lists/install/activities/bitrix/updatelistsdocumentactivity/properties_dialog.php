<? if (!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED!==true)die();
/** @var \Bitrix\Bizproc\Activity\PropertiesDialog $dialog */
/** @var \CBPDocumentService $documentService */
$elementId = $dialog->getMap()['ElementId'];
$docType = $dialog->getMap()['DocumentType'];
$renderDiskFileControl = static function(array $fieldName, $fieldValue): string
{
	$values = (
		is_array($fieldValue) && !CBPHelper::isAssociativeArray($fieldValue)
			? $fieldValue
			: [$fieldValue]
	);

	$selectorValue = '';
	$fileValues = [];
	foreach ($values as $value)
	{
		if (is_array($value) && isset($value['VALUE']))
		{
			$value = $value['VALUE'];
		}

		if (!is_scalar($value) || (string)$value === '')
		{
			continue;
		}

		$value = (string)$value;
		if (CBPActivity::isExpression($value) && $selectorValue === '')
		{
			$selectorValue = $value;
		}
		else
		{
			$fileValues[] = $value;
		}
	}

	$field = $fieldName['Field'] ?? $fieldName[1] ?? '';
	$controlId = 'id_' . $field . '_text';
	$controlName = $field . '_text';
	$fileInputs = '';
	foreach ($fileValues as $value)
	{
		$fileInputs .= '<input type="hidden" data-role="bp-disk-file-preserved-value"'
			. ' name="' . htmlspecialcharsbx($field) . '[]"'
			. ' value="' . htmlspecialcharsbx($value) . '">'
		;
	}

	return $fileInputs
		. '<table cellpadding="0" cellspacing="0" border="0" width="100%" style="margin: 2px 0"><tr>'
		. '<td valign="top">'
		. '<textarea rows="1" cols="70" style="width: 100%" id="' . htmlspecialcharsbx($controlId) . '"'
		. ' name="' . htmlspecialcharsbx($controlName) . '" data-role="bp-disk-file-expression">'
		. htmlspecialcharsbx($selectorValue) . '</textarea>'
		. '</td><td valign="top" style="padding-left:4px" width="30">'
		. CBPHelper::renderControlSelectorButton($controlId, 'int')
		. '</td></tr></table>'
	;
};
?>
<?= $javascriptFunctions ?>
<tr>
	<td align="right" width="40%" valign="top">
		<span class="adm-required-field"><?=htmlspecialcharsbx($elementId['Name'])?>:</span>
	</td>
	<td width="60%">
		<?=$dialog->renderFieldControl($elementId, null, true, \Bitrix\Bizproc\FieldType::RENDER_MODE_DESIGNER)?>
	</td>
</tr>
<tr>
	<td align="right" width="40%" valign="top">
		<span class="adm-required-field"><?=htmlspecialcharsbx($docType['Name'])?>:</span>
	</td>
	<td width="60%" id="doctype_container">
		<?=$dialog->renderFieldControl($docType, null, false, \Bitrix\Bizproc\FieldType::RENDER_MODE_DESIGNER)?>
	</td>
</tr>

<tr id="ulda_pd_add_field_container" style="display:none">
	<td colspan="2">
		<a href="#" id="ulda_pd_add_field_btn"><?= GetMessage("BPULDA_PD_ADD_FIELD") ?></a>
		<table width="100%" border="0" cellpadding="2" cellspacing="2" id="ulda_lists_document_fields">
			<?
			$fields = $dialog->getCurrentValue('fields');
			foreach ($fields as $fieldKey => $fieldValue):

				$property = isset($documentFields[$fieldKey]) ? $documentFields[$fieldKey] : null;

				if (!$property)
				{
					continue;
				}
				?>
				<tr data-field="<?=htmlspecialcharsbx($fieldKey)?>">
					<td align="right" width="30%" class="adm-detail-content-cell-l">
						<?if ($property["Required"]):?><span class="adm-required-field"><?endif;?>
							<?=htmlspecialcharsbx($property["Name"])?>:
			<?if ($property["Required"]):?></span><?endif;?>
					</td>
					<td width="60%" class="adm-detail-content-cell-r"><?
						$fieldName = array($dialog->getFormName(), 'fields__'.$fieldKey);
						if (($property['Type'] ?? null) === 'S:DiskFile')
						{
							echo $renderDiskFileControl($fieldName, $fieldValue);
						}
						else
						{
							echo $documentService->GetFieldInputControl(
								$listsDocumentType,
								$property,
								$fieldName,
								$fieldValue,
								true
							);
						}
					?>
					</td>
					<td align="right"><a onclick="BX.remove(BX.findParent(this, {tag: 'tr'})); return false"><?=GetMessage("BPULDA_PD_DELETE")?></a></td>
				</tr>
			<?endforeach;?>
		</table>
	</td>
</tr>
<script>
	BX.ready(function()
	{
		BX.namespace('BX.Bizproc');

		var container = BX('doctype_container');
		var select = container ? container.querySelector('[name="lists_document_type"]') : null;
		var fieldsContainer = BX('ulda_lists_document_fields');
		var addFieldButton = BX('ulda_pd_add_field_btn');
		var addFieldContainer = BX('ulda_pd_add_field_container');

		var fields = <?=\Bitrix\Main\Web\Json::encode($documentFieldsJs)?>;

		if (fields.length)
		{
			BX.show(addFieldContainer, 'table-row');
		}

		BX.bind(select, 'change', function()
			{
				var documentType = this.value;
				BX.cleanNode(fieldsContainer);

				if (!documentType)
				{
					return;
				}

				BX.ajax({
					method: 'POST',
					dataType: 'json',
					url: '/bitrix/tools/bizproc_activity_ajax.php',
					data:  {
						'site_id': BX.message('SITE_ID'),
						'sessid' : BX.bitrix_sessid(),
						'document_type' : <?=Cutil::PhpToJSObject($dialog->getDocumentType())?>,
						'activity': 'UpdateListsDocumentActivity',
						'lists_document_type': documentType,
						'form_name': <?=Cutil::PhpToJSObject($formName)?>
					},
					onsuccess: function(response)
					{
						if (response)
						{
							fields = response.fields;
							BX.show(addFieldContainer, 'table-row');
						}
					}
				});
			}
		);

		BX.bind(addFieldButton, 'click', function(event)
		{
			event.preventDefault();

			if (!fields.length)
			{
				return false;
			}

			var menuId = 'bp-ulda-' + Math.random();

			var menuItems = [];

			fields.forEach(function(field)
			{
				menuItems.push({
					text: field['Name'],
					field: field,
					onclick: function(e, item)
					{
						this.popupWindow.close();
						BWFVCAddCondition(item.field);
					}
				});
			});

			BX.PopupMenu.show(
				menuId,
				this,
				menuItems,
				{
					autoHide: true,
					offsetLeft: (BX.pos(this)['width'] / 2),
					angle: { position: 'top', offset: 0 },
					maxHeight: 500
				}
			);
		});

		var BWFVCChangeFieldType = function(container, field, value)
		{
			BX.showWait();

			if (field['Type'] === 'S:DiskFile')
			{
				BX.cleanNode(container);
				container.appendChild(BWFVCRenderDiskFileControl(field, value || ''));
				BX.closeWait();
				return;
			}

			var data = {
				'document_type': <?=Cutil::PhpToJSObject($dialog->getDocumentType())?>,
				'activity': 'UpdateListsDocumentActivity',
				'lists_document_type': select.value,
				'field_id': field['Id'],
				'field_value': value || '',
				'form_name': '<?= CUtil::JSEscape($formName) ?>',
				'content_type': 'html',
				'sessid': BX.bitrix_sessid()
			};
			var templateContext = BX.Reflection.getClass('BX.Bizproc.EditorTemplateContext');
			data = templateContext ? templateContext.appendTo(data) || data : data;

			BX.ajax.post('/bitrix/tools/bizproc_activity_ajax.php', data, function(v){
					if (v)
					{
						container.innerHTML = v;
						if (typeof BX.Bizproc.Selector !== 'undefined')
						{
							BX.Bizproc.Selector.initSelectors(container);
						}
					}
					BX.closeWait();
				});
		};

		var BWFVCRenderDiskFileControl = function(field, value)
		{
			var controlId = 'id_' + field['FieldName'] + '_text';
			var selectorValue = String(value || '');
			if (!BWFVCIsExpression(selectorValue))
			{
				selectorValue = '';
			}

			var wrapper = document.createElement('div');
			wrapper.innerHTML = '<table cellpadding="0" cellspacing="0" border="0" width="100%" style="margin: 2px 0"><tr>'
				+ '<td valign="top"><textarea rows="1" cols="70" style="width: 100%"'
				+ ' id="' + BX.util.htmlspecialchars(controlId) + '"'
				+ ' name="' + BX.util.htmlspecialchars(field['FieldName']) + '_text"'
				+ ' data-role="bp-disk-file-expression">' + BX.util.htmlspecialchars(selectorValue) + '</textarea></td>'
				+ '<td valign="top" style="padding-left:4px" width="30">'
				+ '<input type="button" value="..." data-role="bp-selector-button"></td></tr></table>'
			;
			BX.bind(
				wrapper.querySelector('[data-role="bp-selector-button"]'),
				'click',
				function()
				{
					BPAShowSelector(controlId, 'int');
				}
			);

			return wrapper.firstChild;
		};

		var BWFVCSyncPreservedDiskFiles = function(textarea)
		{
			var container = BX.findParent(textarea, {tag: 'td'});
			if (!container)
			{
				return;
			}

			var disabled = textarea.value !== textarea.defaultValue;
			var preservedValues = container.querySelectorAll('[data-role="bp-disk-file-preserved-value"]');
			for (var index = 0; index < preservedValues.length; index++)
			{
				preservedValues[index].disabled = disabled;
			}
		};

		BX.bind(fieldsContainer, 'change', function(event)
		{
			var target = event.target || event.srcElement;
			if (target && target.getAttribute('data-role') === 'bp-disk-file-expression')
			{
				BWFVCSyncPreservedDiskFiles(target);
			}
		});

		var form = BX.findParent(fieldsContainer, {tag: 'form'});
		if (form)
		{
			BX.bind(form, 'submit', function()
			{
				var controls = fieldsContainer.querySelectorAll('[data-role="bp-disk-file-expression"]');
				for (var index = 0; index < controls.length; index++)
				{
					BWFVCSyncPreservedDiskFiles(controls[index]);
				}
			});
		}

		var BWFVCIsExpression = function(value)
		{
			value = String(value).trim();

			return /^=/.test(value)
				|| /^\{\{[\s\S]*\}\}$/.test(value)
				|| /^\{=\s*[a-z0-9_]+\s*:\s*[a-z0-9_.]+(\s*>\s*[a-z0-9_:]+(\s*,\s*[a-z0-9_]+)?)?\s*\}$/i.test(value)
			;
		};

		var BWFVCAddCondition = function(field, val)
		{
			if (fieldsContainer.querySelector('[data-field="'+field['Id']+'"]'))
			{
				return;
			}

			var newCell, newRow = fieldsContainer.insertRow(-1);

			newRow.setAttribute('data-field', field['Id']);

			newCell = newRow.insertCell(-1);
			BX.adjust(newCell, {
				style: {textAlign: 'right', width: '30%'},
				attrs: {className: 'adm-detail-content-cell-l'}
			});
			newCell.appendChild(BX.create('span', {
				attrs: {
					className: field['Required'] ? 'adm-required-field' : ''
				},
				text: field['Name']
			}));

			var controlCell = newRow.insertCell(-1);
			BX.adjust(controlCell, {width: 60, className: 'adm-detail-content-cell-r'});
			controlCell.textContent = '...';

			newCell = newRow.insertCell(-1);
			newCell.align="right";

			newCell.appendChild(BX.create('a', {
				text: '<?=GetMessageJs("BPULDA_PD_DELETE")?>',
				events: {
					click: BWFVCDeleteCondition
				}
			}));

			BWFVCChangeFieldType(controlCell, field, val);
		};

		var BWFVCDeleteCondition = function(event)
		{
			event.preventDefault();
			var row = BX.findParent(this, {tag: 'tr'});
			BX.remove(row);
		}
	});
</script>
