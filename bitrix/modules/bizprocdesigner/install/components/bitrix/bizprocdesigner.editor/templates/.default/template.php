<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

require_once($_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_before.php');

global $APPLICATION;
$APPLICATION->ShowHead();

use Bitrix\Bizproc\Activity\ActivityDescription;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Page\Asset;
use Bitrix\Main\Web\Json;

/**
 * @var array $arResult
 * @var array $arParams
 * @var CBitrixComponentTemplate $this
 */

$containerId = 'bizprocdesigner-editor-container';

$isLegacyPropertiesDialog = (int)($arResult['IS_LEGACY_PROPERTIES_DIALOG'] ?? 0);

$loadActivityJs = static function (ActivityDescription $activity, string $fileName)
{
	$pathToActivity = $activity->getPathToActivity();
	if (
		$fileName === 'renderer'
		&& mb_strtolower(basename(str_replace('\\', '/', $pathToActivity))) === 'setuptemplateactivity'
	)
	{
		return;
	}

	$path = mb_substr($pathToActivity, mb_strlen($_SERVER['DOCUMENT_ROOT']));
	if (file_exists($pathToActivity . '/' . $fileName . '.js'))
	{
		Asset::getInstance()->addJs($path . '/' . $fileName . '.js');
	}
};

$loadActivityCss = static function (ActivityDescription $activity, string $fileName)
{
	$pathToActivity = $activity->getPathToActivity();
	$path = mb_substr($pathToActivity, mb_strlen($_SERVER['DOCUMENT_ROOT']));
	if (file_exists($pathToActivity . '/' . $fileName . '.css'))
	{
		Asset::getInstance()->addCss($path . '/' . $fileName . '.css');
	}
};

/** @var \Bitrix\Bizproc\Runtime\ActivitySearcher\Activities $allActivities */
$allActivities = $arResult['ALL_NODES'];

Extension::load([
	'bizprocdesigner.editor.chart',
	'ui.design-tokens',
	// style.css of this template takes a color from the air tokens, so the page states that
	// source instead of leaning on whichever extension happens to pull it in.
	'ui.design-tokens.air',
	'ui.fonts.opensans',
	'ui.buttons',
	'ui.icons',
	'popup',
	'main.core',
	'ui.icon-set.actions',
	'ui.icon-set.main',
	'bizproc.automation',
	'main.clipboard',
]);

$messengerConfig = null;
$isNewProjectsOn = \Bitrix\Main\Config\Option::get('socialnetwork', 'new_projects', 'N') === 'Y';
if ($isNewProjectsOn && \Bitrix\Main\Loader::includeModule('im'))
{
	Extension::load(['im.v2.lib.opener']);
	$messengerConfig = \Bitrix\Im\V2\Service\Locator::getMessenger()->getApplication()->getConfig();
}

if ($isLegacyPropertiesDialog)
{
	CUtil::InitJSCore(['window', 'ajax', 'bp_selector', 'clipboard', 'marketplace', 'bp_field_type']);

	Extension::load([
		'ui.hint',
		'bizproc.globals',
		'main.popup',
	]);

	Asset::getInstance()->addJs('/bitrix/js/main/utils.js');
	Asset::getInstance()->addJs('/bitrix/js/main/popup_menu.js');
	Asset::getInstance()->addJs('/bitrix/js/main/admin_tools.js');
	Asset::getInstance()->addJs('/bitrix/js/main/public_tools.js');
	Asset::getInstance()->addJs('/bitrix/js/bizproc/bizproc.js');

	/** @var ActivityDescription $description */
	foreach ($arResult['ALL_NODES'] as $activityId => $description)
	{
		$loadActivityJs($description, $activityId);
	}
}

/** @var ActivityDescription $description */
foreach ($allActivities as $description)
{
	$loadActivityJs($description, 'renderer');
	$loadActivityCss($description, 'renderer');
}

/** @var \Bitrix\Bizproc\Runtime\ActivitySearcher\Activities $nodeActions */
$nodeActions = $arResult['NODE_ACTIONS'] ?? [];

// Node actions are absent from the list above, and a custom control of a node action is drawn by the
// renderer of its own activity — so the renderers of node actions are loaded separately here.
/** @var ActivityDescription $description */
foreach ($nodeActions as $description)
{
	$loadActivityJs($description, 'renderer');
	$loadActivityCss($description, 'renderer');
}

?>

<div
	data-id="<?= $containerId ?>-wrapper"
	class="<?= $containerId ?>-wrapper"
	data-read-only="<?= (int)(($arResult['mode'] ?? 'edit') === 'view') ?>"
>
	<div data-id="<?= $containerId ?>" id="<?= $containerId ?>">
		<div id="bizprocdesigner-editor"></div>
	</div>
</div>
<body>
<script>
<?php if ($isLegacyPropertiesDialog): ?>
	BPDesignerUseJson = true;
	arAllActivities = <?= Json::encode($allActivities) ?>;
	arWorkflowTemplate = {};
	arAllId = {};
	rootActivity = CreateActivity('NodeWorkflowActivity');
	workflowTemplateName = '';
	workflowTemplateDescription = '';
	workflowTemplateAutostart = 0;
<?php endif; ?>

	(() => {
		BX.message(<?= Json::encode(Loc::loadLanguageFile(__FILE__)) ?>);
<?php if ($messengerConfig !== null): ?>
		BX.Messenger.v2.Application.Core.setApplicationData(<?= Json::encode($messengerConfig) ?>);
<?php endif; ?>
		const { App } = BX.Bizprocdesigner.Editor;
		const rootProps = {
			initTemplateId: <?= Json::encode($arResult['templateId'] ?? null) ?>,
			initDocumentType: <?= Json::encode($arResult['documentType'] ?? null) ?>,
			initStartTrigger: <?= Json::encode($arResult['startTrigger'] ?? null) ?>,
			initCanPublish: <?= Json::encode((bool)($arResult['canPublish'] ?? false)) ?>,
			initCopilotOptions: <?= Json::encode($arResult['initCopilotOptions'] ?? null) ?>,
			initHotkeys: <?= Json::encode($arResult['initHotkeys'] ?? null) ?>,
			initNoteId: <?= Json::encode($arResult['noteId'] ?? null) ?>,
			initMode: <?= Json::encode($arResult['mode'] ?? 'edit') ?>,
		};

		App.mount('bizprocdesigner-editor', rootProps);
	})();
</script>
</body>
