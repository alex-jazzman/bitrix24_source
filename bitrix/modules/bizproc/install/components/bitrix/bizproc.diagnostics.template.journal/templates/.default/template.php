<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/** @var array $arResult */
/** @var CBitrixComponentTemplate $this */
/** @global CMain $APPLICATION */

use Bitrix\Bizproc\Internal\Diagnostics\TemplateJournal\TemplateJournalService;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\Type\DateTime;
use Bitrix\Main\UI\Extension;
use Bitrix\UI\Buttons;
use Bitrix\UI\Toolbar\Facade\Toolbar;

$state = $arResult['state'];
$title = $arResult['templateName'] !== ''
	? $arResult['templateName']
	: Loc::getMessage('BIZPROC_TEMPLATE_JOURNAL_TITLE')
;
if ($arParams['JOURNAL_PARTIAL'] !== 'Y')
{
	Extension::load(['ui.alerts', 'ui.a11y', 'ui.buttons', 'ui.design-tokens', 'sidepanel']);
	$APPLICATION->SetTitle(htmlspecialcharsbx($title));
	// The summary and the records are separate cards: on the common white workarea the two grids read as one.
	$bodyClass = $APPLICATION->GetPageProperty('BodyClass');
	$APPLICATION->SetPageProperty('BodyClass', ($bodyClass ? $bodyClass . ' ' : '') . 'no-background');

	Toolbar::addFilter([
		'FILTER_ID' => $arResult['filter']['id'],
		'GRID_ID' => $arResult['filter']['gridId'],
		'FILTER' => $arResult['filter']['fields'],
		'FILTER_PRESETS' => $arResult['filter']['presets'],
		'ENABLE_LABEL' => true,
		'ENABLE_LIVE_SEARCH' => false,
		'DISABLE_SEARCH' => true,
		'RESET_TO_DEFAULT_MODE' => true,
		'THEME' => 'DEFAULT',
	]);
	Toolbar::addButton(Buttons\Button::create([
		'text' => Loc::getMessage('BIZPROC_TEMPLATE_JOURNAL_REFRESH'),
		'color' => Buttons\Color::LIGHT_BORDER,
		'click' => new Buttons\JsCode('BX.Bizproc.TemplateJournal.Instance.refresh();'),
		'dataset' => ['testid' => 'bizproc-template-journal-refresh'],
	]));
	if ($arResult['editorUrl'] !== null)
	{
		Toolbar::addButton(Buttons\Button::create([
			'text' => Loc::getMessage('BIZPROC_TEMPLATE_JOURNAL_OPEN_EDITOR'),
			'color' => Buttons\Color::LIGHT_BORDER,
			'link' => $arResult['editorUrl'],
			'target' => '_blank',
			'dataset' => ['testid' => 'bizproc-template-journal-open-editor'],
		]));
	}
	Toolbar::deleteFavoriteStar();
}

$formatMoment = static function (?int $timestamp): string {
	return $timestamp ? DateTime::createFromTimestamp($timestamp)->toUserTime()->toString() : '';
};

$formatPeriod = static function (array $period): string {
	return DateTime::createFromTimestamp($period['from'])->toString()
		. ' – ' . DateTime::createFromTimestamp($period['to'])->toString();
};

$formatDays = static function (int $days): string {
	return (string)Loc::getMessagePlural('BIZPROC_TEMPLATE_JOURNAL_DAYS', $days, ['#COUNT#' => $days]);
};

$renderActivity = static function (array $activity): string {
	$details = array_filter(
		[$activity['title'] !== $activity['name'] ? $activity['name'] : '', $activity['type']],
		static fn(string $part): bool => $part !== '',
	);

	$html = htmlspecialcharsbx($activity['title']);
	if ($details)
	{
		$html .= '<br>' . htmlspecialcharsbx(implode(' · ', $details));
	}
	if ($activity['missing'])
	{
		$html .= '<br><i data-testid="bizproc-template-journal-activity-missing">'
			. htmlspecialcharsbx(Loc::getMessage('BIZPROC_TEMPLATE_JOURNAL_ACTIVITY_MISSING'))
			. '</i>'
		;
	}

	return $html;
};

$renderNote = static function (string $note): string {
	return nl2br(htmlspecialcharsbx($note));
};

// The messages and the warnings are html: their phrases are escaped before the links are put into them.
$messages = [];
if ($state === BizprocDiagnosticsTemplateJournal::STATE_NO_SELECTION)
{
	$messages[] = strtr(
		htmlspecialcharsbx(Loc::getMessage('BIZPROC_TEMPLATE_JOURNAL_STATE_NO_SELECTION')),
		[
			'#LINK_START#' => sprintf(
				'<a href="%s" target="_top" data-testid="bizproc-template-journal-list-link">',
				htmlspecialcharsbx($arResult['listUrl']),
			),
			'#LINK_END#' => '</a>',
		],
	);
}
elseif ($state === BizprocDiagnosticsTemplateJournal::STATE_NO_TEMPLATE)
{
	$messages[] = htmlspecialcharsbx(Loc::getMessage(
		'BIZPROC_TEMPLATE_JOURNAL_STATE_NO_TEMPLATE',
		['#ID#' => $arResult['templateId']],
	));
}
elseif ($state === BizprocDiagnosticsTemplateJournal::STATE_NOT_SAMPLED)
{
	$messages[] = htmlspecialcharsbx(Loc::getMessage('BIZPROC_TEMPLATE_JOURNAL_STATE_NOT_SAMPLED'));
}
elseif ($state === BizprocDiagnosticsTemplateJournal::STATE_EMPTY)
{
	$messages[] = htmlspecialcharsbx(Loc::getMessage('BIZPROC_TEMPLATE_JOURNAL_STATE_EMPTY'));
}

$warnings = [];
foreach ($arResult['warnings'] as $warning)
{
	$params = $warning['params'];
	$text = match ($warning['code'])
	{
		TemplateJournalService::WARNING_PERIOD_CLAMPED => Loc::getMessage(
			'BIZPROC_TEMPLATE_JOURNAL_WARNING_PERIOD_CLAMPED',
			['#PERIOD#' => $formatPeriod($arResult['period'])],
		),
		TemplateJournalService::WARNING_TYPE_SKIPPED => Loc::getMessage(
			'BIZPROC_TEMPLATE_JOURNAL_WARNING_TYPE_SKIPPED',
			['#TYPE#' => $arResult['recordTypes'][(int)$params['type']] ?? (string)$params['type']],
		),
		TemplateJournalService::WARNING_PERIOD_BEYOND_CLEANUP => Loc::getMessage(
			'BIZPROC_TEMPLATE_JOURNAL_WARNING_PERIOD_BEYOND_CLEANUP',
			['#PERIOD#' => $formatDays((int)$params['days'])],
		),
		TemplateJournalService::WARNING_TRUNCATED => Loc::getMessage(
			'BIZPROC_TEMPLATE_JOURNAL_WARNING_TRUNCATED',
			[
				'#COUNT#' => (int)$params['processCount'],
				'#DATE#' => $formatMoment($params['oldestStarted'] ?? null),
			],
		),
		TemplateJournalService::WARNING_NOT_CACHED => Loc::getMessage('BIZPROC_TEMPLATE_JOURNAL_WARNING_NOT_CACHED'),
		TemplateJournalService::WARNING_TRACKING_OFF => Loc::getMessage('BIZPROC_TEMPLATE_JOURNAL_WARNING_TRACKING_OFF'),
		default => '',
	};
	if ((string)$text === '')
	{
		continue;
	}

	$html = htmlspecialcharsbx($text);
	if ($warning['code'] === TemplateJournalService::WARNING_TRACKING_OFF && $arResult['editorUrl'] !== null)
	{
		$html .= ' ' . sprintf(
			'<a href="%s" target="_blank" data-testid="bizproc-template-journal-warning-editor-link">%s</a>',
			htmlspecialcharsbx($arResult['editorUrl']),
			htmlspecialcharsbx(Loc::getMessage('BIZPROC_TEMPLATE_JOURNAL_OPEN_EDITOR')),
		);
	}
	$warnings[] = $html;
}

$summaryRows = [];
foreach ($arResult['summary'] as $group)
{
	$note = $group['note'] !== '' ? $group['note'] : Loc::getMessage('BIZPROC_TEMPLATE_JOURNAL_NOTE_EMPTY');
	$row = [
		'id' => $group['key'],
		'columns' => [
			'ACTIVITY' => $renderActivity($group['activity']),
			'NOTE' => sprintf(
				'<a href="#" data-journal-group="%s" data-testid="bizproc-template-journal-group">%s</a>',
				htmlspecialcharsbx($group['key']),
				$renderNote($note),
			),
			'COUNT' => (int)$group['count'],
			'PROCESS_COUNT' => (int)$group['processCount'],
			'FIRST' => htmlspecialcharsbx($formatMoment($group['first'])),
			'LAST' => htmlspecialcharsbx($formatMoment($group['last'])),
		],
	];
	if ($group['key'] === $arResult['group'])
	{
		$row['attrs'] = ['data-journal-selected' => 'Y'];
	}
	$summaryRows[] = $row;
}

$groupInfo = $arResult['groupInfo'];
$groupNote = $groupInfo && $groupInfo['note'] !== ''
	? $groupInfo['note']
	: Loc::getMessage('BIZPROC_TEMPLATE_JOURNAL_NOTE_EMPTY')
;

$recordRows = [];
foreach ($arResult['records'] as $record)
{
	$processUrl = '/bitrix/components/bitrix/bizproc.log/slider.php?WORKFLOW_ID=' . urlencode($record['workflowId']);
	$recordRows[] = [
		'id' => $record['id'],
		'columns' => [
			'MODIFIED' => htmlspecialcharsbx($formatMoment($record['modified'])),
			'PROCESS' => sprintf(
				'<a href="%s" data-journal-process="Y" data-testid="bizproc-template-journal-process">%s</a>',
				htmlspecialcharsbx($processUrl),
				htmlspecialcharsbx($record['workflowId']),
			),
			'ACTIVITY' => $renderActivity($record['activity']),
			'TYPE' => htmlspecialcharsbx(
				$arResult['recordTypes'][$record['type']] ?? (string)$record['type'],
			),
			'NOTE' => $renderNote($record['note']),
		],
	];
}

$pageSizes = [
	['NAME' => '20', 'VALUE' => '20'],
	['NAME' => '50', 'VALUE' => '50'],
	['NAME' => '100', 'VALUE' => '100'],
];

// Both grids and the notices share one response without the component ajax mode.
$gridParams = [
	'AJAX_MODE' => 'N',
	'SHOW_ROW_CHECKBOXES' => false,
	'SHOW_ROW_ACTIONS_MENU' => false,
	'SHOW_GRID_SETTINGS_MENU' => true,
	'SHOW_SELECTED_COUNTER' => false,
	'SHOW_ACTION_PANEL' => false,
	'ALLOW_COLUMNS_SORT' => false,
	'ALLOW_SORT' => false,
	'ALLOW_COLUMNS_RESIZE' => true,
	'ALLOW_HORIZONTAL_SCROLL' => true,
	'ALLOW_PIN_HEADER' => false,
];
?>
<?php if ($arParams['JOURNAL_PARTIAL'] !== 'Y'): ?>
<div id="bizproc-template-journal-busy" data-testid="bizproc-template-journal-busy" tabindex="-1" role="status" hidden>
	<div class="ui-alert ui-alert-primary"><span class="ui-alert-message"></span></div>
</div>
<?php endif; ?>
<div
	id="bizproc-template-journal-notices"
	data-testid="bizproc-template-journal-notices"
	role="status"
	data-state="<?= htmlspecialcharsbx($state) ?>"
	data-title="<?= htmlspecialcharsbx($title) ?>"
	data-activity-items="<?= htmlspecialcharsbx(\Bitrix\Main\Web\Json::encode(
		$arResult['filter']['fields'][BizprocDiagnosticsTemplateJournal::FIELD_ACTIVITY]['items'],
	)) ?>"
>
	<?php foreach ($messages as $message): ?>
		<div class="ui-alert ui-alert-primary">
			<span class="ui-alert-message" data-testid="bizproc-template-journal-message"><?= $message ?></span>
		</div>
	<?php endforeach; ?>
	<?php foreach ($warnings as $warning): ?>
		<div class="ui-alert ui-alert-warning">
			<span class="ui-alert-message" data-testid="bizproc-template-journal-warning"><?= $warning ?></span>
		</div>
	<?php endforeach; ?>
</div>
<div id="bizproc-template-journal-lists" data-testid="bizproc-template-journal-lists"<?= $state === BizprocDiagnosticsTemplateJournal::STATE_READY ? '' : ' hidden' ?>>
	<section class="bizproc-template-journal-card" data-testid="bizproc-template-journal-summary-card">
		<h3 class="bizproc-template-journal-title" data-testid="bizproc-template-journal-summary-title"><?=
			htmlspecialcharsbx(Loc::getMessage('BIZPROC_TEMPLATE_JOURNAL_SUMMARY_TITLE'))
		?></h3>
		<?php
		$APPLICATION->IncludeComponent(
			'bitrix:main.ui.grid',
			'',
			$gridParams + [
				'GRID_ID' => BizprocDiagnosticsTemplateJournal::SUMMARY_GRID_ID,
				'COLUMNS' => [
					[
						'id' => 'ACTIVITY',
						'name' => Loc::getMessage('BIZPROC_TEMPLATE_JOURNAL_COLUMN_ACTIVITY'),
						'default' => true,
					],
					[
						'id' => 'NOTE',
						'name' => Loc::getMessage('BIZPROC_TEMPLATE_JOURNAL_COLUMN_NOTE'),
						'default' => true,
					],
					[
						'id' => 'COUNT',
						'name' => Loc::getMessage('BIZPROC_TEMPLATE_JOURNAL_COLUMN_COUNT'),
						'default' => true,
					],
					[
						'id' => 'PROCESS_COUNT',
						'name' => Loc::getMessage('BIZPROC_TEMPLATE_JOURNAL_COLUMN_PROCESS_COUNT'),
						'default' => true,
					],
					[
						'id' => 'FIRST',
						'name' => Loc::getMessage('BIZPROC_TEMPLATE_JOURNAL_COLUMN_FIRST'),
						'default' => true,
					],
					[
						'id' => 'LAST',
						'name' => Loc::getMessage('BIZPROC_TEMPLATE_JOURNAL_COLUMN_LAST'),
						'default' => true,
					],
				],
				'ROWS' => $summaryRows,
				'NAV_OBJECT' => $arResult['summaryNavigation'],
				'SHOW_NAVIGATION_PANEL' => true,
				'SHOW_PAGINATION' => true,
				'SHOW_TOTAL_COUNTER' => true,
				'TOTAL_ROWS_COUNT' => $arResult['summaryCount'],
				'SHOW_PAGESIZE' => true,
				'PAGE_SIZES' => $pageSizes,
			],
			$this->getComponent(),
			['HIDE_ICONS' => 'Y'],
		);
		?>
	</section>
	<section class="bizproc-template-journal-card" data-testid="bizproc-template-journal-records-card">
		<div id="bizproc-template-journal-records-head" data-testid="bizproc-template-journal-records-head">
			<h3 class="bizproc-template-journal-title" data-testid="bizproc-template-journal-records-title"><?=
				htmlspecialcharsbx(Loc::getMessage('BIZPROC_TEMPLATE_JOURNAL_RECORDS_TITLE'))
			?></h3>
			<?php if ($groupInfo): ?>
				<div class="bizproc-template-journal-group-bar" data-testid="bizproc-template-journal-group-bar">
					<span class="bizproc-template-journal-group-bar-text"><?= htmlspecialcharsbx(Loc::getMessage(
						'BIZPROC_TEMPLATE_JOURNAL_GROUP_BAR',
						['#NOTE#' => $groupNote, '#ACTIVITY#' => $groupInfo['activity']['title']],
					)) ?></span>
					<a href="#" data-journal-group="" data-testid="bizproc-template-journal-show-all"><?=
						htmlspecialcharsbx(Loc::getMessage('BIZPROC_TEMPLATE_JOURNAL_GROUP_SHOW_ALL'))
					?></a>
				</div>
			<?php endif; ?>
		</div>
		<?php
		$APPLICATION->IncludeComponent(
			'bitrix:main.ui.grid',
			'',
			$gridParams + [
				'GRID_ID' => BizprocDiagnosticsTemplateJournal::RECORDS_GRID_ID,
				'COLUMNS' => [
					[
						'id' => 'MODIFIED',
						'name' => Loc::getMessage('BIZPROC_TEMPLATE_JOURNAL_COLUMN_MODIFIED'),
						'default' => true,
					],
					[
						'id' => 'PROCESS',
						'name' => Loc::getMessage('BIZPROC_TEMPLATE_JOURNAL_COLUMN_PROCESS'),
						'default' => true,
					],
					[
						'id' => 'ACTIVITY',
						'name' => Loc::getMessage('BIZPROC_TEMPLATE_JOURNAL_COLUMN_ACTIVITY'),
						'default' => true,
					],
					[
						'id' => 'TYPE',
						'name' => Loc::getMessage('BIZPROC_TEMPLATE_JOURNAL_COLUMN_TYPE'),
						'default' => true,
					],
					[
						'id' => 'NOTE',
						'name' => Loc::getMessage('BIZPROC_TEMPLATE_JOURNAL_COLUMN_NOTE'),
						'default' => true,
					],
				],
				'ROWS' => $recordRows,
				'NAV_OBJECT' => $arResult['navigation'],
				'SHOW_NAVIGATION_PANEL' => true,
				'SHOW_PAGINATION' => true,
				'SHOW_TOTAL_COUNTER' => true,
				'TOTAL_ROWS_COUNT' => $arResult['recordCount'],
				'SHOW_PAGESIZE' => true,
				'PAGE_SIZES' => $pageSizes,
			],
			$this->getComponent(),
			['HIDE_ICONS' => 'Y'],
		);
		?>
	</section>
</div>
<?php if ($arParams['JOURNAL_PARTIAL'] !== 'Y'): ?>
<script>
	BX.ready(function() {
		BX.Bizproc.TemplateJournal.Instance = new BX.Bizproc.TemplateJournal({
			summaryGridId: '<?= CUtil::JSEscape(BizprocDiagnosticsTemplateJournal::SUMMARY_GRID_ID) ?>',
			recordsGridId: '<?= CUtil::JSEscape(BizprocDiagnosticsTemplateJournal::RECORDS_GRID_ID) ?>',
			filterId: '<?= CUtil::JSEscape($arResult['filter']['id']) ?>',
		});
		BX.Bizproc.TemplateJournal.Instance.init();
	});
</script>
<?php endif; ?>
