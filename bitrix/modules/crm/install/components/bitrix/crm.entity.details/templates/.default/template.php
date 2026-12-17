<?php

use Bitrix\Crm\Model\LastCommunicationTable;
use Bitrix\Main\Web\Json;
use Bitrix\Main\Web\Uri;
use Bitrix\Main\Loader;

if(!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED!==true)die();

/** @var array $arParams */
/** @var array $arResult */
/** @global CMain $APPLICATION */
/** @global CDatabase $DB */
/** @var CBitrixComponentTemplate $this */
/** @var CCrmEntityPopupComponent $component */

\Bitrix\Main\UI\Extension::load([
	'crm.router',
	'ui.design-tokens',
	'ui.fonts.opensans',
	'clipboard',
	'ui.alerts',
	// Column splitter (see the Column splitter regions in style.css / script.js): the control that
	// brings a collapsed column back is a stock AIR button carrying an icon-set icon and a UI hint.
	// script.js builds it on BX.ready, so all three have to be on the page by then rather than
	// borrowed from whichever neighbouring component happens to load them.
	'ui.buttons',
	'ui.hint',
	'ui.icon-set.outline',
]);

$fillDefaultMessages = static function (string $entityTypeName, array $messages): array {
	/*
	* CRM_ENT_DETAIL_COPY_LEAD_URL
	* CRM_ENT_DETAIL_COPY_DEAL_URL
	* CRM_ENT_DETAIL_COPY_CONTACT_URL
	* CRM_ENT_DETAIL_COPY_COMPANY_URL
	* CRM_ENT_DETAIL_COPY_QUOTE_URL_MSGVER_1
	*/
	$messages['COPY_PAGE_URL'] = $messages['COPY_PAGE_URL']
		?? GetMessage("CRM_ENT_DETAIL_COPY_{$entityTypeName}_URL")
		?? GetMessage("CRM_ENT_DETAIL_COPY_{$entityTypeName}_URL_MSGVER_1")
	;

	/*
	* CRM_ENT_DETAIL_LEAD_URL_COPIED
	* CRM_ENT_DETAIL_DEAL_URL_COPIED
	* CRM_ENT_DETAIL_CONTACT_URL_COPIED
	* CRM_ENT_DETAIL_COMPANY_URL_COPIED
	* CRM_ENT_DETAIL_QUOTE_URL_COPIED_MSGVER_1
	*/
	$messages['PAGE_URL_COPIED'] = $messages['PAGE_URL_COPIED']
		?? GetMessage("CRM_ENT_DETAIL_{$entityTypeName}_URL_COPIED")
		?? GetMessage("CRM_ENT_DETAIL_{$entityTypeName}_URL_COPIED_MSGVER_1")
	;

	/*
	 * CRM_ENT_DETAIL_DEAL_DELETE_DIALOG_TITLE
	 * CRM_ENT_DETAIL_LEAD_DELETE_DIALOG_TITLE
	 * CRM_ENT_DETAIL_CONTACT_DELETE_DIALOG_TITLE
	 * CRM_ENT_DETAIL_COMPANY_DELETE_DIALOG_TITLE
	 * CRM_ENT_DETAIL_QUOTE_DELETE_DIALOG_TITLE_MSGVER_1
	 */
	$messages['DELETE_DIALOG_TITLE'] = $messages['DELETE_DIALOG_TITLE']
		?? GetMessage("CRM_ENT_DETAIL_{$entityTypeName}_DELETE_DIALOG_TITLE")
		?? GetMessage("CRM_ENT_DETAIL_{$entityTypeName}_DELETE_DIALOG_TITLE_MSGVER_1")
	;

	/*
	 * CRM_ENT_DETAIL_DEAL_DELETE_DIALOG_MESSAGE
	 * CRM_ENT_DETAIL_LEAD_DELETE_DIALOG_MESSAGE
	 * CRM_ENT_DETAIL_CONTACT_DELETE_DIALOG_MESSAGE
	 * CRM_ENT_DETAIL_COMPANY_DELETE_DIALOG_MESSAGE
	 * CRM_ENT_DETAIL_QUOTE_DELETE_DIALOG_MESSAGE_MSGVER_1
	 */
	$messages['DELETE_DIALOG_MESSAGE'] = $messages['DELETE_DIALOG_MESSAGE']
		?? GetMessage("CRM_ENT_DETAIL_{$entityTypeName}_DELETE_DIALOG_MESSAGE")
		?? GetMessage("CRM_ENT_DETAIL_{$entityTypeName}_DELETE_DIALOG_MESSAGE_MSGVER_1")
	;

	/*
	 * CRM_ENT_DETAIL_LEAD_DELETE_DIALOG_TITLE
	 */
	$messages['EXCLUDE_DIALOG_TITLE'] = $messages['EXCLUDE_DIALOG_TITLE'] ?? GetMessage("CRM_ENT_DETAIL_{$entityTypeName}_EXCLUDE_DIALOG_TITLE");

	/*
	 * CRM_ENT_DETAIL_LEAD_DELETE_DIALOG_MESSAGE
	 */
	$messages['EXCLUDE_DIALOG_MESSAGE'] = $messages['EXCLUDE_DIALOG_MESSAGE'] ?? GetMessage("CRM_ENT_DETAIL_{$entityTypeName}_EXCLUDE_DIALOG_MESSAGE");

	/*
	 * CRM_ENT_DETAIL_LEAD_DETACH_OPEN_LINE_DIALOG_TITLE
	 * CRM_ENT_DETAIL_CONTACT_DETACH_OPEN_LINE_DIALOG_TITLE
	 * CRM_ENT_DETAIL_COMPANY_DETACH_OPEN_LINE_DIALOG_TITLE
	 */
	$messages['DETACH_OPEN_LINE_DIALOG_TITLE'] = $messages['DETACH_OPEN_LINE_DIALOG_TITLE']
		?? GetMessage("CRM_ENT_DETAIL_{$entityTypeName}_DETACH_OPEN_LINE_DIALOG_TITLE")
	;

	/*
	 * CRM_ENT_DETAIL_LEAD_DETACH_OPEN_LINE_DIALOG_MESSAGE
	 * CRM_ENT_DETAIL_CONTACT_DETACH_OPEN_LINE_DIALOG_MESSAGE
	 * CRM_ENT_DETAIL_COMPANY_DETACH_OPEN_LINE_DIALOG_MESSAGE
	 */
	$messages['DETACH_OPEN_LINE_DIALOG_MESSAGE'] = $messages['DETACH_OPEN_LINE_DIALOG_MESSAGE']
		?? GetMessage("CRM_ENT_DETAIL_{$entityTypeName}_DETACH_OPEN_LINE_DIALOG_MESSAGE")
	;

	/*
	 * CRM_ENT_DETAIL_LEAD_DETACH_OPEN_LINE_SUCCESS
	 * CRM_ENT_DETAIL_CONTACT_DETACH_OPEN_LINE_SUCCESS
	 * CRM_ENT_DETAIL_COMPANY_DETACH_OPEN_LINE_SUCCESS
	 */
	$messages['DETACH_OPEN_LINE_SUCCESS'] = $messages['DETACH_OPEN_LINE_SUCCESS']
		?? GetMessage("CRM_ENT_DETAIL_{$entityTypeName}_DETACH_OPEN_LINE_SUCCESS")
	;

	return $messages;
};

$hasBizprocData = false;
$availabilityLock = null;
if (!empty($arResult['BIZPROC_STARTER_DATA']) && Loader::includeModule('bizproc'))
{
	$hasBizprocData = true;

	$availabilityLock = $arResult['BIZPROC_STARTER_DATA']['availabilityLock'] ?? null;
	if (!$availabilityLock)
	{
		\Bitrix\Main\UI\Extension::load(['bp_starter']); // todo: replace bp_starter to bizproc.workflow.starter
	}
}

if ($arResult['TODO_CREATE_NOTIFICATION_PARAMS'])
{
	Bitrix\Main\UI\Extension::load([
		'crm.activity.todo-create-notification',
	]);
}

\Bitrix\Main\Page\Asset::getInstance()->addJs('/bitrix/js/main/utils.js');
\Bitrix\Main\Page\Asset::getInstance()->addJs('/bitrix/js/crm/interface_form.js');

$bodyClass = $APPLICATION->GetPageProperty('BodyClass');
$APPLICATION->SetPageProperty('BodyClass', ($bodyClass ? $bodyClass.' ' : '').'no-paddings no-background');

$guid = $arResult['GUID'];
$entityTypeID = $arResult['ENTITY_TYPE_ID'];
$entityTypeName = CCrmOwnerType::ResolveName($entityTypeID);
$entityID = $arResult['ENTITY_ID'];
$extras = $arResult['EXTRAS'];
$entityInfo = $arResult['ENTITY_INFO'];
$tabs = $arResult['TABS'];
$readOnly = $arResult['READ_ONLY'];
$activeTabList = array_column($tabs, 'active');
array_unshift(
	$tabs,
	array('id'=> 'main', 'name' => GetMessage("CRM_ENT_DETAIL_MAIN_TAB"), 'active' => !in_array(true, $activeTabList, true))
);
$messages = $fillDefaultMessages($entityTypeName, $arResult['MESSAGES']);

$containerId = "{$guid}_container";
$tabContainerId = "{$guid}_tabs";

/*
	Column splitter: the width the user set last is kept in that user's own portal settings, written
	from script.js through BX.userOptions, so it follows the person rather than the browser. Read
	here and printed with the card below, because a card that asked for it instead would be drawn at
	the default first and jump to the stored width once the answer arrived.
*/
$splitOption = CUserOptions::GetOption('crm', 'entity_card_split', []);
$splitState = (is_array($splitOption) && is_string($splitOption['state'] ?? null)) ? $splitOption['state'] : '';
$splitExpandLeftSuffix = [
	CCrmOwnerType::Lead => '_LEAD',
	CCrmOwnerType::Deal => '_DEAL',
	CCrmOwnerType::Contact => '_CONTACT',
	CCrmOwnerType::Company => '_COMPANY',
	CCrmOwnerType::Quote => '_QUOTE',
	CCrmOwnerType::Invoice => '_INVOICE',
	CCrmOwnerType::SmartInvoice => '_INVOICE',
][(int)$entityTypeID] ?? '';
?><script>
	/*
		Column splitter (see the Column splitter regions in style.css / script.js). script.js is a head
		script and has no language file of its own, so the names of its separator and of the control
		that brings a collapsed column back, and that control's hint, are published here, ahead of the
		card, and read from the page messages at the moment they are used.

		The stored width travels the same way and for the same reason — it has to be on the page by
		the time the splitter is built. Empty for a user who has never moved the divider, and script.js
		then falls back to the tab's old store and to its own default.
	*/
	BX.message({
		"CRM_ENT_DETAIL_SPLIT_SEPARATOR": "<?=GetMessageJS('CRM_ENT_DETAIL_SPLIT_SEPARATOR')?>",
		"CRM_ENT_DETAIL_SPLIT_EXPAND_LEFT": "<?=GetMessageJS('CRM_ENT_DETAIL_SPLIT_EXPAND_LEFT' . $splitExpandLeftSuffix)?>",
		"CRM_ENT_DETAIL_SPLIT_EXPAND_RIGHT": "<?=GetMessageJS('CRM_ENT_DETAIL_SPLIT_EXPAND_RIGHT')?>",
		"CRM_ENT_DETAIL_SPLIT_HINT_LEFT_TITLE": "<?=GetMessageJS('CRM_ENT_DETAIL_SPLIT_HINT_LEFT_TITLE')?>",
		"CRM_ENT_DETAIL_SPLIT_HINT_LEFT_TEXT": "<?=GetMessageJS('CRM_ENT_DETAIL_SPLIT_HINT_LEFT_TEXT')?>",
		"CRM_ENT_DETAIL_SPLIT_HINT_RIGHT_TITLE": "<?=GetMessageJS('CRM_ENT_DETAIL_SPLIT_HINT_RIGHT_TITLE')?>",
		"CRM_ENT_DETAIL_SPLIT_HINT_RIGHT_TEXT": "<?=GetMessageJS('CRM_ENT_DETAIL_SPLIT_HINT_RIGHT_TEXT')?>",
		"CRM_ENT_DETAIL_SPLIT_STATE": <?=Json::encode($splitState)?>
	});
</script><div id="<?=htmlspecialcharsbx($containerId)?>" class="crm-entity-wrap"><?

	if($arResult['ENABLE_PROGRESS_BAR'])
	{
		$APPLICATION->IncludeComponent(
			"bitrix:crm.entity.progressbar",
			'',
			array_merge(
				$arResult['PROGRESS_BAR'],
				array(
					'ENTITY_TYPE_ID' => $entityTypeID,
					'ENTITY_ID' => $entityID,
					'EXTRAS' => $extras,
					'CAN_CONVERT' => $arResult['CAN_CONVERT'],
					'CONVERSION_TYPE_ID' => $arResult['CONVERSION_TYPE_ID'],
					'CONVERSION_SCHEME' => $arResult['CONVERSION_SCHEME'],
					'CONVERTER_ID' => $arResult['CONVERTER_ID'],
					'READ_ONLY' => !$arResult['ENABLE_PROGRESS_CHANGE'],
					'ENTITY_EDITOR_GUID' => $arResult['EDITOR']['GUID'] ?? '',
				),
			),
			$component,
			array('HIDE_ICONS' => 'Y')
		);
	}
	elseif ($arResult['ENABLE_STAGEFLOW'])
    {
		?><div class="crm-stageflow-wrap crm-entity-section-status-wrap" data-role="stageflow-wrap"></div><?php
    }
	else
	{
		// special css class when there is no stages under toolbar
		$bodyClass = $APPLICATION->GetPageProperty('BodyClass');
		$APPLICATION->SetPageProperty('BodyClass', ($bodyClass ? "{$bodyClass} " : '') . '--toolbar-under-menu');
	}

//region Tabs
	//region mainTab info
	ob_start();
	$entityEditorInfo = $APPLICATION->IncludeComponent(
		'bitrix:crm.entity.editor',
		'',
		\Bitrix\Crm\Component\EntityDetails\CardView\LayoutBuilder::buildEditorParams(
			$arResult['EDITOR'],
			array_merge($arResult, ['MESSAGES' => $messages]),
		)
	);
	$mainTabHTML = ob_get_clean();
	//endregion
	// the card of a deal or a smart process follows the changes of its view without a reload
	$viewSyncParams = null;
	$cardView = is_array($entityEditorInfo) ? ($entityEditorInfo['CARD_VIEW'] ?? null) : null;
	if (is_array($cardView))
	{
		\Bitrix\Main\UI\Extension::load('crm.entity-details.view-sync');

		$viewSyncParams = [
			'entityTypeId' => (int)$entityTypeID,
			'entityId' => (int)$entityID,
			'userId' => \Bitrix\Crm\Service\Container::getInstance()->getContext()->getUserId(),
			'editorGuid' => (string)($entityEditorInfo['GUID'] ?? ''),
			'tabManagerId' => (string)$guid,
			// the default order: the view without its own order of the tabs gets it back
			'tabIds' => array_column($tabs, 'id'),
			'view' => $cardView['view'],
			'viewPullTag' => $cardView['pullTag'],
			// crm.timeline names its menu by its GUID, 'timeline' by default
			'menuBarId' => (string)($arResult['TIMELINE']['GUID'] ?? 'timeline'),
			'stagesKind' => $arResult['ENABLE_PROGRESS_BAR'] ? 'progressbar' : 'stageflow',
			// the funnel selector the details component of the card draws after the title
			'categoryChangerTarget' => '#crm-details-category-changer-container',
		];
		if ($arResult['ENABLE_PROGRESS_BAR'])
		{
			// crm.entity.progressbar names its control by its GUID, 'entity_progress' by default
			$viewSyncParams['progressBarId'] = (string)($arResult['PROGRESS_BAR']['GUID'] ?? 'entity_progress');
		}

		// the tabs go in the order of the view, the main one first
		$tabView = \Bitrix\Crm\Component\EntityDetails\CardView\ViewKey::fromConfigId(
			(string)$cardView['view']['configId'],
		)?->withScope((string)$cardView['view']['scope'], (int)$cardView['view']['userScopeId']);
		if ($tabView !== null)
		{
			$tabPositions = array_flip(\Bitrix\Crm\Component\EntityDetails\CardView\TabOrder::apply(
				array_column($tabs, 'id'),
				$tabView,
				$viewSyncParams['userId'],
			));
			usort(
				$tabs,
				static fn(array $a, array $b): int =>
					($tabPositions[$a['id']] ?? PHP_INT_MAX) <=> ($tabPositions[$b['id']] ?? PHP_INT_MAX)
			);
		}
	}
	$menuTabs = array_map(function ($tab) use ($guid) {
		$locked = false;
		if (!empty($tab['availabilityLock']) && is_string($tab['availabilityLock']))
		{
			$onClickValue = $tab['availabilityLock'];
		}
		elseif (!empty($tab['tariffLock']) && is_string($tab['tariffLock']))
		{
			$onClickValue = $tab['tariffLock'];
			$locked = true;
		}
		elseif (
			isset($tab['slider']['uri'])
			&& is_string($tab['slider']['uri'])
			&& $tab['slider']['uri'] !== ''
		)
		{
			$url = new Uri($tab['slider']['uri']);
			$queryParams = !empty($tab['slider']['params'])
				? '?' . http_build_query($tab['slider']['params'])
				: ''
			;
			$uri = htmlspecialcharsbx(CUtil::JSEscape($url)) . $queryParams;
			$onClickValue = "BX.SidePanel.Instance.open('". $uri ."', ". CUtil::PhpToJSObject($tab['slider']['sliderParams']) .")";
		}
		else
		{
			$onClickValue = "BX.onCustomEvent('".htmlspecialcharsbx(CUtil::JSEscape($guid."_click_".$tab['id']))."');";
		}
		$result = [
			'TEXT' => $tab['name'],
			'ID' => $tab['id'],
			'ON_CLICK' => $onClickValue,
			'IS_ACTIVE' => isset($tab['active']) && $tab['active'],
			'IS_PASSIVE' => isset($tab['enabled']) && !$tab['enabled'],
			'IS_LOCKED' => $locked,
		];

		if (!empty($tab['url']))
		{
			$result['URL'] = (string)$tab['url'];
			unset($result['ON_CLICK']);
		}

		return $result;
	}, $tabs);

	if($arResult['REST_USE'])
	{
		$menuTabs[] = [
			'ID' => 'crm_rest_marketplace',
			'TEXT' => \Bitrix\Crm\Integration\Market\Label::isRenamedMarket()
				? \Bitrix\Main\Localization\Loc::getMessage('CRM_ENT_DETAIL_REST_BUTTON_MSGVER_1')
				: \Bitrix\Main\Localization\Loc::getMessage('CRM_ENT_DETAIL_REST_BUTTON_2'),
			'ON_CLICK' => 'BX.rest.Marketplace.open(' . \CUtil::PhpToJSObject($arResult['REST_PLACEMENT_CONFIG']) . ')',
		];
	}
	$tabContainerClassName = 'crm-entity-section crm-entity-section-tabs';
	if($entityID <= 0)
	{
		$tabContainerClassName .= ' crm-entity-stream-section-planned-above-overlay';
	}

	if ($hasBizprocData): ?>
<div class="crm-entity-section-menu-wrap">
	<?php endif; ?>
	<div class="<?=$tabContainerClassName?>" data-role="crm-item-detail-container">
		<?php
		$mode = false;
		$tabMenuContainerId = mb_strtolower(implode('_', [
			'crm_scope_detail',
			Bitrix\Crm\Entity\EntityEditorConfigScope::PERSONAL,
			$entityTypeName,
			0,
		]));
		// in case ui module is of the required version
		if (is_array($entityEditorInfo))
		{
			$tabMenuContainerIdParts = [
				'crm_scope_detail',
				$entityEditorInfo['ENTITY_CONFIG_SCOPE'],
				$entityTypeName,
			];

			if (
				isset($arResult['EXTRAS']['CATEGORY_ID'])
				&& $arResult['EXTRAS']['CATEGORY_ID'] > 0
			)
			{
				$tabMenuContainerIdParts[] =  $arResult['EXTRAS']['CATEGORY_ID'];
			}

			$tabMenuContainerIdParts[] = $entityEditorInfo['USER_SCOPE_ID'];

			$tabMenuContainerId = mb_strtolower(implode('_', $tabMenuContainerIdParts));
			if ($entityEditorInfo['ENTITY_CONFIG_SCOPE'] === Bitrix\Crm\Entity\EntityEditorConfigScope::PERSONAL)
			{
				$mode = true;
			}
			else if ($entityEditorInfo['CAN_UPDATE_COMMON_CONFIGURATION'] === true)
			{
				$mode = 'common';
			}
		}
		$results = $APPLICATION->IncludeComponent(
			"bitrix:main.interface.buttons",
			"",
			[
				"ID" => $tabMenuContainerId,
				"ITEMS" => $menuTabs,
				"DISABLE_SETTINGS" => true,
				"EDIT_MODE" => $mode,
				"THEME" => 'air',
			]
		);

		if ($hasBizprocData):

			$hasClass = defined('Bitrix\UI\Buttons\Icon::BUSINESS_NEW'); //TODO delete conditional statements in future version
			$btnBizprocClass =
				$hasClass
					? ' ui-btn-primary-border ui-btn-icon-business-new'
					: ' ui-btn-light-border ui-btn-icon-business bp_starter';
		?>
	</div>
	<div class="crm-entity-bizproc-container">
		<button
			id="crm_entity_bp_starter"
			class="ui-btn ui-btn-sm ui-btn-round ui-btn-no-caps<?= $btnBizprocClass ?>"
			aria-haspopup="dialog"
			title="<?=\Bitrix\Main\Localization\Loc::getMessage('CRM_ENT_DETAIL_BIZPROC_STARTER_LABEL')?>"
			aria-label="<?=\Bitrix\Main\Localization\Loc::getMessage('CRM_ENT_DETAIL_BIZPROC_STARTER_LABEL')?>"
			<?= $availabilityLock ? "onclick=\"{$availabilityLock}\"" : "" ?>
		>
			<?=\Bitrix\Main\Localization\Loc::getMessage('CRM_ENT_DETAIL_BIZPROC_STARTER_LABEL')?>
		</button>
		<?php if (!$availabilityLock): ?>
		<script>
			BX.Event.ready(() => {
				const button = BX('crm_entity_bp_starter');
				const config = <?= \Bitrix\Main\Web\Json::encode($arResult['BIZPROC_STARTER_DATA']) ?>;
				if (button)
				{
					const starter = new BX.Bizproc.Starter(config);
					BX.Event.bind(button, 'click', () => {
						starter.showTemplatesMenu(button);
					});
				}
			});
		</script>
		<?php endif;?>
	</div>
<?php endif; ?>
</div>
<?php
//endregion
	?><div id="<?=htmlspecialcharsbx($tabContainerId)?>" style="position: relative;"><?
	foreach($tabs as $tab)
	{
		$tabID = $tab['id'];
		$className = "crm-entity-section crm-entity-section-info";
		$styleString = '';
		if (($tab['active'] ?? null) !== true)
		{
			$className .= " crm-entity-section-tab-content-hide crm-entity-section-above-overlay";
			$styleString = 'style="display: none;"';
		}
		if($tabID !== 'main')
		{
			?><div data-tab-id="<?=htmlspecialcharsbx($tabID)?>" class="<?=$className?>" <?=$styleString?>><?
				if(isset($tab['html']))
				{
					echo $tab['html'];
				}
			?></div><?
			continue;
		}
		?><div data-tab-id="<?=htmlspecialcharsbx($tabID)?>" class="<?=$className?>" <?=$styleString?>>
			<div class="crm-entity-card-container"><?=$mainTabHTML?><?
				// The sales intelligence banner belongs to the fields column: printed under both columns,
				// it followed the timeline down as activities were added (Mantis 152096).
				$APPLICATION->IncludeComponent('bitrix:crm.tracking.entity.details', '', []);
			?></div>
			<div class="crm-entity-stream-container"><?
				$APPLICATION->IncludeComponent(
					"bitrix:crm.timeline",
					'',
					array_merge(
						array(
							'ENTITY_TYPE_ID' => $entityTypeID,
							'ENTITY_ID' => $entityID,
							'ENTITY_INFO' => $entityInfo,
							'EXTRAS' => $arResult['EXTRAS'],
							'ACTIVITY_EDITOR_ID' => $arResult['ACTIVITY_EDITOR_ID'],
							'READ_ONLY' => $readOnly,
							'ENTITY_CONFIG_SCOPE' => $entityEditorInfo['ENTITY_CONFIG_SCOPE'],
							'USER_SCOPE_ID' => $entityEditorInfo['USER_SCOPE_ID'],
						),
						$arResult['TIMELINE']
					),
					$component,
					array('HIDE_ICONS' => 'Y')
				);

			?></div>
			<div style="clear: both;"></div>
		</div><?
	}
	?></div><?

?></div><?

// prepare tabs for JS
$tabs = array_map(static function(array $tab) {
	unset($tab['html']);

	return $tab;
}, $tabs);

?><script>
	BX.ready(
		function()
		{
			BX.Crm.Page.initialize();

			BX.Crm.Page.context = '<?=\CUtil::jsEscape(mb_strtolower($entityTypeName)) ?>-<?=intval($entityID) ?>';

			BX.Crm.EntityDetailManager.messages =
			{
				deletionDialogTitle: "<?=CUtil::JSEscape($messages['DELETE_DIALOG_TITLE'])?>",
				deletionConfirmDialogContent: "<?=CUtil::JSEscape($messages['DELETE_DIALOG_MESSAGE'])?>",
				deletionWarning: "<?=CUtil::JSEscape(GetMessage("CRM_ENT_DETAIL_DELETION_WARNING"))?>",
				goToDetails: "<?=CUtil::JSEscape(GetMessage("CRM_ENT_DETAIL_DELETION_GO_TO_DETAILS"))?>",
				exclusionDialogTitle: "<?=CUtil::JSEscape($messages['EXCLUDE_DIALOG_TITLE'])?>",
				exclusionConfirmDialogContent: "<?=CUtil::JSEscape($messages['EXCLUDE_DIALOG_MESSAGE'])?>",
				exclusionConfirmDialogContentHelp: "<?=CUtil::JSEscape(GetMessage('CRM_ENT_DETAIL_EXCLUDE_DIALOG_MESSAGE_HELP'))?>",
				detachOpenLineDialogTitle: "<?=CUtil::JSEscape($messages['DETACH_OPEN_LINE_DIALOG_TITLE'])?>",
				detachOpenLineDialogContent: "<?=CUtil::JSEscape($messages['DETACH_OPEN_LINE_DIALOG_MESSAGE'])?>",
				detachOpenLineSuccess: "<?=CUtil::JSEscape($messages['DETACH_OPEN_LINE_SUCCESS'])?>",
				detachContinueButton: "<?=GetMessageJS('CRM_ENT_DETAIL_BUTTON_DETACH_CONTINUE')?>",
				detachCancelButton: "<?=GetMessageJS('CRM_ENT_DETAIL_BUTTON_DETACH_CANCEL')?>"
			};

			BX.Crm.EntityDetailManager.entityListUrls = <?=CUtil::PhpToJSObject($arResult['ENTITY_LIST_URLS'])?>;
			BX.CrmEntityManager.entityCreateUrls = <?=CUtil::PhpToJSObject($arResult['ENTITY_CREATE_URLS'])?>;
			BX.CrmEntityManager.entityCreateByForm = <?=CUtil::PhpToJSObject($arResult['ENTITY_CREATE_BY_FORM'])?>;

			BX.Crm.EntityDetailFactory.create(
				"<?=CUtil::JSEscape($guid)?>",
				{
					entityTypeId: <?=$entityTypeID?>,
					entityId: <?=$entityID?>,
					tabs: <?=CUtil::PhpToJSObject($tabs)?>,
					containerId: "<?=CUtil::JSEscape($containerId)?>",
					tabContainerId: "<?=CUtil::JSEscape($tabContainerId)?>",
					tabMenuContainerId: "<?=CUtil::JSEscape($tabMenuContainerId)?>",
					serviceUrl: "<?=CUtil::JSEscape($arResult['SERVICE_URL'])?>",
					analyticParams: <?=CUtil::PhpToJSObject($arResult['ANALYTIC_PARAMS'])?>
				}
			);

			<?php if ($viewSyncParams !== null): ?>
				BX.Crm.EntityDetails.ViewSync.create(<?= Json::encode($viewSyncParams) ?>);
			<?php endif ?>

			BX.CrmDealCategory.infos = <?=CUtil::PhpToJSObject(
				Bitrix\Crm\Category\DealCategory::getJavaScriptInfos($arResult['DEAL_CATEGORY_ACCESS']['CREATE'])
			)?>;
			BX.CrmDealCategorySelectDialog.messages =
				{
					title: "<?=GetMessageJS('CRM_ENT_DETAIL_DEAL_CATEGORY_DLG_TITLE')?>",
					field: "<?=GetMessageJS('CRM_ENT_DETAIL_DEAL_CATEGORY_DLG_FIELD')?>",
					saveButton: "<?=GetMessageJS('CRM_ENT_DETAIL_BUTTON_SAVE')?>",
					cancelButton: "<?=GetMessageJS('CRM_ENT_DETAIL_BUTTON_CANCEL')?>"
				};

			BX.CrmDynamicCategory.infos = <?=Json::encode($arResult['ENTITY_CATEGORIES_DATA'])?>;
			BX.CrmDynamicCategory.enabled = <?=Json::encode($arResult['ENTITY_CATEGORIES_ENABLED'])?>;
			BX.CrmDynamicCategorySelectDialog.messages =
				{
					title: "<?=GetMessageJS('CRM_ENT_DETAIL_DYNAMIC_CATEGORY_DLG_TITLE')?>",
					field: "<?=GetMessageJS('CRM_ENT_DETAIL_DYNAMIC_CATEGORY_DLG_FIELD')?>",
					saveButton: "<?=GetMessageJS('CRM_ENT_DETAIL_BUTTON_SAVE')?>",
					cancelButton: "<?=GetMessageJS('CRM_ENT_DETAIL_BUTTON_CANCEL')?>"
				};

			BX.Crm.Router.Instance.setUrlTemplates(<?= Json::encode($arResult['ROUTER']['URL_TEMPLATES']) ?>);
			<?php if ((int)$entityTypeID > 0): ?>
				BX.Crm.Router.Instance.setCurrentListView(
					<?= (int)$entityTypeID ?>,
					"<?= CUtil::JSEscape($arResult['ROUTER']['CURRENT_LIST_VIEW']) ?>"
				);
			<?php endif ?>

			<? if ($arResult['TODO_CREATE_NOTIFICATION_PARAMS']) { ?>
				new BX.Crm.Activity.TodoCreateNotification(<?=CUtil::PhpToJSObject($arResult['TODO_CREATE_NOTIFICATION_PARAMS'], false, true, true)?>);
			<? } ?>
		}
	);
</script>
