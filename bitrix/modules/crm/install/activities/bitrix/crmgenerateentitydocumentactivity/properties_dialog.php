<? if (!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED!==true)die();
/** @var \Bitrix\Bizproc\Activity\PropertiesDialog $dialog */

\Bitrix\Main\Page\Asset::getInstance()->addJs(getLocalPath('activities/bitrix/crmgenerateentitydocumentactivity/script.js'));
$map = $dialog->getMap();
$requisitesMap = $map['MyCompanyId']['FullMap'];
$isUnifiedEditor = ($_POST['options']['isUnifiedEditor'] ?? '') === 'Y';
if ($isUnifiedEditor)
{
	\Bitrix\Main\UI\Extension::load(['ui.sidepanel.layout', 'ui.icon-set.main', 'ui.icon-set.outline', 'main.popup', 'ui.hint']);
	\Bitrix\Main\Page\Asset::getInstance()->addCss(
		getLocalPath('activities/bitrix/crmgenerateentitydocumentactivity/style.css'),
	);
}
$templateFields = is_array($map['Values']['TemplateFields'] ?? null) ? $map['Values']['TemplateFields'] : [];
$values = $dialog->getCurrentValue('values');
$values = is_array($values) ? $values : [];
foreach ($map as $fieldId => $field)
{
	if($fieldId == 'Values')
	{
		continue;
	}
	?>
	<tr>
		<td align="right" width="40%"><?=htmlspecialcharsbx($field['Name'])?>:</td>
		<td width="60%">
			<?
			$filedType = $dialog->getFieldTypeObject($field);
			if(!$filedType)
			{
				continue;
			}

			echo $filedType->renderControl(array(
				'Form' => $dialog->getFormName(),
				'Field' => $field['FieldName']
			), $dialog->getCurrentValue($field['FieldName']), true, 0);
			?>
		</td>
	</tr>
<?}?>
<?php
$providerClassName = \CBPCrmGenerateEntityDocumentActivity::getDataProviderByEntityTypeId(\CCrmOwnerType::ResolveID($dialog->getDocumentType()[2]));
?>
<?php if (!$isUnifiedEditor): ?>
<tr>
	<td colspan="2" align="center" width="100%" style="text-align: center;"><h3><?=GetMessage('BPGEDA_PROP_DIALOG_TEMPLATE_FIELDS');?></h3></td>
</tr>
<tr id="add_new_field_tr" class="bp-geda-fields-tr">
	<td align="right" width="40%"><?=GetMessage('BPGEDA_PROP_DIALOG_ADD_FIELD');?>:</td>
	<td>
		<select id="add_new_field_select">
			<option value=""></option>
			<?php
			if(isset($map['Values']['TemplateFields']) && is_array($map['Values']['TemplateFields']))
			{
				foreach($map['Values']['TemplateFields'] as $placeholder => $field)
				{
					?>
					<option value="<?=$placeholder;?>"><?echo $placeholder;
					if($field['title'])
					{
						echo ' ('.$field['title'].')';
					}?></option>
					<?php
				}
			}
			?>
		</select>
		<input id="add_new_field_text" autocomplete="off" />
		<button id="add_new_field_button"><?=GetMessage('BPGEDA_PROP_DIALOG_ADD');?></button>
	</td>
</tr>
<?php
if(is_array($values))
{
	foreach($values as $name => $value)
	{
		?>
			<tr class="bp-geda-fields-tr">
				<?=\CBPCrmGenerateEntityDocumentActivity::renderValuePropertyDialog(false, $providerClassName, $name, $templateFields[$name] ?? [], $value);?>
			</tr>
		<?php }
}
?>
<?php endif; ?>
<?php
if($isUnifiedEditor)
{
	?>
	<tr>
		<td colspan="2" class="crm-geda-fields-cell">
			<div id="crm_geda_values_container" data-testid="crm-document-fields">
				<h3><?=GetMessage('BPGEDA_PROP_DIALOG_TEMPLATE_FIELDS')?></h3>
				<div class="crm-geda-fields-selector" id="crm_geda_field_picker" hidden>
					<label for="crm_geda_field_select"><?=GetMessage('BPGEDA_PROP_DIALOG_ADD_FIELD')?></label>
					<select id="crm_geda_field_select" data-testid="crm-document-fields-select" class="bizproc-automation-popup-settings-dropdown">
						<option value=""></option>
						<?php foreach ($templateFields as $placeholder => $field): ?>
							<?php if (in_array($field['type'] ?? '', ['IMAGE', 'STAMP'], true)) { continue; } ?>
							<option value="<?=htmlspecialcharsbx($placeholder)?>"><?=htmlspecialcharsbx(
								$placeholder . (!empty($field['title']) ? ' (' . $field['title'] . ')' : '')
							)?></option>
						<?php endforeach; ?>
					</select>
					<div class="crm-geda-fields-add">
						<input id="crm_geda_field_text" data-testid="crm-document-fields-code" class="bizproc-automation-popup-input" autocomplete="off"
							aria-label="<?=GetMessage('BPGEDA_PROP_DIALOG_CODE_ARIA')?>">

					</div>
				</div>
				<div id="crm_geda_selected_values" data-testid="crm-document-fields-values">
					<?php
					foreach ($values as $name => $value)
					{
						if (!array_key_exists($name, $templateFields))
						{
							if (!is_scalar($value))
							{
								continue;
							}
							?>
							<div class="bizproc-automation-popup-settings" data-testid="crm-document-fields-row" data-placeholder="<?=htmlspecialcharsbx($name)?>">
								<span class="bizproc-automation-popup-settings-title"><?=htmlspecialcharsbx($name)?></span>
								<div>
									<input class="bizproc-automation-popup-input" data-role="inline-selector-target" data-testid="crm-document-fields-value"
										name="Values[<?=htmlspecialcharsbx($name)?>]" autocomplete="off" type="text"
									aria-label="<?=htmlspecialcharsbx($name)?>"
										value="<?=htmlspecialcharsbx((string)$value)?>">
								</div>
								<a class="bizproc-automation-popup-settings-delete bizproc-automation-popup-settings-link"
									data-testid="crm-document-fields-remove" href="#"><?=GetMessage('CRM_GEDA_NAME_DELETE')?></a>
							</div>
							<?php
							continue;
						}
						$field = $templateFields[$name];
						if ($value === '')
						{
							unset($field['chain']);
						}
						echo \CBPCrmGenerateEntityDocumentActivity::renderValuePropertyDialog(
							true,
							$providerClassName,
							$name,
							$field,
							$value,
						);
					}
					?>
				</div>
				<button type="button" id="crm_geda_field_add" data-testid="crm-document-fields-add"
					class="crm-geda-add-field-button"><span class="ui-icon-set --plus-l crm-geda-add-field-icon" aria-hidden="true"></span>
					<?=GetMessage('BPGEDA_PROP_DIALOG_ADD_FIELD')?></button>
			</div>
		</td>
	</tr>
	<?php
}
?>
<script>
	BX.ready(function()
	{
		BX.Crm.Activity.CrmGenerateEntityDocumentActivity.init({
			documentType: <?=Cutil::PhpToJSObject($dialog->getDocumentType())?>,
			entityType: '<?=$dialog->getDocumentType()[2];?>',
			entityTypeId: '<?=intval(\CCrmOwnerType::ResolveID($dialog->getDocumentType()[2]));?>',
			requisitesMap: <?=CUtil::PhpToJSObject($requisitesMap);?>,
            selectMyCompanyNodeId: 'id_my_company_id',
			selectMyCompanyRequisiteNodeId: 'id_my_company_requisite_id',
            selectMyCompanyBankDetailNodeId: 'id_my_company_bank_detail_id',
			selectTemplateNodeId: 'id_template_id',
			<?php if ($isUnifiedEditor): ?>
			isUnifiedEditor: true,
			styleUrl: <?=CUtil::PhpToJSObject(
				CUtil::GetAdditionalFileURL(getLocalPath('activities/bitrix/crmgenerateentitydocumentactivity/style.css')),
			)?>,
			valuesContainerNodeId: 'crm_geda_selected_values',
			selectFieldNodeId: 'crm_geda_field_select',
			textFieldNodeId: 'crm_geda_field_text',
			addNewFieldButtonNodeId: 'crm_geda_field_add',
			openFieldInfoUrlClassName: 'bp-geda-fields-link',
			addFieldTitle: <?=CUtil::PhpToJSObject(GetMessage('BPGEDA_PROP_DIALOG_ADD_FIELD'))?>,
			fieldCodeTitle: <?=CUtil::PhpToJSObject(GetMessage('BPGEDA_PROP_DIALOG_CODE_ARIA'))?>,
			addFieldButtonText: <?=CUtil::PhpToJSObject(GetMessage('BPGEDA_PROP_DIALOG_ADD'))?>,
			requestErrorMessage: <?=CUtil::PhpToJSObject(GetMessage('BPGEDA_PROP_DIALOG_REQUEST_ERROR'))?>,
			<?php endif; ?>
			<?php if (!$isUnifiedEditor): ?>
			selectFieldNodeId: 'add_new_field_select',
			textFieldNodeId: 'add_new_field_text',
			deleteRowClassName: 'bp-geda-delete-row',
			openFieldInfoUrlClassName: 'bp-geda-fields-link',
			addNewFieldButtonNodeId: 'add_new_field_button',
			fieldTableRowClassName: 'bp-geda-fields-tr',
			<?php endif; ?>
		});
	});
</script>
