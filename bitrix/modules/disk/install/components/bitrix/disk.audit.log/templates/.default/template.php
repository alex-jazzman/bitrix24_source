<?php

use Bitrix\Disk\Internal\Ui\FilesTerminology;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;
use Bitrix\UI\Buttons\Button;
use Bitrix\UI\Buttons\Color;
use Bitrix\UI\Buttons\Icon;
use Bitrix\UI\Toolbar\Facade\Toolbar;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/** @var CMain $APPLICATION */
/** @var CBitrixComponent $component */
/** @var array $arResult */

Extension::load(['disk.audit-log', 'ui.icon-set.disk', 'ui.icon-set.outline', 'clipboard']);
Loc::loadMessages(__FILE__);

$title = FilesTerminology::getMessage('DISK_AUDIT_LOG_TITLE');
$APPLICATION->setTitle($title);

$mountId = 'disk-audit-log-root';
$noticeMountId = 'disk-audit-log-notice';
$auditEnabled = (bool)$arResult['AUDIT_ENABLED'];
$historyAvailable = (bool)$arResult['AUDIT_HISTORY_AVAILABLE'];
$enableAuditLabel = (string)Loc::getMessage('DISK_AUDIT_LOG_ENABLE');
$disableAuditLabel = (string)Loc::getMessage('DISK_AUDIT_LOG_DISABLE');
$runtimeParams = [
	'mountId' => $mountId,
	'noticeMountId' => $noticeMountId,
	'gridId' => $arResult['GRID_ID'],
	'filterId' => $arResult['FILTER_ID'],
	'pageUrl' => $arResult['PAGE_URL'],
	'pageInstanceId' => $arResult['PAGE_INSTANCE_ID'],
	'endpoints' => $arResult['ENDPOINTS'],
	'initialPage' => [
		'state' => $arResult['STATE'],
		'page' => (int)$arResult['CURRENT_PAGE'],
		'pageSize' => (int)$arResult['PAGE_SIZE'],
		'historyAvailable' => $historyAvailable,
	],
	'settingsMenu' => [
		'enabled' => $auditEnabled,
		'labels' => [
			'enable' => $enableAuditLabel,
			'disable' => $disableAuditLabel,
		],
	],
];

$auditRequestId = (int)\Bitrix\Main\Context::getCurrent()->getRequest()->get('auditRequestId');
$showGrid = in_array($arResult['STATE'], ['ok', 'empty'], true)
	|| ($arResult['STATE'] === 'disabled' && $historyAvailable)
;
$renderGrid = $showGrid || $auditRequestId > 0;
$settingsButtonLabel = (string)Loc::getMessage('DISK_AUDIT_LOG_SETTINGS_OPEN');
$toggleAuditLabel = $auditEnabled ? $disableAuditLabel : $enableAuditLabel;
$toggleAuditItem = [
	'title' => $toggleAuditLabel,
	'onClick' => [
		'event' => 'Disk.AuditLog:toggle',
	],
	'dataset' => [
		'testid' => 'disk-audit-log-toggle',
	],
];
if ($auditEnabled)
{
	$toggleAuditItem['design'] = 'alert';
}
$settingsMenuButton = new Button([
	'id' => 'disk-audit-log-settings-menu-button',
	'color' => Color::LIGHT_BORDER,
	'icon' => Icon::DOTS,
	'dataset' => [
		'testid' => 'disk-audit-log-settings-menu-open',
	],
	'systemMenu' => [
		'id' => 'disk-audit-log-settings-menu',
		'items' => [
			$toggleAuditItem,
		],
	],
	'dropdown' => false,
]);
$settingsMenuButton->addAttribute('aria-label', $settingsButtonLabel);
$settingsMenuButton->addAttribute('title', $settingsButtonLabel);
Toolbar::addButton($settingsMenuButton);
if ($showGrid)
{
	Toolbar::addFilter([
		'GRID_ID' => $arResult['GRID_ID'],
		'FILTER_ID' => $arResult['FILTER_ID'],
		'FILTER' => $arResult['FILTER'],
		'FILTER_PRESETS' => $arResult['FILTER_PRESETS'],
		'ENABLE_LIVE_SEARCH' => true,
		'ENABLE_LABEL' => true,
		'RESET_TO_DEFAULT_MODE' => false,
	]);
}
$stateMessageKeys = [
	'disabled' => [
		'DISK_AUDIT_LOG_STATE_DISABLED_TITLE',
		'DISK_AUDIT_LOG_STATE_DISABLED_DESCRIPTION',
	],
	'license_unavailable' => [
		'DISK_AUDIT_LOG_STATE_LICENSE_TITLE',
		'DISK_AUDIT_LOG_STATE_LICENSE_DESCRIPTION',
	],
	'access_denied' => [
		'DISK_AUDIT_LOG_STATE_ACCESS_DENIED_TITLE',
		'DISK_AUDIT_LOG_STATE_ACCESS_DENIED_DESCRIPTION',
	],
	'temporary_error' => [
		'DISK_AUDIT_LOG_STATE_ERROR_TITLE',
		'DISK_AUDIT_LOG_STATE_ERROR_DESCRIPTION',
	],
];
$stateMessage = $stateMessageKeys[$arResult['STATE']] ?? null;
$stateRole = $arResult['STATE'] === 'temporary_error' ? 'alert' : 'status';
$stateModifier = str_replace('_', '-', $arResult['STATE']);
$emptyTitle = $arResult['IS_FILTER_APPLIED']
	? Loc::getMessage('DISK_AUDIT_LOG_FILTERED_EMPTY_TITLE')
	: Loc::getMessage('DISK_AUDIT_LOG_EMPTY_TITLE');
$emptyDescription = $arResult['IS_FILTER_APPLIED']
	? Loc::getMessage('DISK_AUDIT_LOG_FILTERED_EMPTY_DESCRIPTION')
	: Loc::getMessage('DISK_AUDIT_LOG_EMPTY_DESCRIPTION');
$stub
	= '<div class="disk-audit-log__empty"'
	. ' role="status" aria-atomic="true" aria-live="polite"'
	. ' data-audit-request-id="' . $auditRequestId . '"'
	. ' data-audit-page="' . (int)$arResult['CURRENT_PAGE'] . '"'
	. ' data-audit-state="' . htmlspecialcharsbx($arResult['STATE']) . '">'
	. '<div class="disk-audit-log__empty_title">' . htmlspecialcharsbx($emptyTitle) . '</div>'
	. '<div class="disk-audit-log__empty_description">' . htmlspecialcharsbx($emptyDescription) . '</div>'
	. '</div>';
$gridRows = $arResult['ROWS'];
if ($gridRows !== [])
{
	$gridRows[0]['attrs']['data-audit-request-id'] = (string)$auditRequestId;
	$gridRows[0]['attrs']['data-audit-page'] = (string)(int)$arResult['CURRENT_PAGE'];
	$gridRows[0]['attrs']['data-audit-state'] = (string)$arResult['STATE'];
}

// The notice about a disabled journal stands above the work area, like the Disk toolbar.
$this->SetViewTarget('below_pagetitle');
?>
<div class="disk-audit-log__notice-slot" id="<?= htmlspecialcharsbx($noticeMountId) ?>"></div>
<?php
$this->EndViewTarget();
?>
<div
	class="disk-audit-log"
	id="<?= htmlspecialcharsbx($mountId) ?>"
	data-testid="disk-audit-log"
	data-role="disk-audit-log"
	data-grid-id="<?= htmlspecialcharsbx($arResult['GRID_ID']) ?>"
	data-filter-id="<?= htmlspecialcharsbx($arResult['FILTER_ID']) ?>"
	data-page-url="<?= htmlspecialcharsbx($arResult['PAGE_URL']) ?>"
	data-state="<?= htmlspecialcharsbx($arResult['STATE']) ?>"
	aria-label="<?= htmlspecialcharsbx($title) ?>"
	role="region"
>
	<?php if ($stateMessage !== null): ?>
		<div
			class="disk-audit-log__state --<?= htmlspecialcharsbx($stateModifier) ?>"
			aria-atomic="true"
			aria-live="polite"
			role="<?= htmlspecialcharsbx($stateRole) ?>"
		>
			<div class="disk-audit-log__state_title">
				<?= htmlspecialcharsbx(Loc::getMessage($stateMessage[0])) ?>
			</div>
			<div class="disk-audit-log__state_description">
				<?= htmlspecialcharsbx(Loc::getMessage($stateMessage[1])) ?>
			</div>
		</div>
	<?php endif ?>

	<?php if ($renderGrid): ?>
		<div
			class="disk-audit-log__grid"
			data-role="disk-audit-log-grid"
			data-testid="disk-audit-log-grid"
			aria-label="<?= htmlspecialcharsbx($title) ?>"
			role="region"
		>
			<?php
			$APPLICATION->IncludeComponent(
				'bitrix:main.ui.grid',
				'',
				[
					'GRID_ID' => $arResult['GRID_ID'],
					'HEADERS' => $arResult['HEADERS'],
					'DISABLE_HEADERS_TRANSFORM' => true,
					'ROWS' => $gridRows,
					'AJAX_MODE' => 'Y',
					'AJAX_OPTION_JUMP' => 'N',
					'AJAX_OPTION_STYLE' => 'N',
					'AJAX_OPTION_HISTORY' => 'N',
					'ALLOW_COLUMNS_SORT' => true,
					'ALLOW_ROWS_SORT' => false,
					'ALLOW_COLUMNS_RESIZE' => true,
					'ALLOW_HORIZONTAL_SCROLL' => true,
					'ALLOW_SORT' => false,
					'ALLOW_PIN_HEADER' => true,
					'ALLOW_CONTEXT_MENU' => false,
					'SHOW_ACTION_PANEL' => false,
					'SHOW_CHECK_ALL_CHECKBOXES' => false,
					'SHOW_ROW_CHECKBOXES' => false,
					'SHOW_ROW_ACTIONS_MENU' => true,
					'SHOW_GRID_SETTINGS_MENU' => true,
					'SHOW_NAVIGATION_PANEL' => true,
					'SHOW_PAGINATION' => true,
					'SHOW_SELECTED_COUNTER' => false,
					'SHOW_TOTAL_COUNTER' => true,
					'TOTAL_ROWS_COUNT' => $arResult['NAV_OBJECT']->getRecordCount(),
					'SHOW_PAGESIZE' => true,
					'SHOW_MORE_BUTTON' => false,
					'NAV_OBJECT' => $arResult['NAV_OBJECT'],
					'CURRENT_PAGE' => $arResult['CURRENT_PAGE'],
					'NAV_PARAM_NAME' => $arResult['NAV_OBJECT']->getId(),
					'DEFAULT_PAGE_SIZE' => $arResult['PAGE_SIZE'],
					...($gridRows === [] ? ['STUB' => $stub] : []),
				],
				$component,
				['HIDE_ICONS' => 'Y'],
			);
			?>
		</div>
	<?php endif ?>
</div>
<script>
	BX.Runtime.loadExtension('disk.audit-log')
		.then(({ init }) => {
			if (BX.Type.isFunction(init))
			{
				init(<?= Json::encode($runtimeParams) ?>);
			}
		})
		.catch(() => null);
</script>
