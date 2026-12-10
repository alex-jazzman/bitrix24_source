<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Bizproc\Activity\PropertiesDialog;
use Bitrix\Bizproc\FieldType;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;

/** @var PropertiesDialog $dialog */

Extension::load(['bizproc.task-node-activity']);

/**
 * The map is declared from the mandatory setting to the additional one, so the order of the form is the
 * order of the map (AC-006); the caption splits the two groups apart.
 */
$firstAdditionalFieldId = 'DelegationType';

/**
 * Structured properties are edited by a constructor of the `bizproc.task-node-activity` extension: the
 * property gets a container here, and the application mounted into it owns the hidden input the property
 * is saved through - the way the blocks of SetupTemplateActivity are edited.
 */
$editorContainerIds = [];

/**
 * The recipients of the overdue action are an ordinary USER field of the form: the server renders the
 * standard control of the executors into a hidden holder and the application adopts the rendered node.
 * The holder stays inside the table of the panel, otherwise the panel does not style the control.
 */
$overdueActionFieldId = 'OverdueAction';
$controlIds = ['overdueRecipients' => 'bizprocTaskNodeControlOverdueActionUsers'];

foreach ($dialog->getMap() as $fieldId => $field):
	$fieldName = (string)($field['FieldName'] ?? $fieldId);
	?>
	<?php if ($fieldId === $firstAdditionalFieldId): ?>
	<tr data-testid="bizproc-task-node-additional-caption">
		<td colspan="2"><br><b><?= htmlspecialcharsbx(Loc::getMessage('BIZPROC_TASK_NODE_PD_ADDITIONAL') ?? '') ?></b><br><br></td>
	</tr>
	<?php endif; ?>

	<?php if (($field['Type'] ?? null) === FieldType::CUSTOM): ?>
	<?php $editorContainerIds[$fieldName] = 'bizprocTaskNodeEditor' . $fieldName; ?>
	<tr data-testid="bizproc-task-node-row-<?= htmlspecialcharsbx($fieldName) ?>">
		<?php /* No width of its own: the settings panel lays the row out as a flex column and pads the
			cell, so a cell asked for the full width of the row would carry that padding outside it and
			the form would clip the right edge of the constructor. */ ?>
		<td colspan="2">
			<div
				id="<?= htmlspecialcharsbx($editorContainerIds[$fieldName]) ?>"
				data-testid="bizproc-task-node-editor-<?= htmlspecialcharsbx($fieldName) ?>"
			></div>
			<?php if ($fieldId === $overdueActionFieldId): ?>
			<div id="<?= htmlspecialcharsbx($controlIds['overdueRecipients']) ?>" style="display:none"><?=
				$dialog->renderFieldControl(
					CBPTaskNode::getOverdueRecipientsField(),
					CBPTaskNode::getOverdueRecipientsValue($dialog),
					true,
					FieldType::RENDER_MODE_DESIGNER
				) ?></div>
			<?php endif; ?>
		</td>
	</tr>
	<?php else: ?>
	<?php /* The name of the property is the label of the control the standard render puts into the cell
		beside it: `Bitrix\Bizproc\BaseType\Base::generateControlId()` builds the id out of the name of the
		field. Every type of this map renders one control per property - the multiple USER of the executors
		included (`Bitrix\Bizproc\BaseType\User::renderControlMultiple()`), so there is no index in the id. */ ?>
	<?php $controlId = 'id_' . $fieldName; ?>
	<tr data-testid="bizproc-task-node-row-<?= htmlspecialcharsbx($fieldName) ?>">
		<td align="right" width="40%" valign="top"><label for="<?= htmlspecialcharsbx($controlId) ?>"><?= htmlspecialcharsbx((string)($field['Name'] ?? '')) ?>:</label></td>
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
	<?php endif; ?>
<?php endforeach; ?>

<script>
	BX.ready(() => {
		const activity = new BX.Bizproc.TaskNodeActivity({
			currentValues: <?= Json::encode($dialog->getCurrentValues()) ?>,
			domElementIds: <?= Json::encode($editorContainerIds) ?>,
			controlIds: <?= Json::encode($controlIds) ?>,
			runtimeData: <?= Json::encode($dialog->getRuntimeData()) ?>,
		});
		activity.init();
	});
</script>
