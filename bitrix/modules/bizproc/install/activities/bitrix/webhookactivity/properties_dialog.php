<?
if (!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED!==true)die();
/** @var \Bitrix\Bizproc\Activity\PropertiesDialog $dialog */

$map = $dialog->getMap();
?>
<tr>
	<td align="right" width="40%" valign="top"><span class="adm-required-field"><?= GetMessage("BPWHA_PD_TEXT") ?>:</span></td>
	<td width="60%">
		<?=CBPDocument::ShowParameterField("text", 'handler', $arCurrentValues['handler'], Array('rows'=> 7, 'cols' => 50))?>
	</td>
</tr>
<tr>
	<td align="right" width="40%" valign="top"><?= htmlspecialcharsbx($map['Payload']['Name']) ?>:</td>
	<td width="60%">
		<?=CBPDocument::ShowParameterField("text", 'payload', $arCurrentValues['payload'] ?? '', Array('rows'=> 7, 'cols' => 50))?>
	</td>
</tr>
