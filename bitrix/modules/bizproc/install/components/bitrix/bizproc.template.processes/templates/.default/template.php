<?php

use Bitrix\Bizproc\Internal\Grid\WorkflowTemplates\StartPointCellRenderer;
use Bitrix\Bizproc\Public\Provider\WorkflowTemplate\TemplateJournalProvider;
use Bitrix\Bizproc\Public\Service\Analytics\EditorLink;
use Bitrix\Bizproc\Public\Service\Analytics\EntryPoint;
use Bitrix\Main\Context;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\Page\Asset;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\UI\PageNavigation;
use Bitrix\Main\Web\Json;
use Bitrix\UI\Format\BBCode\Converter;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/**
 * @var array $arParams
 * @var array $arResult
 * @var CMain $APPLICATION
 * @var CBitrixComponent $component
 * @var CBitrixComponentTemplate $this
 */

Extension::load([
	'tooltip',
	'ui',
	'ui.alerts',
	'ui.buttons',
	'ui.buttons.icons',
	'ui.icons',
	'ui.dialogs.messagebox',
	'ui.design-tokens',
	'ui.design-tokens.air',
	'ui.system.label',
	'ui.system.alert',
	'ui.system.skeleton',
	'ui.system.checkbox',
	'ui.notification',
	'main.popup',
	'bizproc.router',
]);

Asset::getInstance()->addJs('/bitrix/js/bizproc/tools.js');

$templates = $arResult['viewData']['gridData'] ?? [];

$gridRows = [];

function createUserCell(array $data): string
{
	if (empty($data))
	{
		return '';
	}

	$html = <<< HTML
		<div class="bizproc-template-processes-grid-username-wrapper">
			<a class="bizproc-template-processes-grid-username">
				<span class="ui-icon ui-icon-common-user bizproc-template-processes-grid-avatar %s">
					<i %s></i>
				</span>
				<span bx-tooltip-user-id="%s" class="bizproc-template-processes-grid-username-inner">
					%s
				</span>
			</a>
		</div>
	HTML;

	return sprintf(
		$html,
		htmlspecialcharsbx($data['visible']),
		$data['style'],
		htmlspecialcharsbx($data['userId']),
		htmlspecialcharsbx($data['fullName'])
	);
}

function createNameCell(array $data): string
{
	// toPlainText() does not escape, unlike toHtml()
	$descriptionHtml = !empty($data['description'])
		? sprintf(
			'<div class="%s">%s</div>',
			'bizproc-template-processes-grid-description',
			htmlspecialcharsbx(Converter::toPlainText((string)$data['description']))
		)
		: null;

	$trackingHtml = !empty($data['trackingLabel'])
		? sprintf(
			'<span class="%1$s" data-testid="%1$s">%2$s</span>',
			'bizproc-template-processes-grid-tracking',
			$data['trackingLabel']
		)
		: null;

	$html = <<< HTML
		<div class="bizproc-template-processes-grid-document-name-wrapper">
			<div class="bizproc-template-processes-grid-document-title">
				<a class="ui-btn-link ui-typography-text-lg ui-typography-text-bold" href="%s" target="_blank">
					%s
				</a>
				%s
			</div>
			%s
		</div>
	HTML;

	return sprintf(
		$html,
		htmlspecialcharsbx(EditorLink::url(EntryPoint::Templates, ['ID' => $data['templateId']])),
		htmlspecialcharsbx($data['name']),
		$trackingHtml,
		$descriptionHtml
	);
}

/**
 * The state of the publication as one line of text. Escaped here, where the text reaches the markup: the
 * helper of the grid answers with the phrase as it is, and keeping the escaping in another module would
 * keep the contract on a word of honour.
 */
function createStatusCell(string $status): string
{
	return sprintf(
		'<span class="%1$s" data-testid="%1$s">%2$s</span>',
		'bizproc-template-processes-grid-status',
		htmlspecialcharsbx($status)
	);
}

// The cell goes out in its loading state: the values arrive from the getTemplatesActivity action, which the
// client asks once for all the cells of the rendering.
function createActivityCell(int $templateId): string
{
	$html = <<< HTML
		<div
			class="bizproc-template-processes-activity"
			data-testid="bizproc-template-processes-activity"
			data-template-id="%s"
			aria-busy="true"
		>
			<div class="bizproc-template-processes-activity__line" data-role="running">
				<span class="bizproc-template-processes-activity__skeleton" aria-hidden="true"></span>
			</div>
			<div class="bizproc-template-processes-activity__line" data-role="started">
				<span class="bizproc-template-processes-activity__skeleton" aria-hidden="true"></span>
			</div>
		</div>
	HTML;

	return sprintf($html, htmlspecialcharsbx((string)$templateId));
}

// The cells of the state and of the forgotten processes go out in their loading state as well: their values
// come in the same answer of the getTemplatesActivity action as the ones of the activity.
function createHealthCell(string $kind, int $templateId): string
{
	$html = <<< HTML
		<div
			class="%1\$s"
			data-testid="%1\$s"
			data-template-id="%2\$s"
			aria-busy="true"
		>
			<div class="%1\$s__value" data-role="value">
				<span class="%1\$s__skeleton" aria-hidden="true"></span>
			</div>
		</div>
	HTML;

	return sprintf(
		$html,
		htmlspecialcharsbx('bizproc-template-processes-' . $kind),
		htmlspecialcharsbx((string)$templateId)
	);
}

$declaredColumnIds = array_column($arResult['gridColumns'] ?? [], 'id');
$isActivityColumnDeclared = in_array('ACTIVITY', $declaredColumnIds, true);
$isStateColumnDeclared = in_array('STATE', $declaredColumnIds, true);
$isForgottenColumnDeclared = in_array('FORGOTTEN', $declaredColumnIds, true);
$isStartPointsColumnDeclared = in_array('START_POINTS', $declaredColumnIds, true);
$startPoints = $arResult['viewData']['startPoints'] ?? [];
$startPointsEmptyText = (string)($arResult['viewData']['startPointsEmptyText'] ?? '');

foreach ($templates as $row)
{
	$columns = [
		'ID' => $row['ID'],
		'NAME' => createNameCell($row['NAME']),
		'STATUS' => createStatusCell($row['STATUS'] ?? ''),
		'ACTIONS' => $row['ACTIONS'],
		'EDITOR' => createUserCell($row['EDITOR'] ?? []),
		'CREATOR' => createUserCell($row['CREATOR'] ?? []),
		'MODIFIED' => htmlspecialcharsbx($row['MODIFIED']),
	];

	if ($isStartPointsColumnDeclared)
	{
		$columns['START_POINTS'] = StartPointCellRenderer::render(
			(int)$row['ID'],
			$startPoints[$row['ID']] ?? [],
			$startPointsEmptyText,
		);
	}

	if ($isActivityColumnDeclared)
	{
		$columns['ACTIVITY'] = createActivityCell((int)$row['ID']);
	}

	if ($isStateColumnDeclared)
	{
		$columns['STATE'] = createHealthCell('state', (int)$row['ID']);
	}

	if ($isForgottenColumnDeclared)
	{
		$columns['FORGOTTEN'] = createHealthCell('forgotten', (int)$row['ID']);
	}

	$actions = [
		[
			'TEXT' => Loc::getMessage('BIZPROC_TEMPLATE_PROCESSES_EDIT_BUTTON_TEXT'),
			'ONCLICK' => "BX.Bizproc.Component.TemplateProcesses.Instance.editTemplateAction({$row['ID']})",
		],
	];

	if (!empty($row['JOURNAL']))
	{
		$actions[] = [
			'TEXT' => Loc::getMessage('BIZPROC_TEMPLATE_PROCESSES_JOURNAL_BUTTON_TEXT'),
			'ONCLICK' => "BX.Bizproc.Component.TemplateProcesses.Instance.openJournalAction({$row['ID']})",
		];
	}

	$actions[] = [
		'TEXT' => Loc::getMessage('BIZPROC_TEMPLATE_PROCESSES_DELETE_BUTTON_TEXT'),
		'ONCLICK' => "BX.Bizproc.Component.TemplateProcesses.Instance.deleteTemplateAction({$row['ID']})",
	];

	$gridRows[] = [
		'id' => $row['ID'],
		'columns' => $columns,
		'actions' => $actions,
	];
}

global $APPLICATION;

/** @var PageNavigation $pageNavigation */
$pageNavigation = $arResult['pageNavigation'];

$APPLICATION->IncludeComponent(
	'bitrix:main.ui.grid',
	'',
	[
		'GRID_ID' => $arResult['gridId'],
		'COLUMNS' => $arResult['gridColumns'],
		'ROWS' => $gridRows,
		'SHOW_ROW_CHECKBOXES' => true,
		'NAV_OBJECT' => $arResult['pageNavigation'],
		'AJAX_MODE' => 'Y',
		'AJAX_ID' => CAjax::getComponentID('bitrix:bizproc.template.processes', '.default', ''),
		'PAGE_SIZES' => $arResult['pageSizes'],
		'AJAX_OPTION_JUMP' => 'N',
		'SHOW_ROW_ACTIONS_MENU' => true,
		'SHOW_GRID_SETTINGS_MENU' => true,
		'SHOW_NAVIGATION_PANEL' => true,
		'SHOW_PAGINATION' => true,
		'SHOW_MORE_BUTTON' => true,
		'ENABLE_NEXT_PAGE' => $pageNavigation->getCurrentPage() < $pageNavigation->getPageCount(),
		'CURRENT_PAGE' => $pageNavigation->getCurrentPage(),
		'NAV_PARAM_NAME' => $arResult['navigationId'],
		'SHOW_SELECTED_COUNTER' => true,
		'SHOW_TOTAL_COUNTER' => true,
		'TOTAL_ROWS_COUNT' => $arResult['pageNavigation']->getRecordCount(),
		'SHOW_PAGESIZE' => true,
		'SHOW_ACTION_PANEL' => true,
		'ACTION_PANEL' => $arResult['gridActions'] ?? null,
		'ALLOW_COLUMNS_SORT' => true,
		'ALLOW_COLUMNS_RESIZE' => true,
		'ALLOW_HORIZONTAL_SCROLL' => true,
		'ALLOW_INLINE_EDIT' => true,
		'ALLOW_SORT' => true,
		'ALLOW_PIN_HEADER' => true,
		'AJAX_OPTION_HISTORY' => 'N',
		'HANDLE_RESPONSE_ERROR' => true,
		'MESSAGES' => array_map(
			fn($error) => [
				'TEXT' => $error->getMessage(),
				'TYPE' => 'error',
			],
			$this->getComponent()->getErrors(),
		),
	],
);

$messages = Loc::loadLanguageFile(__FILE__);

// The cells of the activity draw their numbers on the client, and the grouping of the digits belongs to the
// culture of the portal rather than to the browser, so the separator goes out with the page.
$numberThousandsSeparator = (string)(Context::getCurrent()?->getCulture()?->getNumberThousandsSeparator() ?? '');

?>
<div id="bp-template-processes-errors-container"></div>

<script>
	BX.ready(function () {
		BX.message(<?= Json::encode($messages) ?>);
		BX.Bizproc.Component.TemplateProcesses.Instance = new BX.Bizproc.Component.TemplateProcesses({
			componentName: '<?= CUtil::JSEscape('bitrix:bizproc.template.processes') ?>',
			signedParameters: '<?= CUtil::JSEscape($this->getComponent()->getSignedParameters())?>',
			gridId: '<?= CUtil::JSEscape($arResult['gridId'])?>',
			numberThousandsSeparator: '<?= CUtil::JSEscape($numberThousandsSeparator) ?>',
			journalUrl: '<?= CUtil::JSEscape(TemplateJournalProvider::PAGE_PATH) ?>',
			journalEntryParam: '<?= CUtil::JSEscape(TemplateJournalProvider::ENTRY_PARAM) ?>',
		});
	});
</script>