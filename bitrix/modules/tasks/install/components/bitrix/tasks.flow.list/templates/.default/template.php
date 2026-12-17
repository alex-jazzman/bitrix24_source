<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/** @var $APPLICATION CMain */
/** @var array $arResult */
/** @var array $arParams */
/** @var CBitrixComponent $component */

use Bitrix\Main\HttpApplication;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;
use Bitrix\Main\Web\Uri;
use Bitrix\Tasks\Flow\Integration\AI\FlowCopilotFeature;
use Bitrix\Tasks\Helper\RestrictionUrl;

$bodyClass = $APPLICATION->GetPageProperty('BodyClass');
$APPLICATION->SetPageProperty('BodyClass', ($bodyClass? $bodyClass.' ' : '').'tasks-pagetitle-view');

Extension::load([
	'tasks.flow.edit-form',
	'tasks.flow.view-form',
	'tasks.flow.team-popup',
	'tasks.flow.task-queue',
	'pull.queuemanager',
	'ui.alerts',
	'ui.icon-set.main',
	'ui.info-helper',
	'tasks.clue',
	'ui.hint',
	'ui.manual',
	'ui.counter',
	'ui.notification',
	'ui.a11y',
]);

if (FlowCopilotFeature::isOn())
{
	Extension::load([
		'tasks.flow.copilot-advice',
		'ai.copilot-chat.ui',
	]);
}

$isV2Form = \Bitrix\Tasks\V2\FormV2Feature::isOn();
Extension::load([
	'tasks.v2.application.task-card',
]);

/** intranet-settings-support */
if (($arResult['isToolAvailable'] ?? null) === false)
{
	$APPLICATION->IncludeComponent("bitrix:tasks.error", "limit", [
		'LIMIT_CODE' => RestrictionUrl::TASK_LIMIT_FLOWS_OFF_SLIDER_URL,
		'SOURCE' => 'flow_list',
	]);

	return;
}

$messages = Loc::loadLanguageFile(__FILE__);

if (!$arResult['isGridRequest'])
{
	require_once __DIR__.'/header.php';
}

// The grid prints its stub row whenever STUB is set, so a non-empty page gets none.
$stub = (count($arResult['rows']) > 0 ? null : $arResult['stub']);

if (!$arResult['isGridRequest'])
{
	?>
	<div
		class="tasks-flow__list-region"
		role="region"
		tabindex="-1"
		aria-labelledby="tasks-flow-list-title"
		data-testid="tasks-flow-list-region"
	>
		<h1 class="tasks-flow__visually-hidden" id="tasks-flow-list-title"><?= htmlspecialcharsbx($arResult['title']) ?></h1>
		<?php
		// Outside the grid container, so a redraw keeps it. The grid script fills it on a failed read with the
		// same alert of ui.alerts, and empties it back: an empty host draws nothing.
		$loadError = empty($arResult['errors']) ? '' : (string)Loc::getMessage('TASKS_FLOW_LIST_LOAD_ERROR');
		$loadErrorAlert = $loadError === ''
			? ''
			: '<div class="ui-alert ui-alert-danger"><span class="ui-alert-message">'
				. htmlspecialcharsbx($loadError)
				. '</span></div>';
		?>
		<div
			class="tasks-flow__list-error"
			role="alert"
			data-testid="tasks-flow-list-error"
		><?= $loadErrorAlert ?></div>
		<div class="tasks-flow__list-limit-status"></div>
	<?php
}

$APPLICATION->IncludeComponent(
	'bitrix:main.ui.grid',
	'',
	[
		'GRID_ID' => $arResult['gridId'],
		'COLUMNS' => $arResult['columns'],
		'ROWS' => $arResult['rows'],
		'NAV_OBJECT' => $arResult['navigation'],
		'TOTAL_ROWS_COUNT' => $arResult['totalRowsCount'],
		'CURRENT_PAGE' =>  $arResult['currentPage'],
		'STUB' => $stub,
		'AJAX_MODE' => 'Y',
		'AJAX_OPTION_JUMP' => 'N',
		'AJAX_OPTION_HISTORY' => 'N',
		'SHOW_NAVIGATION_PANEL' => true,
		'ALLOW_PIN_HEADER' => true,
		'SHOW_ROW_CHECKBOXES' => false,
		'SHOW_SELECTED_COUNTER' => false,
		'SHOW_PAGESIZE' => true,
		'PAGE_SIZES' => $arResult['pageSizes'],
		'ALLOW_COLUMNS_SORT' => false,
	],
	$component,
	['HIDE_ICONS' => true]
);

$uri = new Uri(HttpApplication::getInstance()->getContext()->getRequest()->getRequestUri());
$currentUrl = $uri->getUri();

?>

<script type="text/javascript">
	BX.ready(() => {
		BX.message(<?= Json::encode($messages) ?>);

		BX.Tasks.Flow.Grid = new BX.Tasks.Flow.Grid({
			gridId: '<?= $arResult['gridId'] ?>',
			currentUserId: '<?= $arResult['currentUserId'] ?>',
			currentUrl: '<?= CUtil::JSEscape($currentUrl) ?>',
			isAhaShownOnMyTasksColumn: <?= $arResult['isAhaShownOnMyTasksColumn'] === true ? 'true' : 'false' ?>,
			isAhaShownCopilotAdvice: <?= $arResult['isAhaShownCopilotAdvice'] === true ? 'true' : 'false' ?>,
			isFeatureTrialable: <?= $arResult['isFeatureTrialable'] === true ? 'true' : 'false' ?>,
			flowLimitCode: '<?= \Bitrix\Tasks\Flow\FlowFeature::LIMIT_CODE ?>',
		});

		new BX.Tasks.Flow.Filter({
			filterId: '<?= $arResult['filterId'] ?>',
		});

		const isV2Form = <?= $isV2Form ? 'true' : 'false' ?>;

		const loadedExtensions = ['tasks.v2.application.task-card'];
		if (isV2Form)
		{
			loadedExtensions.push('tasks.v2.application.task-compact-card');
			loadedExtensions.push('tasks.v2.application.task-full-card');
		}

		top.BX.Runtime.loadExtension(loadedExtensions);
	});
</script>

<?php

if (!$arResult['isGridRequest'])
{
	?></div><?php
}
