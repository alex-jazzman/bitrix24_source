<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Bizproc\Activity\PropertiesDialog;
use Bitrix\Main\Application;
use Bitrix\Main\ArgumentException;
use Bitrix\Main\Context;
use Bitrix\Main\Loader;
use Bitrix\Main\Page\Asset;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;
use Bitrix\Main\Localization\Loc;
use Bitrix\Sign\Config\Feature;
use Bitrix\Sign\Service\Container;

if (!Loader::includeModule('sign'))
{
	die();
}

Asset::getInstance()->addJs(getLocalPath('activities/bitrix/signb2edocumentactivity/script.js'));
Asset::getInstance()->addCss(getLocalPath('activities/bitrix/signb2edocumentactivity/style.css'));

/**
 * @var PropertiesDialog $dialog
 */
$templateId = (string)$dialog->getCurrentValue(CBPSignB2EDocumentActivity::PARAM_TEMPLATE_ID);
$isStageOrderEnabled = Feature::instance()->isKedoStageReorderEnabled();
$automationDocumentSigned = (string)(Context::getCurrent()->getRequest()->get('document_signed') ?? '');
Loc::loadMessages(
	Application::getDocumentRoot() . getLocalPath('modules/sign/lib/integration/ui/entityselector/signerslistsprovider.php'),
);
$employeeGroupsTabTitle = Loc::getMessage('SIGN_INTEGRATION_UI_ENTITYSELECTOR_SIGNERSLISTS_TAB') ?? '';

Extension::load([
	'ui.forms',
	'ui.hint',
	'ui.buttons',
	'sign.v2.blank-selector',
]);

/** @var \Bitrix\Bizproc\Activity\PropertiesDialog $dialog */

$isSubscriptionEnabled = (string)$dialog->getCurrentValue(CBPSignB2EDocumentActivity::PARAM_IS_SUBSCRIPTION_ENABLED) === 'Y';
$employeeGroupsValue = (string)$dialog->getCurrentValue(CBPSignB2EDocumentActivity::PARAM_EMPLOYEE_GROUPS);
$employeeGroups = [];
if ($employeeGroupsValue !== '')
{
	try
	{
		$decodedEmployeeGroups = Json::decode($employeeGroupsValue);
	}
	catch (ArgumentException)
	{
		$decodedEmployeeGroups = null;
	}

	if (is_array($decodedEmployeeGroups) && array_is_list($decodedEmployeeGroups))
	{
		$employeeGroups = $decodedEmployeeGroups;
		foreach ($employeeGroups as $employeeGroup)
		{
			if (
				!is_array($employeeGroup)
				|| !is_int($employeeGroup['id'] ?? null)
				|| $employeeGroup['id'] < 1
				|| !is_string($employeeGroup['title'] ?? null)
			)
			{
				$employeeGroups = [];

				break;
			}
		}
	}
}
$availableEmployeeGroupTitles = [];
$employeeGroupIds = array_map(static fn(array $group): int => (int)$group['id'], $employeeGroups);
if ($employeeGroupIds !== [])
{
	$signersListService = Container::instance()->getSignersListService();
	foreach ($signersListService->listByIds($employeeGroupIds) as $employeeGroup)
	{
		if ($signersListService->isRejectedList((int)$employeeGroup->id))
		{
			continue;
		}

		$availableEmployeeGroupTitles[(int)$employeeGroup->id] = $employeeGroup->title;
	}
}
$employeeGroups = array_map(
	static function (array $group) use ($availableEmployeeGroupTitles): array {
		$id = (int)$group['id'];

		return [
			'id' => $id,
			'title' => $availableEmployeeGroupTitles[$id] ?? (string)$group['title'],
			'available' => isset($availableEmployeeGroupTitles[$id]),
		];
	},
	$employeeGroups,
);
?>

<?php foreach ($dialog->getMap() as $fieldId => $field):
	if (($field['Hidden'] ?? false) === true)
	{
		continue;
	}
	$isEditorRowHidden = $isStageOrderEnabled && $fieldId === CBPSignB2EDocumentActivity::PARAM_EDITOR;
	?>
	<?php if ($fieldId === CBPSignB2EDocumentActivity::PARAM_TEMPLATE_ID): ?>
		<div class="bizproc-automation-popup-section">
	<?php endif; ?>
	<div class="bizproc-automation-popup-settings"<?php if ($isEditorRowHidden): ?> hidden<?php endif; ?>>
		<?php if ($fieldId === CBPSignB2EDocumentActivity::PARAM_IS_SUBSCRIPTION_ENABLED): ?>
			<label>
				<input
					type="checkbox"
					value="Y"
					name="<?= CBPSignB2EDocumentActivity::PARAM_IS_SUBSCRIPTION_ENABLED ?>"
					<?php if ($isSubscriptionEnabled) echo 'checked' ?>
				/>
				<?= htmlspecialcharsbx((string)($field['Name'] ?? null)) ?>
			</label>
		<?php else: ?>
			<div class="bizproc-automation-popup-settings-title bizproc-automation-popup-settings-title-top bizproc-automation-popup-settings-title-autocomplete">
				<?= htmlspecialcharsbx((string)($field['Name'] ?? null)) ?>:
				<?php if ($field['Hint'] ?? null): ?>
					<span data-hint="<?= htmlspecialcharsbx((string)($field['Hint'] ?? null)) ?>"></span>
				<?php endif; ?>
			</div>
			<?= $dialog->renderFieldControl($field) ?>
		<?php endif; ?>
	</div>
	<?php if ($fieldId === CBPSignB2EDocumentActivity::PARAM_TEMPLATE_ID): ?>
		<button id="bizproc-automation-popup-btn-create-template" type="button" class="ui-btn ui-btn-light-border"><?=Loc::getMessage('SIGN_ACTIVITIES_SIGN_B2E_DOCUMENT_CREATE_TEMPLATE')?></button>
	<?php endif; ?>
	<?php if ($fieldId === CBPSignB2EDocumentActivity::PARAM_TEMPLATE_ID): ?>
		</div>
	<?php endif; ?>
</div>
<?php endforeach; ?>
<script>
	BX.ready(() => {
		new BX.Sign.SignB2EDocumentActivity({
			select: document.querySelector('select[name="<?= (string)CUtil::JSEscape(CBPSignB2EDocumentActivity::PARAM_TEMPLATE_ID) ?>"]'),
			documentType: <?= (string)Json::encode($dialog->getDocumentType() ?? []) ?>,
			formName: '<?= (string)CUtil::JSEscape($dialog->getFormName()) ?>',
			buttonNode: document.getElementById('bizproc-automation-popup-btn-create-template'),
			templateId:'<?= (string)CUtil::JSEscape($templateId) ?>',
			employeeGroups: <?= Json::encode($employeeGroups) ?>,
			employeeGroupsTabTitle: <?= Json::encode($employeeGroupsTabTitle) ?>,
			automationDocumentSigned: <?= Json::encode($automationDocumentSigned) ?>,
		}).init();
		BX.UI.Hint.init(BX('.bizproc-automation-popup-section'));
	});
</script>
