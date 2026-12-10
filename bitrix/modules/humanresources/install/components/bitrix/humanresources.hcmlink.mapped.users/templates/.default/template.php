<?php

if (!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\Localization\Loc;
use Bitrix\UI\Buttons\JsCode;
use Bitrix\UI\Buttons\JsHandler;
use Bitrix\UI\Toolbar\ButtonLocation;
use Bitrix\UI\Toolbar\Facade\Toolbar;

/**
 * @var array $arResult
 * @var array $arParams
 * @var CMain $APPLICATION
 */

global $APPLICATION;

\Bitrix\Main\UI\Extension::load([
	'humanresources.hcmlink.mapped-person',
	'humanresources.hcmlink.data-mapper',
	'humanresources.hcmlink.exclusions',
	'ui.alerts',
	'ui.tour',
]);

$exclusionButtonClass = 'humanresources_hcmlink_exclusion_add';
$exclusionHintMoreClass = 'humanresources_hcmlink_exclusion_hint__more';
$exclusionAlertClass = 'humanresources_hcmlink_exclusion_alert';

$APPLICATION->SetTitle($arResult['PAGE_TITLE']);

$rows = $arResult['ROWS'];

// Which of the two lists the grid shows: the filter chooses it, and the whole template is executed
// again on the ajax reload the filter makes - so both the stub and the panel below are built for the
// list actually being shown.
$isExclusionList = (bool)$arResult['IS_EXCLUSION_LIST'];

//stub
// An empty list of exclusions says nothing about synchronising employees - it is the list of those
// deliberately left out of it.
$stubTitle = Loc::getMessage($isExclusionList
	? 'HUMANRESOURCES_HCMLINK_MAPPED_USERS_EXCLUSION_STUB_TITLE'
	: 'HUMANRESOURCES_HCMLINK_MAPPED_USERS_STUB_TITLE'
);
$stubDescription = Loc::getMessage($isExclusionList
	? 'HUMANRESOURCES_HCMLINK_MAPPED_USERS_EXCLUSION_STUB_DESCRIPTION'
	: 'HUMANRESOURCES_HCMLINK_MAPPED_USERS_STUB_DESCRIPTION'
);
$stub = <<<HTML
	<div class="humanresources_hcmlink_mapped_stub_wrapper" data-testid="hr-hcmlink-mapped-stub">
		<div class="humanresources_hcmlink_mapped_stub_content">
			<div class="humanresources_hcmlink_mapped_stub_content__icon"></div>
			<div
				class="humanresources_hcmlink_mapped_stub_content__title">$stubTitle</div>
			<div
				class="humanresources_hcmlink_mapped_stub_content__description">$stubDescription</div>
		</div>
	</div>
HTML;
$stub = count($rows) > 0 ? null : $stub;
//endstub

$deleteConfig = \Bitrix\Main\Web\Json::encode(['companyId' => (int)$arResult['COMPANY_ID']]);

$snippet = new \Bitrix\Main\Grid\Panel\Snippet();
$deleteBtn = $snippet->getRemoveButton();
$snippet->setButtonActions($deleteBtn, [
	[
		'ACTION' => Bitrix\Main\Grid\Panel\Actions::CALLBACK,
		'DATA' => [
			[
				'JS' => "BX.Humanresources.Hcmlink.MappedPerson.deleteLinkMappedPerson({$deleteConfig})",
			],
		],
	],
]);

Toolbar::addButton(
	new \Bitrix\UI\Buttons\Button(
		[
			'color' => \Bitrix\UI\Buttons\Color::SUCCESS,
			'size' => \Bitrix\UI\Buttons\Size::MEDIUM,
			'text' => Loc::getMessage('HUMANRESOURCES_HCMLINK_MAPPED_USERS_TOOLBAR_BUTTON_INFO'),
			'className' => 'humanresources_hcmlink_mapped_button_sync_count',
		]
	),
	ButtonLocation::AFTER_TITLE
);

$config = \Bitrix\Main\Web\Json::encode(['companyId' => (int)$arResult['COMPANY_ID'], 'title' => $arResult['PAGE_TITLE']]);
Toolbar::addButton(
	new \Bitrix\UI\Buttons\Button([
		'color' => \Bitrix\UI\Buttons\Color::LIGHT_BORDER,
		'size' => \Bitrix\UI\Buttons\Size::MEDIUM,
		'icon' => \Bitrix\UI\Buttons\Icon::INFO,
		'click' => new JsCode(
			"BX.Humanresources.Hcmlink.MappedPerson.openCompanyConfigSlider({$config})"
		),
	]),
	ButtonLocation::RIGHT
);

$arResult['FILTER_PRESETS'] = [];
$gridId = 'hcmlink_mapped_users';
$filterId = 'HCMLINK_FILTER_ID_MAPPED';

Toolbar::addFilter([
	'GRID_ID' => $gridId,
	'FILTER_ID' => $filterId,
	'FILTER' => $arResult['FILTER'],
	'FILTER_PRESETS' => $arResult['FILTER_PRESETS'],
	'DISABLE_SEARCH' => false,
	'ENABLE_LIVE_SEARCH' => false,
	'ENABLE_LABEL' => true,
	'THEME' => Bitrix\Main\UI\Filter\Theme::MUTED,
]);

Toolbar::deleteFavoriteStar();

// The explanation and the button that acts on it are one block above the grid, shown over the list
// of exclusions alone. Above the matched employees the explanation reads as a caption of a list
// that is its opposite, and the button has nothing to do there either: the way into the exclusions
// is the filter, and every addition switches it on. The toolbar has no room for the button - the row
// there already carries the company name, the sync button and the filter, and inside a slider
// ui.buttons collapses the sync button to its counter as soon as a second button joins the row.
//
// The filter switches the grid over ajax, so the block is always rendered and the extension shows
// and hides it.
if ($arResult['CAN_MANAGE_EXCLUSIONS'])
{
	$exclusionButtonHtml = (new \Bitrix\UI\Buttons\Button([
		'color' => \Bitrix\UI\Buttons\Color::PRIMARY,
		'size' => \Bitrix\UI\Buttons\Size::SMALL,
		'text' => Loc::getMessage('HCMLINK_GRID_ADD_EXCLUSION_BUTTON'),
		// The panel speaks in sentences, and a button shouting over its own explanation reads as a
		// control borrowed from the toolbar rather than as the action of the panel.
		'noCaps' => true,
		'className' => $exclusionButtonClass,
		'dataset' => ['testid' => 'hr-hcmlink-exclusion-add'],
	]))->render();
	$exclusionHint = htmlspecialcharsbx(Loc::getMessage('HCMLINK_GRID_EXCLUSION_HINT'));
	$exclusionHintMore = htmlspecialcharsbx(Loc::getMessage('HCMLINK_GRID_EXCLUSION_HINT_MORE'));
	$exclusionPanelHidden = $isExclusionList ? '' : ' hidden';
	echo <<<HTML
		<div class="ui-alert ui-alert-primary ui-alert-icon-info ui-alert-xs {$exclusionAlertClass}"{$exclusionPanelHidden}>
			<span class="ui-alert-message humanresources_hcmlink_exclusion_hint" data-testid="hr-hcmlink-exclusion-hint">
				{$exclusionHint}
				<a class="{$exclusionHintMoreClass}" data-testid="hr-hcmlink-exclusion-hint-more" href="#">{$exclusionHintMore}</a>
			</span>
			<span class="humanresources_hcmlink_exclusion_alert__action">{$exclusionButtonHtml}</span>
		</div>
	HTML;
}

$APPLICATION->IncludeComponent(
	'bitrix:main.ui.grid',
	"",
	[
		'GRID_ID' => $gridId,
		'COLUMNS' => $arResult['COLUMNS'],
		'ROWS' => $rows,
		'NAV_OBJECT' => $arResult['NAVIGATION_OBJECT'],
		'SHOW_ROW_CHECKBOXES' => true,
		'SHOW_TOTAL_COUNTER' => true,
		'TOTAL_ROWS_COUNT' => $arResult['COUNT'],
		'ALLOW_COLUMNS_SORT' => true,
		'ACTION_PANEL' => [
			'GROUPS' => [
				[
					'ITEMS' =>
						[
							$deleteBtn,
						],
				],
			],
		],
		'ALLOW_SORT' => true,
		'ALLOW_COLUMNS_RESIZE' => true,
		'STUB' => $stub,
		'AJAX_MODE' => 'Y',
		'AJAX_OPTION_JUMP' => 'N',
		'AJAX_OPTION_STYLE' => 'N',
		'AJAX_OPTION_HISTORY' => 'N',
		'HANDLE_RESPONSE_ERRORS' => true,
		'SHOW_GRID_SETTINGS_MENU' => true,
	]
);
?>

<script>
	BX.ready(function() {
		const button = document.querySelector('.humanresources_hcmlink_mapped_button_sync_count');
		if (button !== undefined)
		{
			const counter = BX.Tag.render `<i class="ui-btn-counter"><?= htmlspecialcharsbx($arResult["UNMAPPED_COUNT"]) ?></i>`;
			BX.Dom.append(counter, button);
			BX.Event.bind(button, 'click', (event) => {
				event.preventDefault();
				BX.Humanresources.Hcmlink.Mapper.openSlider({
					companyId: <?= $arResult['COMPANY_ID'] ?>,
					mode: BX.Humanresources.Hcmlink.Mapper.MODE_REVERSE,
				}, {
					onCloseHandler: () => {
						top.BX.SidePanel.Instance.getSliderByWindow(window)?.reload();
					},
				});
			});
		}

		BX.Humanresources.Hcmlink.Exclusions.init({
			companyId: <?= (int)$arResult['COMPANY_ID'] ?>,
			filterId: '<?= \CUtil::JSEscape($filterId) ?>',
			buttonSelector: '.<?= \CUtil::JSEscape($exclusionButtonClass) ?>',
			hintLinkSelector: '.<?= \CUtil::JSEscape($exclusionHintMoreClass) ?>',
			panelSelector: '.<?= \CUtil::JSEscape($exclusionAlertClass) ?>',
		});

		BX.Humanresources.Hcmlink.MappedPerson.showGuide({
			title: "<?= Loc::getMessage('HUMANRESOURCES_HCMLINK_MAPPED_USERS_TOUR_TITLE') ?>",
			text: "<?= Loc::getMessage('HUMANRESOURCES_HCMLINK_MAPPED_USERS_TOUR_TEXT') ?>",
			selector: '.humanresources_hcmlink_mapped_button_sync_count',
			lastShowGuideDate: <?= \CUtil::JSEscape(\CUserOptions::GetOption('ui-tour', 'view_date_hr-guide-hcmlink-mapped-person', 'null')) ?>,
		});

		const container = document.getElementById('pagetitleContainer');
		if (container)
		{
			const title = container.querySelector('#pagetitle');
			if (title)
			{
				title.setAttribute('title', "<?= \CUtil::JSEscape($arResult['PAGE_TITLE']) ?>");
			}
		}
	});
</script>


