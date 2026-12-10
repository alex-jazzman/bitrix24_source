<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/** @var \Bitrix\Bizproc\Activity\PropertiesDialog $dialog */

foreach ($dialog->getMap() as $field):
	if (!empty($field['Hidden'])):
		continue;
	endif;
	?>
	<tr>
		<td align="right" width="40%" class="adm-detail-content-cell-l">
			<?= htmlspecialcharsbx($field['Name']) ?>
		</td>
		<td width="60%" class="adm-detail-content-cell-r">
			<?= $dialog->renderFieldControl($field) ?>
		</td>
	</tr>
	<?php
endforeach;
?>
<tr style="display: none;">
	<td colspan="2">
		<?php
		// The part of the binding no identifier of the selector can carry travels with the form and comes
		// back into the value, so that a binding which is not empty is never saved empty. The settings panel
		// of the designer renders this very field out of the properties map; here it is written by hand,
		// because the map is not what builds this form.
		?>
		<input
			type="hidden"
			name="<?= htmlspecialcharsbx(CBPEmployeeDismissalTrigger::CARRIED_CODES_FIELD_NAME) ?>"
			value="<?= htmlspecialcharsbx(CBPEmployeeDismissalTrigger::getCarriedCodesFieldValue($dialog)) ?>"
		>
	</td>
</tr>
