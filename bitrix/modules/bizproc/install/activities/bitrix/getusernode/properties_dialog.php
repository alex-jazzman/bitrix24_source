<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Bizproc\Activity\PropertiesDialog;
use Bitrix\Bizproc\FieldType;

/** @var PropertiesDialog $dialog */

/**
 * The branch is chosen slot by slot and not by marks in one list: the order of the rows is the order of
 * the walk. The number of slots is known at the render ({@see CBPGetUserNode::getBranchSlots()}), so the
 * panel is drawn by the server alone and the dialog loads no extension of its own.
 */
$branchFieldId = 'StructureBranch';

$renderHint = static fn(string $description): string => $description === ''
	? ''
	: sprintf('<br/><span class="bizproc-field-description">%s</span>', htmlspecialcharsbx($description))
;

foreach ($dialog->getMap() as $fieldId => $field):
	$description = trim((string)($field['Description'] ?? ''));
	if ($fieldId === $branchFieldId):
		foreach (CBPGetUserNode::getBranchSlots($dialog) as $slot):
			$slotType = $dialog->getFieldTypeObject($slot);
			if (!$slotType)
			{
				continue;
			}

			$controlId = 'id_' . $slot['FieldName'] . '__n' . $slot['Index'] . '_';
			?>
	<tr data-testid="bizproc-get-user-node-row-<?= htmlspecialcharsbx($slot['FieldName']) ?>-<?= (int)$slot['Index'] ?>">
		<td align="right" width="40%" valign="top">
			<label for="<?= htmlspecialcharsbx($controlId) ?>"><?= htmlspecialcharsbx((string)$slot['Name']) ?>:</label>
			<?php /* The hint is of the property and not of the slot, so it is told once, by the first row. */ ?>
			<?= $renderHint($slot['Index'] === 0 ? $description : '') ?>
		</td>
		<td width="60%"><?= $slotType->renderControl(
			['Form' => $dialog->getFormName(), 'Field' => $slot['FieldName'], 'Index' => $slot['Index']],
			$slot['Value'],
			false,
			FieldType::RENDER_MODE_DESIGNER
		) ?></td>
	</tr>
			<?php
		endforeach;
	else:
		$fieldName = (string)($field['FieldName'] ?? $fieldId);
		$controlId = 'id_' . $fieldName;
		?>
	<tr data-testid="bizproc-get-user-node-row-<?= htmlspecialcharsbx($fieldName) ?>">
		<td align="right" width="40%" valign="top">
			<label for="<?= htmlspecialcharsbx($controlId) ?>"><?= htmlspecialcharsbx((string)($field['Name'] ?? '')) ?>:</label>
			<?= $renderHint($description) ?>
		</td>
		<td width="60%">
			<?php /* Whether a value of the process may stand here is the map's to say; a property that
				declares nothing is offered the substitution, as every property was before. */ ?>
			<?= $dialog->renderFieldControl(
				$field,
				null,
				CBPHelper::getBool($field['AllowSelection'] ?? true),
				FieldType::RENDER_MODE_DESIGNER
			) ?>
		</td>
	</tr>
		<?php
	endif;
endforeach;
