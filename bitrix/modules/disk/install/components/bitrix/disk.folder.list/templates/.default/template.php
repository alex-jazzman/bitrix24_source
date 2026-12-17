<?php
if(!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED!==true) die();
/** @var $this CBitrixComponentTemplate */
/** @var array $arParams */
/** @var array $arResult */
/** @global CMain $APPLICATION */
/** @global CUser $USER */
/** @global CDatabase $DB */
/** @var CBitrixComponentTemplate $this */
/** @var string $templateName */
/** @var string $templateFile */
/** @var string $templateFolder */
/** @var string $componentPath */
/** @var BaseComponent $component */

use Bitrix\Disk\Internal\Ui\FilesTerminology;
use Bitrix\Disk\Integration\Bitrix24Manager;
use Bitrix\Disk\Integration\BizProcManager;
use Bitrix\Disk\Integration\Socialnetwork\Context\Context;
use Bitrix\Disk\Internal\Service\Audit\AuditAccessService;
use Bitrix\Disk\Internal\Ui\VisuallyHiddenText;
use Bitrix\Disk\Internals\BaseComponent;
use Bitrix\Disk\Internals\Grid\FolderListOptions;
use Bitrix\Disk\Ui\FolderListFilter;
use Bitrix\UI\Buttons\JsCode;
use Bitrix\UI\Toolbar\ButtonLocation;
use Bitrix\UI\Toolbar\Facade\Toolbar;
use Bitrix\Main\Application;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main;
use Bitrix\Main\Page\Asset;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;
use Bitrix\UI\Buttons\Button;
use Bitrix\UI\Buttons\Color;
use Bitrix\UI\Buttons\Icon;
use Bitrix\UI\Buttons\JsHandler;
use Bitrix\UI\Buttons\Tag;

?>

<?
$documentRoot = Application::getDocumentRoot();
$isBitrix24Template = (SITE_TEMPLATE_ID === 'bitrix24');
$isInIframe = Main\Context::getCurrent()->getRequest()->get('IFRAME') === 'Y';
$componentId = (string)$component->getComponentId();
$actionPanelContainerId = 'disk-folder-list-toolbar-' . $componentId;

$diskPullRequest = Main\Context::getCurrent()->getRequest();
if (
	!defined('BX_PULL_SKIP_INIT')
	&& !defined('PULL_USER_ID')
	&& $USER instanceof CUser
	&& (int)$USER->GetID() > 0
	&& !$diskPullRequest->isAjaxRequest()
	&& ($_REQUEST['AJAX_CALL'] ?? null) !== 'Y'
	&& !Main\Grid\Context::isInternalRequest()
	&& Main\Loader::includeModule('pull')
	&& \CPullOptions::CheckNeedRun()
)
{
	Extension::load('pull');
	define('BX_PULL_SKIP_INIT', true);
	Asset::getInstance()->addString(
		'<script>(function() {'
		. 'function startDiskPull() {'
		. 'BX.unbind(window, "load", startDiskPull);'
		. 'Promise.resolve(BX.PULL.start()).catch(function() {'
		. 'console.warn("Pull: automatic start failed.");'
		. '});'
		. '}'
		. 'if (document.readyState === "complete") {startDiskPull();}'
		. 'else {BX.bind(window, "load", startDiskPull);}'
		. '})();</script>'
	);
}

CJSCore::Init(array(
	'ui.design-tokens',
	'ui.design-tokens.air',
	'main.loader',
	'ui.notification',
	'ui.icon-set.actions',
	'ui.fonts.opensans',
	'ui.viewer',
	'disk',
	'disk_page',
	'disk_folder_tree',
	'disk_information_popups',
	'socnetlogdest',
	'bp_starter',
	'ui.buttons',
	'ui.buttons.icons',
	'ui.tilegrid',
	'ui.icons',
	'ui.avatar',
	'ui.action-panel',
	'ui.avatar',
	'sidepanel',
	'tooltip',
	'update_stepper',
	'disk_queue',
	'disk.image-load-queue',
	'disk.model.item',
	'disk.model.external-link.settings',
	'disk.model.external-link.input',
	'disk.model.external-link.description',
	'disk.document',
	'disk.viewer.document-item',
	'disk.viewer.board-item',
	'disk.viewer.actions',
	'clipboard',
	'ui.hint',
	'ui.tour',
	'main.core',
	'disk.url-cleaner',
));

Extension::load('disk.sharing-events');

$favorites = $arResult['FAVORITES'] ?? null;
$isFavoritesEnabled = !empty($favorites['enabled']);
if ($isFavoritesEnabled)
{
	Extension::load('disk.favorites');
}

if ($arResult['ENABLED_DOCKED_UPLOADER'])
{
	\Bitrix\Main\UI\Extension::load(['disk.docked-uploader']);
}

$thumbnailPullTag = (string)($arResult['THUMBNAIL_PULL_TAG'] ?? '');
if ($thumbnailPullTag !== '')
{
	Extension::load('disk.thumbnail');
}

$isDestinationPickerEnabled = (bool)($arResult['DESTINATION_PICKER_ENABLED'] ?? false);
if ($isDestinationPickerEnabled)
{
	CJSCore::Init(array('disk.destination-picker'));
}

Asset::getInstance()->addCss('/bitrix/components/bitrix/disk.interface.grid/templates/.default/bitrix/main.interface.grid/.default/style.css');
Asset::getInstance()->addCss('/bitrix/components/bitrix/disk.interface.toolbar/templates/.default/style.css');

$bodyClasses = 'pagetitle-toolbar-field-view no-hidden no-all-paddings';
if ($arResult['GRID']['MODE'] === FolderListOptions::VIEW_MODE_TILE)
{
	$bodyClasses .= ' no-background';
}
$isCollab = !empty($arResult['STORAGE']['IS_COLLAB']);
if ($isCollab)
{
	$bodyClasses .= ' disk-collab-scope';
}

$bodyClass = $APPLICATION->getPageProperty('BodyClass', false);
$APPLICATION->setPageProperty('BodyClass', trim(sprintf('%s %s', $bodyClass, $bodyClasses)));

$jsTemplates = new Main\IO\Directory($documentRoot.$templateFolder.'/js-templates');
/** @var Main\IO\File $jsTemplate */
foreach ($jsTemplates->getChildren() as $jsTemplate)
{
	include($jsTemplate->getPath());
}

include('process.php');


if ($isCollab)
{
	$collabName = htmlspecialcharsbx($arResult['STORAGE']['NAME']);
	if (!$arResult['IS_FAVORITE_STAR_ALLOWED'])
	{
		Toolbar::deleteFavoriteStar();
	}

	Toolbar::addUnderTitleHtml(<<<HTML
	<div class="disk-collab-icon__wrapper">
		<div id="disk-collab-icon-{$arResult['STORAGE']['ID']}" class="disk-collab-icon__hexagon-bg"></div>
	</div>
	<div class="disk-collab__subtitle" title="{$collabName}">{$collabName}</div>
HTML
);

}

Toolbar::addFilter([
	'GRID_ID' => $arResult['GRID']['ID'],
	'FILTER_ID' => $arResult['FILTER']['FILTER_ID'],
	'FILTER' => $arResult['FILTER']['FILTER'],
	'FILTER_PRESETS' => $arResult['FILTER']['FILTER_PRESETS'],
	'ENABLE_LIVE_SEARCH' => $arResult['FILTER']['ENABLE_LIVE_SEARCH'],
	'ENABLE_LABEL' => $arResult['FILTER']['ENABLE_LABEL'],
	'RESET_TO_DEFAULT_MODE' => $arResult['FILTER']['RESET_TO_DEFAULT_MODE'],
	'THEME' => Bitrix\Main\UI\Filter\Theme::MUTED,
]);

$uri = new Main\Web\Uri(Bitrix\Main\Context::getCurrent()->getRequest()->getRequestUri());

$uriToTileM = (clone $uri);
$uriToTileM->addParams(['viewMode' => FolderListOptions::VIEW_MODE_TILE, 'viewSize' => FolderListOptions::VIEW_TILE_SIZE_M, ]);

$uriToTileXL = (clone $uri);
$uriToTileXL->addParams(['viewMode' => FolderListOptions::VIEW_MODE_TILE, 'viewSize' => FolderListOptions::VIEW_TILE_SIZE_XL, ]);

$uriToGrid = (clone $uri);
$uriToGrid->addParams(['viewMode' => FolderListOptions::VIEW_MODE_GRID,]);

$jsSettingsDropdown = $jsSortFields = array();

if(!empty($arResult['STORAGE']['CAN_CHANGE_RIGHTS_ON_STORAGE']))
{
	$onclickRightsOnStorage = Bitrix24Manager::filterJsAction('disk_folder_sharing', "BX.Disk['FolderListClass_{$component->getComponentId()}'].showRightsOnStorage();");
	$jsSettingsDropdown[] = array(
		'text' => Loc::getMessage('DISK_FOLDER_LIST_PAGE_TITLE_CHANGE_RIGHTS'),
		'title' => Loc::getMessage('DISK_FOLDER_LIST_PAGE_TITLE_CHANGE_RIGHTS'),
		'href' => "javascript: {$onclickRightsOnStorage}; BX.PopupMenu.destroy('settings_disk');",
	);
}

$isBpAccessible = BizProcManager::isAccessible();

if (!$isBpAccessible)
{
	$bpSliderCode = BizProcManager::getInaccessibilitySliderCode();
	$jsSettingsDropdown[] = array(
		'text' => Loc::getMessage('DISK_FOLDER_LIST_PAGE_TITLE_BIZPROC_SETTINGS'),
		'title' => Loc::getMessage('DISK_FOLDER_LIST_PAGE_TITLE_BIZPROC_SETTINGS'),
		'href' => "javascript:top && top.BX.loadExt('ui.info-helper').then(() => { top.BX.UI.InfoHelper.show('{$bpSliderCode}'); });",
	);
}
if ($isBpAccessible && !empty($arResult['STORAGE']['CAN_CHANGE_SETTINGS_ON_STORAGE']) && $arResult['STORAGE']['CAN_CHANGE_SETTINGS_ON_BIZPROC_EXCEPT_USER'] && BizProcManager::isAvailable())
{
	$jsSettingsDropdown[] = array(
		'text' => Loc::getMessage('DISK_FOLDER_LIST_PAGE_TITLE_BIZPROC_SETTINGS'),
		'title' => Loc::getMessage('DISK_FOLDER_LIST_PAGE_TITLE_BIZPROC_SETTINGS'),
		'href' => "javascript:BX.Disk['FolderListClass_{$component->getComponentId()}'].showSettingsOnBizproc(); BX.PopupMenu.destroy('settings_disk');",
	);
}
if ($isBpAccessible && !empty($arResult['STORAGE']['CAN_CHANGE_SETTINGS_ON_BIZPROC']) && $arResult['STORAGE']['CAN_CHANGE_SETTINGS_ON_BIZPROC_EXCEPT_USER'] && $arResult['STORAGE']['SHOW_BIZPROC'])
{
	$jsSettingsDropdown[] = array(
		'text' => Loc::getMessage('DISK_FOLDER_LIST_PAGE_TITLE_BIZPROC'),
		'title' => Loc::getMessage('DISK_FOLDER_LIST_PAGE_TITLE_BIZPROC'),
		'href' => "javascript:BX.Disk['FolderListClass_{$component->getComponentId()}'].openSlider('{$arParams["PATH_TO_DISK_BIZPROC_WORKFLOW_ADMIN"]}'); BX.PopupMenu.destroy('settings_disk');",
	);
}
$linkOnNetworkDrive = CUtil::JSescape($arResult['STORAGE']['NETWORK_DRIVE_LINK']);
$jsSettingsDropdown[] = array(
	'text' => Loc::getMessage('DISK_FOLDER_LIST_PAGE_TITLE_NETWORK_DRIVE'),
	'title' => Loc::getMessage('DISK_FOLDER_LIST_PAGE_TITLE_NETWORK_DRIVE'),
	'href' => "javascript:BX.Disk['FolderListClass_{$component->getComponentId()}'].showNetworkDriveConnect({
		link: '{$linkOnNetworkDrive}'
	}); BX.PopupMenu.destroy('settings_disk');",
);
$jsSettingsDropdown[] = array(
	'text' => Loc::getMessage('DISK_FOLDER_LIST_PAGE_TITLE_SETTINGS_DOCS'),
	'title' => Loc::getMessage('DISK_FOLDER_LIST_PAGE_TITLE_SETTINGS_DOCS'),
	'href' => "javascript:BX.Disk['FolderListClass_{$component->getComponentId()}'].openWindowForSelectDocumentService({}); BX.PopupMenu.destroy('settings_disk');",
);
if (!empty($arResult["PATH_TO_DISK_VOLUME"]))
{
	$jsSettingsDropdown[] = array(
		'text' => FilesTerminology::getMessage('DISK_FOLDER_LIST_VOLUME_PURIFY'),
		'title' => FilesTerminology::getMessage('DISK_FOLDER_LIST_VOLUME_PURIFY'),
		'href' => $arResult["PATH_TO_DISK_VOLUME"],
		'target' => $isInIframe? '_blank' : '',
	);
}
if (
	\Bitrix\Disk\Configuration::isAuditFeatureEnabled()
	&& Main\DI\ServiceLocator::getInstance()->get(AuditAccessService::class)->isAdmin()
)
{
	$auditLogUrl = CUtil::JSEscape(SITE_DIR . 'disk/audit/');
	$auditLogHref =
		"javascript:BX.Disk['FolderListClass_{$component->getComponentId()}'].openSlider('{$auditLogUrl}'); "
		. "BX.PopupMenu.destroy('settings_disk');"
	;
	$jsSettingsDropdown[] = array(
		'text' => FilesTerminology::getMessage('DISK_FOLDER_LIST_PAGE_TITLE_AUDIT_LOG'),
		'title' => FilesTerminology::getMessage('DISK_FOLDER_LIST_PAGE_TITLE_AUDIT_LOG'),
		'href' => $auditLogHref,
	);
}

$restrictionsMenuEntry = $arResult['RESTRICTIONS_MENU_ENTRY'] ?? null;
if ($restrictionsMenuEntry !== null)
{
	$restrictionsTitle = Loc::getMessage('DISK_FOLDER_LIST_RESTRICTIONS');
	$restrictionsItem = [
		'title' => $restrictionsTitle,
		'dataset' => ['testid' => 'disk-settings-menu-restrictions'],
	];

	if ($restrictionsMenuEntry['URL'] !== null)
	{
		$restrictionsUrl = CUtil::JSEscape($restrictionsMenuEntry['URL']);
		$restrictionsItem['text'] = $restrictionsTitle;
		// The width is the one of the layout: the table of limits stands beside the rail of sections,
		// and a narrower slider scrolls the table sideways.
		// A cached slider brings the previous page back with its unsaved edits: the section is raised anew.
		$restrictionsItem['href'] =
			"javascript:BX.Disk['FolderListClass_{$component->getComponentId()}']"
			. ".openSlider('{$restrictionsUrl}', {width: 1360, cacheable: false});"
			. " BX.PopupMenu.destroy('settings_disk');"
		;
	}
	else
	{
		$restrictionsSliderCode = CUtil::JSEscape($restrictionsMenuEntry['LIMIT_CODE']);
		// The lock is the only thing on this page drawn from this set, and it is drawn for an
		// administrator of a portal on a tariff without the section - so the set is asked for here
		// rather than by everyone who opens a folder.
		Extension::load('ui.icon-set.main');
		$restrictionsLock =
			'<span class="ui-icon-set --lock" aria-hidden="true" style="--ui-icon-set__icon-size: 14px;'
			. ' --ui-icon-set__icon-color: var(--ui-color-accent-main-primary);'
			. ' vertical-align: middle; margin-right: var(--ui-space-inline-2xs2);"></span>'
		;
		// The lock is drawn by a CSS mask and holds no text, so the state it stands for is spelled out
		// next to it for assistive technology and taken out of sight.
		$restrictionsLockNote = VisuallyHiddenText::render(
			(string)Loc::getMessage('DISK_FOLDER_LIST_RESTRICTIONS_LOCKED_BY_TARIFF')
		);
		$restrictionsItem['html'] = $restrictionsLock . htmlspecialcharsbx($restrictionsTitle) . $restrictionsLockNote;
		$restrictionsItem['href'] =
			"javascript:top && top.BX.loadExt('ui.info-helper')"
			. ".then(() => { top.BX.UI.InfoHelper.show('{$restrictionsSliderCode}'); });"
		;
	}

	$jsSettingsDropdown[] = $restrictionsItem;
}

$byColumn = key($arResult['GRID']['SORT']);
$direction = $arResult['GRID']['SORT'][$byColumn];
$inverseDirection = mb_strtolower($direction) == 'desc'? 'asc' : 'desc';
$sortLabel = $arResult['GRID']['COLUMN_FOR_SORTING'][$byColumn]['LABEL'];
$isMixSorting = $arResult['GRID']['SORT_MODE'] === FolderListOptions::SORT_MODE_MIX;
$currentPage = $APPLICATION->GetCurPageParam('', array($arResult['GRID']["SORT_VARS"]["order"], $arResult['GRID']["SORT_VARS"]["by"]));

foreach($arResult['GRID']['COLUMN_FOR_SORTING'] as $name => $column)
{
	$jsSortFields[] = [
		'field' => $name,
		'label' => $column['LABEL'],
		'active' => $name === $byColumn,
	];
}

if (!empty($arResult['STORAGE']['FOR_SOCNET_GROUP']))
{
	$connectBtn = new Button([
		"color" => Color::LIGHT_BORDER,
    	"icon" => Icon::DISK,
		"click" => new JsHandler(
			"BX.Disk.FolderListClass_{$component->getComponentId()}.onClickManageConnectButton",
			"BX.Disk.FolderListClass_{$component->getComponentId()}"
		),
		"text" => Loc::getMessage('DISK_FOLDER_LIST_LABEL_CONNECT_DISK'),
	]);

	if ($arResult['STORAGE']['CONNECTED_SOCNET_GROUP_OBJECT_ID'])
	{
		$connectBtn->setText(Loc::getMessage('DISK_FOLDER_LIST_LABEL_ALREADY_CONNECT_DISK'));
		$connectBtn->addClass(Icon::DONE);
		$connectBtn->removeClass(Icon::DISK);
	}

	Toolbar::addButton($connectBtn);
}

if (empty($arResult['IS_TRASH_MODE']))
{
	$trashBtn = new Button([
		"color" => Color::LIGHT_BORDER,
		"tag" => Tag::LINK,
		"className" => 'js-disk-trashcan-button',
		"dataset" => ['toolbar-collapsed-icon' => Icon::REMOVE],
		"link" => $arResult['PATH_TO_USER_TRASHCAN_LIST'],
		"text" => Loc::getMessage('DISK_FOLDER_LIST_GO_TO_TRASH'),
    ]);
	if ($isInIframe)
	{
		$trashBtn->addAttribute("target", "_blank");
	}

	Toolbar::addButton($trashBtn);
}

$settingsBtn = new Button([
	"className" => 'js-disk-settings-button',
	"color" => Color::LIGHT_BORDER,
	"icon" => Icon::SETTING,
]);
$settingsBtn->addAttribute('aria-label', Loc::getMessage('DISK_FOLDER_LIST_SETTINGS_BUTTON_ARIA_LABEL'));
Toolbar::addButton($settingsBtn);

// Js action opening the tariff limit popup instead of adding files; empty when the common storage is available.
$commonStorageBlockerJsAction = $arResult['STORAGE']['BLOCK_ADD_BUTTONS']
	? Bitrix24Manager::filterJsAction('disk_common_storage', '')
	: ''
;

if (empty($arResult['IS_TRASH_MODE']))
{
	$addBtn = new Button([
		"color" => $isCollab ? Color::SUCCESS : Color::PRIMARY,
		"className" => $commonStorageBlockerJsAction? '' : 'js-disk-add-button',
		"click" => new JsCode($commonStorageBlockerJsAction),
		"text" => Loc::getMessage('DISK_FOLDER_LIST_TITLE_ADD_COMPLEX'),
	]);
	$addBtn->addDataAttribute('hint-no-icon');
	$addBtn->setDropdown();
	if (!$commonStorageBlockerJsAction)
	{
		// The button lives in the page toolbar, outside the component markup: the component
		// id is what lets an instance find its own button instead of the first one.
		$addBtn->addDataAttribute('disk-add-button', $component->getComponentId());
		$addBtn->addAttribute('aria-haspopup', 'menu');
		$addBtn->addAttribute('aria-expanded', 'false');
	}

	Toolbar::addButton($addBtn, ButtonLocation::AFTER_TITLE);
}
elseif (empty($arResult['IS_VIEW_BY_UNIFIED_LINK']) && !empty($arResult['STORAGE']['CAN_EMPTY_TRASH']))
{
	Toolbar::addButton([
		"color" => Color::PRIMARY,
		"click" => new JsHandler(
			"BX.Disk.FolderListClass_{$component->getComponentId()}.openConfirmEmptyTrash",
			"BX.Disk.FolderListClass_{$component->getComponentId()}"
		),
		"text" => Loc::getMessage('DISK_FOLDER_LIST_TITLE_EMPTY_TRASH'),
	]);
}
?>

<? $isBitrix24Template && $this->setViewTarget('below_pagetitle'); ?>
<div class="disk-folder-list-toolbar" id="<?= htmlspecialcharsbx($actionPanelContainerId) ?>">
	<?
	$APPLICATION->IncludeComponent(
		'bitrix:disk.breadcrumbs',
		'',
		array(
			'STORAGE_ID' => $arResult['STORAGE']['ID'],
			'BREADCRUMBS_ROOT' => $arResult['BREADCRUMBS_ROOT'],
			'BREADCRUMBS' => $arResult['BREADCRUMBS'],
			'ENABLE_DROPDOWN' => !$arResult['IS_TRASH_MODE'],
			//'ENABLE_SHORT_MODE' => true,
		)
	);
	?>
	<?php
	$trashcanNotice = empty($arResult['ENABLED_TRASHCAN_TTL'])
		? ''
		: (string)Loc::getMessage('DISK_FOLDER_LIST_TRASHCAN_TTL_NOTICE', ['#TTL_DAY#' => $arResult['TRASHCAN_TTL']])
	;
	$configPanel = [
		'componentId' => $componentId,
		'sortLabel' => (string)$sortLabel,
		'trashcanNotice' => $trashcanNotice,
		'viewMode' => $arResult['GRID']['MODE'],
		'viewSize' => $arResult['GRID']['VIEW_SIZE'],
		'urls' => [
			'grid' => $uriToGrid->getQuery(),
			'tileM' => $uriToTileM->getQuery(),
			'tileXL' => $uriToTileXL->getQuery(),
		],
	];
	include(__DIR__ . '/config_panel.php');
	?>
</div>
<? $isBitrix24Template && $this->endViewTarget(); ?>

<?php if($arResult['STATUS_BIZPROC'] && isset($arResult['WORKFLOW_TEMPLATES'])) { ?>
	<div style="display:none;">
		<form id="parametersFormBp">
		<div id="divStartBizProc" class="bx-disk-form-bizproc-start-div">
			<table class="bx-disk-form-bizproc-start-table">
				<col class="bx-disk-col-table-left">
				<col class="bx-disk-col-table-right">
				<?php if (!empty($arResult['WORKFLOW_TEMPLATES'])) {
					if ($arResult['BIZPROC_PARAMETERS']) {?>
						<tr>
							<td class="bx-disk-form-bizproc-start-td-title" colspan="2">
								<?= Loc::getMessage('DISK_FOLDER_LIST_LABEL_START_BIZPROC') ?>
							</td>
						</tr>
						<tr id="errorTr">
							<td id="errorTd" class="bx-disk-form-bizproc-start-td-error" colspan="2"></td>
						</tr>
					<?php }
					foreach($arResult['WORKFLOW_TEMPLATES'] as $workflowTemplate)
					{
						if (!empty($workflowTemplate['PARAMETERS'])) { ?>
							<tr>
								<td class="bx-disk-form-bizproc-start-td-name-bizproc" colspan="2">
									<?= htmlspecialcharsbx($workflowTemplate['NAME']) ?>
									<input type="hidden" value="1" name="checkBp" />
									<input type="hidden" value="create" name="autoExecute" />
								</td>
							</tr>
						<?php CBPDocument::StartWorkflowParametersShow($workflowTemplate['ID'], $workflowTemplate['PARAMETERS'], 'formAutoloadBizProc', false);
						}else { ?>
							<tr>
								<td class="bx-disk-form-bizproc-start-td-name-bizproc" colspan="2">
									<input type="hidden" value="1" name="checkBp" />
									<input type="hidden" value="create" name="autoExecute" />
								</td>
							</tr>
						<?php }
					}
				}
				?>
			</table>
		</div>
		</form>
	</div>
<?php } ?>

<script>
BX.message({
	DISK_FOLDER_LIST_INVITE_MODAL_TAB_PROCESS_DIE_ACCESS: '<?=GetMessageJS("DISK_FOLDER_LIST_INVITE_MODAL_TAB_PROCESS_DIE_ACCESS")?>',
	DISK_FOLDER_LIST_INVITE_MODAL_TAB_PROCESS_DIE_ACCESS_SUCCESS: '<?=GetMessageJS("DISK_FOLDER_LIST_INVITE_MODAL_TAB_PROCESS_DIE_ACCESS_SUCCESS")?>',
	DISK_FOLDER_LIST_INVITE_MODAL_TAB_PROCESS_ACCESS: '<?=GetMessageJS("DISK_FOLDER_LIST_INVITE_MODAL_TAB_PROCESS_ACCESS")?>',
	DISK_FOLDER_LIST_INVITE_MODAL_TAB_PROCESS_ACCESS_SUCCESS: '<?=GetMessageJS("DISK_FOLDER_LIST_INVITE_MODAL_TAB_PROCESS_ACCESS_SUCCESS")?>',
	DISK_FOLDER_LIST_INVITE_MODAL_TITLE_DIE_SELF_ACCESS_SIMPLE: '<?=GetMessageJS("DISK_FOLDER_LIST_INVITE_MODAL_TITLE_DIE_SELF_ACCESS_SIMPLE")?>',
	DISK_FOLDER_LIST_INVITE_MODAL_BTN_DIE_SELF_ACCESS_SIMPLE: '<?=GetMessageJS("DISK_FOLDER_LIST_INVITE_MODAL_BTN_DIE_SELF_ACCESS_SIMPLE")?>',
	DISK_FOLDER_LIST_INVITE_MODAL_TAB_COMMON_SHARED_SECTION_PROCESS_DIE_ACCESS: '<?=GetMessageJS("DISK_FOLDER_LIST_INVITE_MODAL_TAB_COMMON_SHARED_SECTION_PROCESS_DIE_ACCESS")?>',
	DISK_FOLDER_LIST_INVITE_MODAL_TAB_COMMON_SHARED_SECTION_PROCESS_DIE_ACCESS_SUCCESS: '<?=GetMessageJS("DISK_FOLDER_LIST_INVITE_MODAL_TAB_COMMON_SHARED_SECTION_PROCESS_DIE_ACCESS_SUCCESS")?>',
	DISK_FOLDER_LIST_INVITE_MODAL_TITLE_DIE_ALL_ACCESS_SIMPLE: '<?=GetMessageJS("DISK_FOLDER_LIST_INVITE_MODAL_TITLE_DIE_ALL_ACCESS_SIMPLE")?>',
	DISK_FOLDER_LIST_INVITE_MODAL_TITLE_DIE_ALL_ACCESS_DESCR: '<?=GetMessageJS("DISK_FOLDER_LIST_INVITE_MODAL_TITLE_DIE_ALL_ACCESS_DESCR")?>',
	DISK_FOLDER_LIST_INVITE_MODAL_BTN_DIE_SELF_ACCESS_SIMPLE_CANCEL: '<?=GetMessageJS("DISK_FOLDER_LIST_INVITE_MODAL_BTN_DIE_SELF_ACCESS_SIMPLE_CANCEL")?>',
	DISK_FOLDER_LIST_TRASH_DELETE_DESTROY_FILE_CONFIRM: '<?=GetMessageJS("DISK_FOLDER_LIST_TRASH_DELETE_DESTROY_FILE_CONFIRM")?>',
	DISK_FOLDER_LIST_TRASH_DELETE_DESTROY_FOLDER_CONFIRM: '<?=GetMessageJS("DISK_FOLDER_LIST_TRASH_DELETE_DESTROY_FOLDER_CONFIRM")?>',
	DISK_FOLDER_LIST_TRASH_DELETE_DESTROY_DELETED_FILE_CONFIRM: '<?=GetMessageJS("DISK_FOLDER_LIST_TRASH_DELETE_DESTROY_DELETED_FILE_CONFIRM")?>',
	DISK_FOLDER_LIST_TRASH_DELETE_DESTROY_DELETED_FOLDER_CONFIRM: '<?=GetMessageJS("DISK_FOLDER_LIST_TRASH_DELETE_DESTROY_DELETED_FOLDER_CONFIRM")?>',
	DISK_FOLDER_LIST_TRASH_DELETE_FOLDER_CONFIRM: '<?=GetMessageJS("DISK_FOLDER_LIST_TRASH_DELETE_FOLDER_CONFIRM")?>',
	DISK_FOLDER_LIST_TRASH_DELETE_FILE_CONFIRM: '<?=GetMessageJS("DISK_FOLDER_LIST_TRASH_DELETE_FILE_CONFIRM")?>',
	DISK_FOLDER_LIST_TRASH_DELETE_GROUP_CONFIRM: '<?=GetMessageJS("DISK_FOLDER_LIST_TRASH_DELETE_GROUP_CONFIRM")?>',
	DISK_FOLDER_LIST_TRASH_DESTROY_GROUP_CONFIRM: '<?=GetMessageJS("DISK_FOLDER_LIST_TRASH_DESTROY_GROUP_CONFIRM")?>',
	DISK_FOLDER_LIST_TRASH_DESTROY_BUTTON: '<?=GetMessageJS("DISK_FOLDER_LIST_TRASH_DESTROY_BUTTON")?>',
	DISK_FOLDER_LIST_TRASH_DELETE_BUTTON: '<?=GetMessageJS("DISK_FOLDER_LIST_TRASH_DELETE_BUTTON")?>',
	DISK_FOLDER_LIST_INF_AFTER_ACTION_DELETE: '<?=GetMessageJS("DISK_FOLDER_LIST_INF_AFTER_ACTION_DELETE")?>',
	DISK_FOLDER_LIST_TITLE_EMPTY_TRASH: '<?=GetMessageJS("DISK_FOLDER_LIST_TITLE_EMPTY_TRASH")?>',
	DISK_FOLDER_LIST_TRASH_EMPTY_TRASH_BUTTON: '<?=GetMessageJS("DISK_FOLDER_LIST_TRASH_EMPTY_TRASH_BUTTON")?>',
	DISK_FOLDER_LIST_TITLE_EMPTY_TRASH_TITLE: '<?=GetMessageJS("DISK_FOLDER_LIST_TITLE_EMPTY_TRASH_TITLE")?>',
	DISK_FOLDER_LIST_TRASH_EMPTY_TRASH_DESCRIPTION: '<?=GetMessageJS("DISK_FOLDER_LIST_TRASH_EMPTY_TRASH_DESCRIPTION")?>',
	DISK_FOLDER_LIST_TRASH_CANCEL_DELETE_BUTTON: '<?=GetMessageJS("DISK_FOLDER_LIST_TRASH_CANCEL_DELETE_BUTTON")?>',
	DISK_FOLDER_LIST_TRASH_DELETE_TITLE: '<?=GetMessageJS("DISK_FOLDER_LIST_TRASH_DELETE_TITLE")?>',
	DISK_FOLDER_LIST_DETACH_FILE_TITLE: '<?= GetMessageJS('DISK_FOLDER_LIST_DETACH_FILE_TITLE') ?>',
	DISK_FOLDER_LIST_DETACH_FOLDER_TITLE: '<?= GetMessageJS('DISK_FOLDER_LIST_DETACH_FOLDER_TITLE') ?>',
	DISK_FOLDER_LIST_DETACH_FOLDER_CONFIRM: '<?= GetMessageJS('DISK_FOLDER_LIST_DETACH_FOLDER_CONFIRM') ?>',
	DISK_FOLDER_LIST_DETACH_FILE_CONFIRM: '<?= GetMessageJS('DISK_FOLDER_LIST_DETACH_FILE_CONFIRM') ?>',
	DISK_FOLDER_LIST_DETACH_BUTTON: '<?= GetMessageJS('DISK_FOLDER_LIST_DETACH_BUTTON') ?>',
	DISK_FOLDER_LIST_UNSHARE_SECTION_CONFIRM: '<?=GetMessageJS("DISK_FOLDER_LIST_UNSHARE_SECTION_CONFIRM")?>',
	DISK_FOLDER_LIST_SUCCESS_CONNECT_TO_DISK_FOLDER: '<?=GetMessageJS("DISK_FOLDER_LIST_SUCCESS_CONNECT_TO_DISK_FOLDER")?>',
	DISK_FOLDER_LIST_SUCCESS_CONNECT_TO_DISK_FILE: '<?=GetMessageJS("DISK_FOLDER_LIST_SUCCESS_CONNECT_TO_DISK_FILE")?>',
	DISK_FOLDER_LIST_SUCCESS_LOCKED_FILE: '<?=GetMessageJS("DISK_FOLDER_LIST_SUCCESS_LOCKED_FILE")?>',
	DISK_FOLDER_LIST_SUCCESS_UNLOCKED_FILE: '<?=GetMessageJS("DISK_FOLDER_LIST_SUCCESS_UNLOCKED_FILE")?>',
	DISK_FOLDER_LIST_TITLE_MODAL_GET_EXT_LINK: '<?=GetMessageJS("DISK_FOLDER_LIST_TITLE_MODAL_GET_EXT_LINK")?>',
	DISK_FOLDER_LIST_DETAIL_SHARE_INFO_OWNER: '<?=GetMessageJS("DISK_FOLDER_LIST_DETAIL_SHARE_INFO_OWNER")?>',
	DISK_FOLDER_LIST_DETAIL_SHARE_INFO_HAVE_ACCESS: '<?=GetMessageJS("DISK_FOLDER_LIST_DETAIL_SHARE_INFO_HAVE_ACCESS")?>',
	DISK_FOLDER_LIST_TITLE_MODAL_TREE: '<?=GetMessageJS("DISK_FOLDER_LIST_TITLE_MODAL_TREE")?>',
	DISK_FOLDER_LIST_TITLE_MODAL_MOVE_TO: '<?=GetMessageJS("DISK_FOLDER_LIST_TITLE_MODAL_MOVE_TO")?>',
	DISK_FOLDER_LIST_TITLE_MODAL_COPY_TO: '<?=GetMessageJS("DISK_FOLDER_LIST_TITLE_MODAL_COPY_TO")?>',
	DISK_FOLDER_LIST_TITLE_MODAL_MANY_COPY_TO: '<?=GetMessageJS("DISK_FOLDER_LIST_TITLE_MODAL_MANY_COPY_TO")?>',
	DISK_FOLDER_LIST_TITLE_MODAL_MANY_MOVE_TO: '<?=GetMessageJS("DISK_FOLDER_LIST_TITLE_MODAL_MANY_MOVE_TO")?>',
	DISK_FOLDER_LIST_TITLE_SIDEBAR_MANY_COPY_TO_BUTTON: '<?=GetMessageJS("DISK_FOLDER_LIST_TITLE_SIDEBAR_MANY_COPY_TO_BUTTON")?>',
	DISK_FOLDER_LIST_TITLE_SIDEBAR_MANY_DOWNLOAD_BUTTON: '<?=GetMessageJS("DISK_FOLDER_LIST_TITLE_SIDEBAR_MANY_DOWNLOAD_BUTTON")?>',
	DISK_FOLDER_LIST_TITLE_SIDEBAR_MANY_DELETE_BUTTON: '<?=GetMessageJS("DISK_FOLDER_LIST_TITLE_SIDEBAR_MANY_DELETE_BUTTON")?>',
	DISK_FOLDER_LIST_TITLE_MODAL_MOVE_TO_BUTTON: '<?=GetMessageJS("DISK_FOLDER_LIST_TITLE_MODAL_MOVE_TO_BUTTON")?>',
	DISK_FOLDER_LIST_TITLE_MODAL_COPY_TO_BUTTON: '<?=GetMessageJS("DISK_FOLDER_LIST_TITLE_MODAL_COPY_TO_BUTTON")?>',
	DISK_FOLDER_LIST_TITLE_GRID_TOOLBAR_COPY_BUTTON: '<?=GetMessageJS("DISK_FOLDER_LIST_TITLE_GRID_TOOLBAR_COPY_BUTTON")?>',
	DISK_FOLDER_LIST_TITLE_GRID_TOOLBAR_MOVE_BUTTON: '<?=GetMessageJS("DISK_FOLDER_LIST_TITLE_GRID_TOOLBAR_MOVE_BUTTON")?>',
	DISK_FOLDER_LIST_TITLE_SIDEBAR_INT_LINK: '<?=GetMessageJS("DISK_FOLDER_LIST_TITLE_SIDEBAR_INT_LINK")?>',
	DISK_FOLDER_LIST_TITLE_SIDEBAR_EXT_LINK: '<?=GetMessageJS("DISK_FOLDER_LIST_TITLE_SIDEBAR_EXT_LINK")?>',
	DISK_FOLDER_LIST_TITLE_SIDEBAR_EXT_PARAMS: '<?=GetMessageJS("DISK_FOLDER_LIST_TITLE_SIDEBAR_EXT_PARAMS_2")?>',
	DISK_FOLDER_LIST_TITLE_EXT_PARAMS_USE_DEATH_TIME: '<?=GetMessageJS("DISK_FOLDER_LIST_TITLE_EXT_PARAMS_USE_DEATH_TIME")?>',
	DISK_FOLDER_LIST_TITLE_EXT_PARAMS_USE_PASSWORD: '<?=GetMessageJS("DISK_FOLDER_LIST_TITLE_EXT_PARAMS_USE_PASSWORD")?>',
	DISK_FOLDER_LIST_TITLE_EXT_PARAMS_INPUT_PASSWORD: '<?=GetMessageJS("DISK_FOLDER_LIST_TITLE_EXT_PARAMS_INPUT_PASSWORD")?>',
	DISK_FOLDER_LIST_TITLE_EXT_PARAMS_TIME_MIN: '<?= GetMessageJS('DISK_FOLDER_LIST_TITLE_EXT_PARAMS_TIME_MIN') ?>',
	DISK_FOLDER_LIST_TITLE_EXT_PARAMS_TIME_HOUR: '<?= GetMessageJS('DISK_FOLDER_LIST_TITLE_EXT_PARAMS_TIME_HOUR') ?>',
	DISK_FOLDER_LIST_TITLE_EXT_PARAMS_TIME_DAY: '<?= GetMessageJS('DISK_FOLDER_LIST_TITLE_EXT_PARAMS_TIME_DAY') ?>',
	DISK_FOLDER_LIST_TITLE_SIDEBAR_EXT_LINK_ON: '<?=GetMessageJS("DISK_FOLDER_LIST_TITLE_SIDEBAR_EXT_LINK_ON")?>',
	DISK_FOLDER_LIST_TITLE_SIDEBAR_EXT_LINK_OFF: '<?=GetMessageJS("DISK_FOLDER_LIST_TITLE_SIDEBAR_EXT_LINK_OFF")?>',
	DISK_FOLDER_LIST_TITLE_EXT_PARAMS_USED_DEATH_TIME: '<?=GetMessageJS("DISK_FOLDER_LIST_TITLE_EXT_PARAMS_USED_DEATH_TIME")?>',
	DISK_FOLDER_LIST_TITLE_EXT_PARAMS_USED_PASSWORD: '<?=GetMessageJS("DISK_FOLDER_LIST_TITLE_EXT_PARAMS_USED_PASSWORD")?>',
	DISK_FOLDER_LIST_SELECTED_OBJECT_1: '<?= GetMessageJS('DISK_FOLDER_LIST_SELECTED_OBJECT_1') ?>',
	DISK_FOLDER_LIST_SELECTED_OBJECT_21: '<?= GetMessageJS('DISK_FOLDER_LIST_SELECTED_OBJECT_21') ?>',
	DISK_FOLDER_LIST_SELECTED_OBJECT_2_4: '<?= GetMessageJS('DISK_FOLDER_LIST_SELECTED_OBJECT_2_4') ?>',
	DISK_FOLDER_LIST_SELECTED_OBJECT_5_20: '<?= GetMessageJS('DISK_FOLDER_LIST_SELECTED_OBJECT_5_20') ?>',
	DISK_FOLDER_LIST_RIGHTS_TITLE_MODAL_WITH_NAME: '<?= GetMessageJS('DISK_FOLDER_LIST_RIGHTS_TITLE_MODAL_WITH_NAME') ?>',
	DISK_FOLDER_LIST_BIZPROC_TITLE_MODAL: '<?= GetMessageJS('DISK_FOLDER_LIST_BIZPROC_TITLE_MODAL') ?>',
	DISK_FOLDER_LIST_BIZPROC_LABEL: '<?= GetMessageJS('DISK_FOLDER_LIST_BIZPROC_LABEL') ?>',
	DISK_FOLDER_LIST_SHARING_LABEL_RIGHTS_FOLDER: '<?= GetMessageJS('DISK_FOLDER_LIST_SHARING_LABEL_RIGHTS_FOLDER') ?>',
	DISK_FOLDER_LIST_SHARING_LABEL_NAME_RIGHTS_USER: '<?= GetMessageJS('DISK_FOLDER_LIST_SHARING_LABEL_NAME_RIGHTS_USER') ?>',
	DISK_FOLDER_LIST_SHARING_LABEL_NAME_RIGHTS: '<?= GetMessageJS('DISK_FOLDER_LIST_SHARING_LABEL_NAME_RIGHTS') ?>',
	DISK_FOLDER_LIST_SHARING_LABEL_NAME_ADD_RIGHTS_USER: '<?= GetMessageJS('DISK_FOLDER_LIST_SHARING_LABEL_NAME_ADD_RIGHTS_USER') ?>',
	DISK_FOLDER_LIST_SHARING_LABEL_NAME_ALLOW_SHARING_RIGHTS_USER: '<?= GetMessageJS('DISK_FOLDER_LIST_SHARING_LABEL_NAME_ALLOW_SHARING_RIGHTS_USER') ?>',
	DISK_FOLDER_LIST_SHARING_LABEL_RIGHT_READ: '<?= GetMessageJS('DISK_FOLDER_LIST_SHARING_LABEL_RIGHT_READ') ?>',
	DISK_FOLDER_LIST_SHARING_LABEL_RIGHT_EDIT: '<?= GetMessageJS('DISK_FOLDER_LIST_SHARING_LABEL_RIGHT_EDIT') ?>',
	DISK_FOLDER_LIST_SHARING_LABEL_RIGHT_FULL: '<?= GetMessageJS('DISK_FOLDER_LIST_SHARING_LABEL_RIGHT_FULL') ?>',
	DISK_FOLDER_LIST_SHARING_LABEL_TOOLTIP_SHARING: '<?= GetMessageJS('DISK_FOLDER_LIST_SHARING_LABEL_TOOLTIP_SHARING') ?>',
	DISK_FOLDER_LIST_BTN_CLOSE: '<?= GetMessageJS('DISK_FOLDER_LIST_BTN_CLOSE') ?>',
	DISK_FOLDER_LIST_BTN_SAVE: '<?= GetMessageJS('DISK_FOLDER_LIST_BTN_SAVE') ?>',
	DISK_FOLDER_LIST_ACT_COPY_INTERNAL_LINK: '<?=GetMessageJS("DISK_FOLDER_LIST_ACT_COPY_INTERNAL_LINK")?>',
	DISK_FOLDER_LIST_ACT_COPIED_INTERNAL_LINK: '<?=GetMessageJS("DISK_FOLDER_LIST_ACT_COPIED_INTERNAL_LINK")?>',
	DISK_FOLDER_LIST_PAGE_TITLE_NETWORK_DRIVE: '<?=GetMessageJS("DISK_FOLDER_LIST_PAGE_TITLE_NETWORK_DRIVE")?>',
	DISK_FOLDER_LIST_PAGE_TITLE_NETWORK_DRIVE_DESCR_MODAL: '<?=GetMessageJS("DISK_FOLDER_LIST_PAGE_TITLE_NETWORK_DRIVE_DESCR_MODAL")?>',
	DISK_FOLDER_LIST_LABEL_NAME_CREATE_FOLDER: '<?=GetMessageJS("DISK_FOLDER_LIST_LABEL_NAME_CREATE_FOLDER")?>',
	DISK_FOLDER_LIST_LABEL_LIVE_UPDATE_FILE: '<?=GetMessageJS("DISK_FOLDER_LIST_LABEL_LIVE_UPDATE_FILE")?>',
	DISK_FOLDER_LIST_LABEL_ALREADY_CONNECT_DISK: '<?=GetMessageJS("DISK_FOLDER_LIST_LABEL_ALREADY_CONNECT_DISK")?>',
	DISK_FOLDER_LIST_LABEL_CONNECT_DISK: '<?=GetMessageJS("DISK_FOLDER_LIST_LABEL_CONNECT_DISK")?>',
	DISK_FOLDER_LIST_LABEL_DISCONNECTED_DISK: '<?=GetMessageJS("DISK_FOLDER_LIST_LABEL_DISCONNECTED_DISK")?>',
	DISK_FOLDER_LIST_CREATE_FOLDER_MODAL: '<?=GetMessageJS("DISK_FOLDER_LIST_CREATE_FOLDER_MODAL")?>',
	DISK_FOLDER_LIST_LABEL_SHOW_EXTENDED_RIGHTS: '<?=GetMessageJS("DISK_FOLDER_LIST_LABEL_SHOW_EXTENDED_RIGHTS")?>',
	DISK_FOLDER_LIST_LABEL_CHANGE_SYSTEM_FOLDERS: '<?=GetMessageJS("DISK_FOLDER_LIST_LABEL_CHANGE_SYSTEM_FOLDERS")?>',
	DISK_FOLDER_LABEL_NAME_CREATE_FOLDER: '<?= GetMessageJS('DISK_FOLDER_LABEL_NAME_CREATE_FOLDER') ?>',
	DISK_FOLDER_TITLE_CREATE_FOLDER: '<?= GetMessageJS('DISK_FOLDER_TITLE_CREATE_FOLDER') ?>',
	DISK_FOLDER_BTN_CREATE_FOLDER: '<?= GetMessageJS('DISK_FOLDER_BTN_CREATE_FOLDER') ?>',
	DISK_FOLDER_ERROR_EMPTY_NAME_CREATE_FOLDER: '<?= GetMessageJS('DISK_FOLDER_ERROR_EMPTY_NAME_CREATE_FOLDER') ?>',
	DISK_FOLDER_MW_CREATE_FILE_TITLE: '<?= GetMessageJS('DISK_FOLDER_MW_CREATE_FILE_TITLE') ?>',
	DISK_FOLDER_MW_CREATE_FILE_TEXT: '<?= GetMessageJS('DISK_FOLDER_MW_CREATE_FILE_TEXT') ?>',
	DISK_FOLDER_MW_CREATE_TYPE_DOC: '<?= GetMessageJS('DISK_FOLDER_MW_CREATE_TYPE_DOC') ?>',
	DISK_FOLDER_MW_CREATE_TYPE_XLS: '<?= GetMessageJS('DISK_FOLDER_MW_CREATE_TYPE_XLS') ?>',
	DISK_FOLDER_MW_CREATE_TYPE_PPT: '<?= GetMessageJS('DISK_FOLDER_MW_CREATE_TYPE_PPT') ?>',
	DISK_FOLDER_LIST_LABEL_SORT_BY: '<?= GetMessageJS('DISK_FOLDER_LIST_LABEL_SORT_BY') ?>',
	DISK_FOLDER_LIST_LABEL_SORT_INVERSE_DIRECTION: '<?= GetMessageJS('DISK_FOLDER_LIST_LABEL_SORT_INVERSE_DIRECTION') ?>',
	DISK_FOLDER_LIST_LABEL_SORT_MIX_MODE: '<?= GetMessageJS('DISK_FOLDER_LIST_LABEL_SORT_MIX_MODE') ?>',
	DISK_TRASHCAN_TRASH_DELETE_DESTROY_FILE_CONFIRM: '<?= GetMessageJS('DISK_TRASHCAN_TRASH_DELETE_DESTROY_FILE_CONFIRM')?>',
	DISK_TRASHCAN_TRASH_DELETE_DESTROY_FOLDER_CONFIRM: '<?= GetMessageJS('DISK_TRASHCAN_TRASH_DELETE_DESTROY_FOLDER_CONFIRM')?>',
	DISK_TRASHCAN_TRASH_RESTORE_FILE_CONFIRM: '<?= GetMessageJS('DISK_TRASHCAN_TRASH_RESTORE_FILE_CONFIRM')?>',
	DISK_TRASHCAN_ACT_RESTORE: '<?= GetMessageJS('DISK_TRASHCAN_ACT_RESTORE')?>',
	DISK_TRASHCAN_TRASH_RESTORE_TITLE: '<?= GetMessageJS('DISK_TRASHCAN_TRASH_RESTORE_TITLE')?>',
	DISK_TRASHCAN_TRASH_RESTORE_FOLDER_CONFIRM: '<?= GetMessageJS('DISK_TRASHCAN_TRASH_RESTORE_FOLDER_CONFIRM')?>',
	DISK_FOLDER_LIST_EMPTY_BLOCK_MESSAGE: '<?= GetMessageJS('DISK_FOLDER_LIST_EMPTY_BLOCK_MESSAGE')?>',
	DISK_FOLDER_LIST_EMPTY_BLOCK_CREATE_FILE: '<?= GetMessageJS('DISK_FOLDER_LIST_EMPTY_BLOCK_CREATE_FILE')?>',
	DISK_FOLDER_LIST_EMPTY_BLOCK_CREATE_FOLDER: '<?= GetMessageJS('DISK_FOLDER_LIST_EMPTY_BLOCK_CREATE_FOLDER')?>',
	DISK_FOLDER_LIST_OK_FILE_MOVED: '<?= GetMessageJS('DISK_FOLDER_LIST_OK_FILE_MOVED')?>',
	DISK_FOLDER_LIST_OK_FILE_COPIED: '<?= GetMessageJS('DISK_FOLDER_LIST_OK_FILE_COPIED')?>',
	DISK_FOLDER_LIST_OK_FILE_DELETED: '<?= GetMessageJS('DISK_FOLDER_LIST_OK_FILE_DELETED')?>',
	DISK_FOLDER_LIST_OK_FOLDER_MOVED: '<?= GetMessageJS('DISK_FOLDER_LIST_OK_FOLDER_MOVED')?>',
	DISK_FOLDER_LIST_OK_FOLDER_COPIED: '<?= GetMessageJS('DISK_FOLDER_LIST_OK_FOLDER_COPIED')?>',
	DISK_FOLDER_LIST_OK_FOLDER_DELETED: '<?= GetMessageJS('DISK_FOLDER_LIST_OK_FOLDER_DELETED')?>',
	DISK_FOLDER_LIST_DESTINATION_PICKER_FILE_MOVED: '<?= GetMessageJS('DISK_FOLDER_LIST_DESTINATION_PICKER_FILE_MOVED')?>',
	DISK_FOLDER_LIST_DESTINATION_PICKER_FOLDER_MOVED: '<?= GetMessageJS('DISK_FOLDER_LIST_DESTINATION_PICKER_FOLDER_MOVED')?>',
	DISK_FOLDER_LIST_DESTINATION_PICKER_FILE_COPIED: '<?= GetMessageJS('DISK_FOLDER_LIST_DESTINATION_PICKER_FILE_COPIED')?>',
	DISK_FOLDER_LIST_DESTINATION_PICKER_FOLDER_COPIED: '<?= GetMessageJS('DISK_FOLDER_LIST_DESTINATION_PICKER_FOLDER_COPIED')?>',
	DISK_FOLDER_LIST_DESTINATION_PICKER_SELECTION_MOVED_PLURAL_0: '<?= GetMessageJS('DISK_FOLDER_LIST_DESTINATION_PICKER_SELECTION_MOVED_PLURAL_0')?>',
	DISK_FOLDER_LIST_DESTINATION_PICKER_SELECTION_MOVED_PLURAL_1: '<?= GetMessageJS('DISK_FOLDER_LIST_DESTINATION_PICKER_SELECTION_MOVED_PLURAL_1')?>',
	DISK_FOLDER_LIST_DESTINATION_PICKER_SELECTION_MOVED_PLURAL_2: '<?= GetMessageJS('DISK_FOLDER_LIST_DESTINATION_PICKER_SELECTION_MOVED_PLURAL_2')?>',
	DISK_FOLDER_LIST_DESTINATION_PICKER_SELECTION_COPIED_PLURAL_0: '<?= GetMessageJS('DISK_FOLDER_LIST_DESTINATION_PICKER_SELECTION_COPIED_PLURAL_0')?>',
	DISK_FOLDER_LIST_DESTINATION_PICKER_SELECTION_COPIED_PLURAL_1: '<?= GetMessageJS('DISK_FOLDER_LIST_DESTINATION_PICKER_SELECTION_COPIED_PLURAL_1')?>',
	DISK_FOLDER_LIST_DESTINATION_PICKER_SELECTION_COPIED_PLURAL_2: '<?= GetMessageJS('DISK_FOLDER_LIST_DESTINATION_PICKER_SELECTION_COPIED_PLURAL_2')?>',
	DISK_FOLDER_LIST_DESTINATION_PICKER_SELECTION_LIMIT: '<?= GetMessageJS('DISK_FOLDER_LIST_DESTINATION_PICKER_SELECTION_LIMIT')?>',
	DISK_FOLDER_LIST_DESTINATION_PICKER_SELECTION_MOVED_PARTIAL: '<?= GetMessageJS('DISK_FOLDER_LIST_DESTINATION_PICKER_SELECTION_MOVED_PARTIAL')?>',
	DISK_FOLDER_LIST_DESTINATION_PICKER_SELECTION_COPIED_PARTIAL: '<?= GetMessageJS('DISK_FOLDER_LIST_DESTINATION_PICKER_SELECTION_COPIED_PARTIAL')?>',
	DISK_FOLDER_LIST_DESTINATION_PICKER_SELECTION_FAILURE: '<?= GetMessageJS('DISK_FOLDER_LIST_DESTINATION_PICKER_SELECTION_FAILURE')?>',
	DISK_FOLDER_LIST_DESTINATION_PICKER_SELECTION_FAILURES_MORE: '<?= GetMessageJS('DISK_FOLDER_LIST_DESTINATION_PICKER_SELECTION_FAILURES_MORE')?>',
	DISK_FOLDER_LIST_COPY_SKIPPED_FILES_PLURAL_0: '<?= GetMessageJS('DISK_FOLDER_LIST_COPY_SKIPPED_FILES_PLURAL_0')?>',
	DISK_FOLDER_LIST_COPY_SKIPPED_FILES_PLURAL_1: '<?= GetMessageJS('DISK_FOLDER_LIST_COPY_SKIPPED_FILES_PLURAL_1')?>',
	DISK_FOLDER_LIST_COPY_SKIPPED_FILES_PLURAL_2: '<?= GetMessageJS('DISK_FOLDER_LIST_COPY_SKIPPED_FILES_PLURAL_2')?>',
	DISK_FOLDER_LIST_ARCHIVE_SKIPPED_FILES_PLURAL_0: '<?= GetMessageJS('DISK_FOLDER_LIST_ARCHIVE_SKIPPED_FILES_PLURAL_0')?>',
	DISK_FOLDER_LIST_ARCHIVE_SKIPPED_FILES_PLURAL_1: '<?= GetMessageJS('DISK_FOLDER_LIST_ARCHIVE_SKIPPED_FILES_PLURAL_1')?>',
	DISK_FOLDER_LIST_ARCHIVE_SKIPPED_FILES_PLURAL_2: '<?= GetMessageJS('DISK_FOLDER_LIST_ARCHIVE_SKIPPED_FILES_PLURAL_2')?>',
	DISK_FOLDER_LIST_TILE_MOVE_FAILED: '<?= GetMessageJS('DISK_FOLDER_LIST_TILE_MOVE_FAILED')?>',
	DISK_FOLDER_LIST_TILE_MOVE_FAILURE: '<?= GetMessageJS('DISK_FOLDER_LIST_TILE_MOVE_FAILURE')?>',
	DISK_FOLDER_LIST_TILE_MOVE_FAILURE_UNKNOWN: '<?= GetMessageJS('DISK_FOLDER_LIST_TILE_MOVE_FAILURE_UNKNOWN')?>',
	DISK_FOLDER_LIST_TILE_MOVE_FAILURES_MORE: '<?= GetMessageJS('DISK_FOLDER_LIST_TILE_MOVE_FAILURES_MORE')?>',
	DISK_FOLDER_LIST_OK_FILE_RIGHTS_MODIFIED: '<?= GetMessageJS('DISK_FOLDER_LIST_OK_FILE_RIGHTS_MODIFIED')?>',
	DISK_FOLDER_LIST_OK_FOLDER_RIGHTS_MODIFIED: '<?= GetMessageJS('DISK_FOLDER_LIST_OK_FOLDER_RIGHTS_MODIFIED')?>',
	DISK_FOLDER_LIST_SEARCH_INDEX_NOTICE_1: '<?= GetMessageJS('DISK_FOLDER_LIST_SEARCH_INDEX_NOTICE_1')?>',
	DISK_TRASHCAN_TRASH_RESTORE_DESCR_MULTIPLE: '<?= GetMessageJS('DISK_TRASHCAN_TRASH_RESTORE_DESCR_MULTIPLE')?>',
	DISK_TRASHCAN_TRASH_RESTORE_SUCCESS: '<?= GetMessageJS('DISK_TRASHCAN_TRASH_RESTORE_SUCCESS')?>',
	DISK_FOLDER_LIST_SEARCH_PROGRESS_LABEL: '<?= GetMessageJS('DISK_FOLDER_LIST_SEARCH_PROGRESS_LABEL')?>',
	DISK_FOLDER_LIST_SEARCH_LOADING: '<?= GetMessageJS('DISK_FOLDER_LIST_SEARCH_LOADING')?>',
	DISK_FOLDER_LIST_SEARCH_CONNECTED_DONE_ARIA: '<?= GetMessageJS('DISK_FOLDER_LIST_SEARCH_CONNECTED_DONE_ARIA')?>',
	DISK_FOLDER_LIST_COLLABER_HINT: '<?= GetMessageJS('DISK_FOLDER_LIST_COLLABER_HINT')?>',
	DISK_FOLDER_LIST_COLLABER_TOUR_ON_ADD_BUTTON_TITLE: '<?= GetMessageJS('DISK_FOLDER_LIST_COLLABER_TOUR_ON_ADD_BUTTON_TITLE')?>',
	DISK_FOLDER_LIST_ACT_DOWNLOAD_ERROR: '<?=GetMessageJS("DISK_FOLDER_LIST_ACT_DOWNLOAD_ERROR")?>',
	DISK_FOLDER_LIST_ACT_DOWNLOAD_ACCESS_DENIED: '<?=GetMessageJS("DISK_FOLDER_LIST_ACT_DOWNLOAD_ACCESS_DENIED")?>',
	DISK_FOLDER_LIST_COLLABER_TOUR_ON_ADD_BUTTON_TEXT: '<?= GetMessageJS('DISK_FOLDER_LIST_COLLABER_TOUR_ON_ADD_BUTTON_TEXT')?>',
	DISK_FOLDER_LIST_COLLABER_HINT_FOR_READONLY_FOLDER_IN_COLLAB: '<?= GetMessageJS('DISK_FOLDER_LIST_COLLABER_HINT_FOR_READONLY_FOLDER_IN_COLLAB')?>',
	DISK_FOLDER_LIST_RIGHTS_ANNOUNCE_ADDED: '<?= GetMessageJS('DISK_FOLDER_LIST_RIGHTS_ANNOUNCE_ADDED')?>',
	DISK_FOLDER_LIST_RIGHTS_ANNOUNCE_REMOVED: '<?= GetMessageJS('DISK_FOLDER_LIST_RIGHTS_ANNOUNCE_REMOVED')?>',
	DISK_FOLDER_LIST_RIGHTS_SELECTOR_LOAD_ERROR: '<?= GetMessageJS('DISK_FOLDER_LIST_RIGHTS_SELECTOR_LOAD_ERROR')?>',
	DISK_FOLDER_LIST_DOCKED_DROPZONE_TITLE: '<?= GetMessageJS('DISK_FOLDER_LIST_DOCKED_DROPZONE_TITLE')?>',
	DISK_FOLDER_LIST_DOCKED_DROPZONE_DESCR: '<?= GetMessageJS('DISK_FOLDER_LIST_DOCKED_DROPZONE_DESCR')?>',
	DISK_FOLDER_LIST_DOCKED_LOAD_FAILED: '<?= GetMessageJS('DISK_FOLDER_LIST_DOCKED_LOAD_FAILED')?>',
	DISK_FOLDER_LIST_DOCKED_LIMIT_USER: '<?= GetMessageJS('DISK_FOLDER_LIST_DOCKED_LIMIT_USER')?>',
	DISK_FOLDER_LIST_DOCKED_LIMIT_USER_RETAINED: '<?= GetMessageJS('DISK_FOLDER_LIST_DOCKED_LIMIT_USER_RETAINED')?>',
	DISK_FOLDER_LIST_DOCKED_LIMIT_BATCH: '<?= GetMessageJS('DISK_FOLDER_LIST_DOCKED_LIMIT_BATCH')?>',
	DISK_FOLDER_LIST_DOCKED_LIMIT_PATH: '<?= GetMessageJS('DISK_FOLDER_LIST_DOCKED_LIMIT_PATH')?>',
	DISK_FOLDER_LIST_DOCKED_RATE_LIMIT: '<?= GetMessageJS('DISK_FOLDER_LIST_DOCKED_RATE_LIMIT')?>',
	DISK_FOLDER_LIST_DOCKED_DISABLED: '<?= GetMessageJS('DISK_FOLDER_LIST_DOCKED_DISABLED')?>',
	DISK_FOLDER_LIST_TILE_ACTIONS_BUTTON_FILE: '<?= GetMessageJS('DISK_FOLDER_LIST_TILE_ACTIONS_BUTTON_FILE')?>',
	DISK_FOLDER_LIST_TILE_ACTIONS_BUTTON_FOLDER: '<?= GetMessageJS('DISK_FOLDER_LIST_TILE_ACTIONS_BUTTON_FOLDER')?>',
	DISK_FOLDER_LIST_TILE_RENAME_INPUT_LABEL: '<?= GetMessageJS('DISK_FOLDER_LIST_TILE_RENAME_INPUT_LABEL')?>',
	DISK_FOLDER_LIST_TILE_STATE_LOCKED: '<?= GetMessageJS('DISK_FOLDER_LIST_TILE_STATE_LOCKED')?>',
	DISK_FOLDER_LIST_TILE_STATE_SHARED: '<?= GetMessageJS('DISK_FOLDER_LIST_TILE_STATE_SHARED')?>',
	DISK_FOLDER_LIST_FOLDER_INFO: '<?= GetMessageJS('DISK_FOLDER_LIST_FOLDER_INFO')?>',
	DISK_FOLDER_LIST_FOLDER_INFO_NAME: '<?= GetMessageJS('DISK_FOLDER_LIST_FOLDER_INFO_NAME')?>',
	DISK_FOLDER_LIST_FOLDER_INFO_SIZE: '<?= GetMessageJS('DISK_FOLDER_LIST_FOLDER_INFO_SIZE')?>',
	DISK_FOLDER_LIST_FOLDER_INFO_FILES: '<?= GetMessageJS('DISK_FOLDER_LIST_FOLDER_INFO_FILES')?>',
	DISK_FOLDER_LIST_FOLDER_INFO_FOLDERS: '<?= GetMessageJS('DISK_FOLDER_LIST_FOLDER_INFO_FOLDERS')?>',
	DISK_FOLDER_LIST_FOLDER_INFO_LOADING: '<?= GetMessageJS('DISK_FOLDER_LIST_FOLDER_INFO_LOADING')?>',
	DISK_FOLDER_LIST_FOLDER_INFO_ERROR: '<?= GetMessageJS('DISK_FOLDER_LIST_FOLDER_INFO_ERROR')?>',
});
</script>

<?php
echo $isInIframe? "<div id='bx-disk-container' class='bx-disk-container'>" : "";
include('only_grid.php');
if ($isFavoritesEnabled)
{
	// the states of the list of the favorites: nothing marked yet, or the list failed to load
	echo '<div class="disk-folder-list-favorites-state" data-role="disk-favorites-state-'
		. htmlspecialcharsbx($componentId) . '"></div>'
	;
}
echo $isInIframe? "</div>" : "";
?>

<script>
BX(function () {
	if (BX.getClass('BX.UI.Viewer.Instance.setOptionsByGroup'))
	{
		BX.UI.Viewer.Instance.setOptionsByGroup('<?= $component->getComponentId() ?>', {
			cycleMode: false
		});
	}

	BX.Disk.storePathToUser('<?= CUtil::JSUrlEscape($arParams['PATH_TO_USER']) ?>');

	var componentId = '<?= CUtil::JSEscape($component->getComponentId()) ?>';
	var addButton = document.querySelector('.js-disk-add-button[data-disk-add-button="' + componentId + '"]');

	BX.Disk['FolderListClass_<?= $component->getComponentId() ?>']?.unbindPrivateSharingRefresh?.();
	BX.Disk['FolderListClass_<?= $component->getComponentId() ?>'] = new BX.Disk.FolderListClass({
		showSearchNotice: <?= empty($arResult['SHOW_SEARCH_NOTICE'])? 0 : 1 ?>,
		searchResultsStreamingEnabled: <?= Json::encode(($arResult['SEARCH_RESULTS_STREAMING_ENABLED'] ?? false) === true) ?>,
		isTrashMode: <?= empty($arResult['IS_TRASH_MODE'])? 0 : 1 ?>,
		trashCanCleanerBootstrap: <?= Json::encode($arResult['TRASHCAN_CLEANER_BOOTSTRAP'] ?? null) ?>,
		relativePath: '<?= $arResult['RELATIVE_PATH_ENCODED'] ?>',
		actionPanel: {
			renderTo: document.getElementById('<?= CUtil::JSEscape($actionPanelContainerId) ?>'),
			groupActions: <?= Json::encode($arResult['GRID']['ACTION_PANEL'] ?? null) ?>
		},
		layout: {
			trashCanButton: document.querySelector('.js-disk-trashcan-button'),
			changeViewButtons: document.querySelectorAll('.js-disk-change-view'),
			createItemsButton: addButton,
			emptyBlockUploadFileButtonId: 'disk-folder-list-no-data-upload-file',
			emptyBlockCreateFolderButtonId: 'disk-folder-list-no-data-create-folder'
		},
		rootObject: {
			id: <?= $arResult['BREADCRUMBS_ROOT']['ID']?: 'null' ?>,
			canAdd: <?= $arResult['STORAGE']['CAN_ADD']? 1 : 0 ?>,
			name: '<?= CUtil::JSEscape($arResult['BREADCRUMBS_ROOT']['NAME']) ?>'
		},
		destinationRootObject: <?= Bitrix\Main\Web\Json::encode($arResult['DESTINATION_ROOT_OBJECT']) ?>,
		currentFolder: {
			id: <?= (int)$arResult['FOLDER']['ID'] ?>,
			name: '<?= CUtil::JSEscape($arResult['FOLDER']['NAME']) ?>',
			uniqueCode: '<?= CUtil::JSEscape($arResult['FOLDER']['UNIQUE_CODE']) ?>',
			canAdd: <?= $arResult['FOLDER']['CAN_ADD']? 1 : 0 ?>,
			uls: '<?= htmlspecialcharsbx($arResult['FOLDER']['ULS']) ?>',
		},
		sortFields: <?= CUtil::PhpToJSObject($jsSortFields) ?>,
		sort: {
			layout: {
				label: document.querySelector('[data-role="disk-folder-list-sorting"]')
			},
			sortBy: '<?= CUtil::JSEscape($byColumn) ?>',
			direction: '<?= CUtil::JSEscape($direction) ?>',
			mix: <?= $isMixSorting? 'true' : 'false' ?>
		},
		storage: {
			id: <?= $arResult['STORAGE']['ID'] ?>,
			link: '<?= CUtil::JSUrlEscape($arResult['STORAGE']['LINK']) ?>',
			trashLink: '<?= CUtil::JSUrlEscape($arResult['STORAGE']['TRASH_LINK']) ?>',
			fileLinkPrefix: '<?= CUtil::JSUrlEscape($arResult['STORAGE']['FILE_LINK_PREFIX']) ?>',
			trashFileLinkPrefix: '<?= CUtil::JSUrlEscape($arResult['STORAGE']['TRASH_FILE_LINK_PREFIX']) ?>',
			<?php if(isset($arParams["PATH_TO_DISK_BIZPROC_WORKFLOW_ADMIN"])): ?>
			bpListLink: '<?= CUtil::JSEscape($arParams["PATH_TO_DISK_BIZPROC_WORKFLOW_ADMIN"]) ?>',
			<?php endif; ?>
			name: '<?= CUtil::JSEscape($arResult['STORAGE']['NAME']) ?>',
			rootObject: {
				id: <?= $arResult['STORAGE']['ROOT_OBJECT_ID'] ?>
			},
			manage: {
				link: {
					object: {
						id: <?= isset($arResult['STORAGE']['CONNECTED_SOCNET_GROUP_OBJECT_ID'])? $arResult['STORAGE']['CONNECTED_SOCNET_GROUP_OBJECT_ID'] : 'null' ?>
					}
				}
			}
		},
		defaultServiceLabel: "<?= CUtil::JSUrlEscape($arResult['CLOUD_DOCUMENT']['DEFAULT_SERVICE_LABEL']) ?>",
		createBlankFileUrl: "<?= CUtil::JSUrlEscape($arResult['CLOUD_DOCUMENT']['CREATE_BLANK_FILE_URL']) ?>",
		renameBlankFileUrl: "<?= CUtil::JSUrlEscape($arResult['CLOUD_DOCUMENT']['RENAME_BLANK_FILE_URL']) ?>",
		getFilesCountAndSize: {
			button: BX('bx-btn-disk-files-number'),
			sizeContainer: BX('bx-disk-files-size-data'),
			countContainer: BX('bx-disk-files-count-data')
		},
		enabledModZip: <?= $arResult['ENABLED_MOD_ZIP']? 'true' : 'false' ?>,
		enabledExternalLink: <?= $arResult['ENABLED_EXTERNAL_LINK']? 'true' : 'false' ?>,
		enabledObjectLock: <?= $arResult['ENABLED_OBJECT_LOCK']? 'true' : 'false' ?>,
		enabledDockedUploader: <?= $arResult['ENABLED_DOCKED_UPLOADER']? 'true' : 'false' ?>,
		uploadBlocker: <?= $commonStorageBlockerJsAction? 'function() { ' . $commonStorageBlockerJsAction . '; }' : 'null' ?>,
		componentId: '<?= CUtil::JSEscape($component->getComponentId()) ?>',
		isBitrix24: <?= $arResult['IS_BITRIX24']? 'true' : 'false' ?>,
		gridId: '<?= $arResult['GRID']['ID'] ?>',
		filterId: '<?= $arResult['FILTER']['FILTER_ID'] ?>',
		errors: <?= Bitrix\Main\Web\Json::encode($arResult['ERRORS_IN_GRID_ACTIONS']) ?>,
		information: '<?= CUtil::JSEscape($arResult['GRID_INFORMATION']) ?>',
		filterValueToSkipSearchUnderLinks: {
			SEARCH_IN_CURRENT_FOLDER: 1,
			SHARED: <?= CDiskFolderListComponent::FILTER_SHARED_TO_ME ?>,
			// the favorites are searched from the root of the storage whatever folder is open, and the contents
			// of the connected folders stay out of them: a search under the links would only repeat the rows
			<?= FolderListFilter::FAVORITE_FIELD_ID ?>: '<?= FolderListFilter::FAVORITE_YES ?>',
		},
		isUserCollaber: <?= $arResult['IS_USER_COLLABER']? 'true' : 'false' ?>,
		collaberTourOnAddButtonId: '<?= CUtil::JSEscape($arResult['COLLABER_TOUR_ON_ADD_BUTTON_ID']) ?>',
		isCollaberTourOnAddButtonViewed: <?= $arResult['IS_COLLABER_TOUR_ON_ADD_BUTTON_VIEWED']? 'true' : 'false' ?>,
		readonlyCollabFolderStateCookieName: '<?= CUtil::JSEscape($arResult['READONLY_COLLAB_FOLDER_STATE_COOKIE_NAME']) ?>',
		analytics: <?= Bitrix\Main\Web\Json::encode($arResult['ANALYTICS'] ?? null) ?>,
		showObject: <?= Bitrix\Main\Web\Json::encode($arResult['SHOW_OBJECT'] ?? null) ?>,
		isViewByUnifiedLink: <?= Bitrix\Main\Web\Json::encode($arResult['IS_VIEW_BY_UNIFIED_LINK'] ?? false) ?>,
		thumbnailPullTag: <?= Json::encode($thumbnailPullTag !== '' ? $thumbnailPullTag : null) ?>,
		destinationPickerEnabled: <?= $isDestinationPickerEnabled? 'true' : 'false' ?>,
		favorites: <?= Json::encode($isFavoritesEnabled ? $favorites : null) ?>,
	});

	var btnSettings = document.querySelector('.js-disk-settings-button');
	if (btnSettings)
	{
		var buttonSettingsRect = btnSettings.getBoundingClientRect();
		BX.bind(
			btnSettings,
			'click',
			function(e){
				BX.PreventDefault(e);
				var menu = BX.PopupMenu.getMenuById('settings_disk');
				if(menu && menu.popupWindow)
				{
					if(menu.popupWindow.isShown())
					{
						BX.PopupMenu.destroy('settings_disk');
						return;
					}
				}
				BX.PopupMenu.show(
					'settings_disk',
					btnSettings,
					<?= CUtil::PhpToJSObject($jsSettingsDropdown) ?>,
					{
						autoHide : true,
						offsetTop: 0,
						offsetLeft: buttonSettingsRect.width / 2,
						angle: { offset: 25 },
						events:
							{
								onPopupClose : function(){}
							}
					}
				);
			}
		);
	}

	var menuItemsLists = [];

	menuItemsLists.push({
		delimiter: true,
		className: 'disk-add-menu-section',
		text: "<?= CUtil::JSEscape(Loc::getMessage('DISK_FOLDER_LIST_MENU_SECTION_UPLOAD')) ?>",
	});
	menuItemsLists.push({
		className: "menu-popup-no-icon menu-popup-item-upload-file",
		html: "<span id='menuItemsListsUpload_" + componentId + "'></span><?= CUtil::JSEscape(Loc::getMessage('DISK_FOLDER_LIST_TITLE_UPLOAD_FILE')) ?>",
		onclick: function(){

		}
	});
	<?php if ($arResult['ENABLED_DOCKED_UPLOADER']): ?>
	menuItemsLists.push({
		text: "<?= CUtil::JSEscape(Loc::getMessage('DISK_FOLDER_LIST_TITLE_UPLOAD_FOLDER')) ?>",
		attrs: {
			'aria-label': <?= Json::encode(Loc::getMessage('DISK_FOLDER_LIST_TITLE_UPLOAD_FOLDER_ARIA_LABEL')) ?>,
		},
		dataset: { testid: 'disk-menu-upload-folder' },
		onclick: function(event, popupItem) {
			BX.Disk['FolderListClass_' + componentId].openDockedUploaderFolderPicker();
			popupItem.getMenuWindow().close();
		},
	});
	<?php endif; ?>
	menuItemsLists.push({
		delimiter: true,
		className: 'disk-add-menu-section',
		text: "<?= CUtil::JSEscape(Loc::getMessage('DISK_FOLDER_LIST_MENU_SECTION_CREATE')) ?>",
	});
	menuItemsLists.push({
		text: "<?= CUtil::JSEscape(Loc::getMessage('DISK_FOLDER_LIST_TITLE_ADD_FOLDER')) ?>",
		attrs: {
			'aria-label': <?= Json::encode(Loc::getMessage('DISK_FOLDER_LIST_EMPTY_BLOCK_CREATE_FOLDER')) ?>,
		},
		dataset: { testid: 'disk-menu-create-folder' },
		onclick: function(){
			BX.Disk['FolderListClass_<?= $component->getComponentId() ?>'].createFolder();
		}
	});

	const documentItems = new Map();
	<?
	if (!empty($arResult['DOCUMENT_HANDLERS']))
	{
		foreach ($arResult['DOCUMENT_HANDLERS'] as $handler)
		{ ?>
			documentItems.set(<?= Json::encode($handler['code']) ?>, {
				text: "<?= CUtil::JSEscape($handler['name']) ?>",
				items: [
					{
						text: "<?=CUtil::JSEscape(Loc::getMessage('DISK_FOLDER_MW_CREATE_TYPE_DOC')) ?>",
						onclick: function(event, popupItem){
							BX.Disk['FolderListClass_<?= $component->getComponentId() ?>'].runCreatingFile('docx', '<?=$handler['code']?>', popupItem, null, <?=Json::encode($handler['supportsUnifiedLink'])?>);
						}
					},
					{
						text: "<?=CUtil::JSEscape(Loc::getMessage('DISK_FOLDER_MW_CREATE_TYPE_XLS')) ?>",
						onclick: function(event, popupItem){
							BX.Disk['FolderListClass_<?= $component->getComponentId() ?>'].runCreatingFile('xlsx', '<?=$handler['code']?>', popupItem, null, <?=Json::encode($handler['supportsUnifiedLink'])?>);
						}

					},
					{
						text: "<?=CUtil::JSEscape(Loc::getMessage('DISK_FOLDER_MW_CREATE_TYPE_PPT')) ?>",
						onclick: function(event, popupItem){
							BX.Disk['FolderListClass_<?= $component->getComponentId() ?>'].runCreatingFile('pptx', '<?=$handler['code']?>', popupItem, null, <?=Json::encode($handler['supportsUnifiedLink'])?>);
						}
					}
				]
			});
		<? }
	?>
	<?
	}
	?>

	if (documentItems.has('onlyoffice'))
	{
		menuItemsLists.push(documentItems.get('onlyoffice'));
		documentItems.delete('onlyoffice');
	}

	<?php
	if(\Bitrix\Disk\Document\Flipchart\Configuration::isBoardsEnabled())
	{
	?>
	menuItemsLists.push({
		text: "<?= CUtil::JSEscape(Loc::getMessage('DISK_FOLDER_LIST_TITLE_ADD_BOARD')) ?>",
		onclick: function(event, popupItem){
			popupItem.getMenuWindow().close();
			var newTab = window.open('', '_blank');
			BX.Disk['FolderListClass_<?= $component->getComponentId() ?>'].runCreatingFile('board', 'l', null, response => {
				BX.UI.Analytics.sendData({
					event: 'create',
					tool: 'boards',
					category: 'boards',
					c_element: 'disk_page',
				});
				if (response.openUrl) {
					newTab.location.href = response.openUrl;
				} else {
					newTab?.close();
				}
			}, false, () => {
				newTab?.close();
			});
		}
	});
	<?php
	}
	?>

	for (const code of ['gdrive', 'onedrive', 'office365'])
	{
		if (documentItems.has(code))
		{
			menuItemsLists.push(documentItems.get(code));
			documentItems.delete(code);
		}
	}

	const localDocumentItem = documentItems.get('l');
	documentItems.delete('l');
	menuItemsLists.push(...documentItems.values());
	if (localDocumentItem)
	{
		menuItemsLists.push(localDocumentItem);
	}

	<? if (empty($arResult['IS_TRASH_MODE']))
		{
			?>
				if (addButton)
				{
					var buttonRect = addButton.getBoundingClientRect();
					// The menu id is per instance: BX.PopupMenu.create returns the already
					// registered menu for a known id, so a shared id would give the slider the
					// menu of the page. The upload entry names its owner, because the popup
					// itself is rendered in body, outside the container of the instance.
					var uploadItemId = 'menuItemsListsUpload_' + componentId;
					var menu = BX.PopupMenu.create(
						"popupMenuAdd_" + componentId,
						addButton,
						menuItemsLists,
						{
							closeByEsc: true,
							animation: false,
							focusTrap: { initialFocus: 'container' },
							ariaLabel: <?= Json::encode(Loc::getMessage('DISK_FOLDER_LIST_TITLE_ADD_COMPLEX')) ?>,
							offsetLeft: buttonRect.width / 2,
							angle: true,
							events: {
								onPopupShow: function() {
									addButton.setAttribute('aria-expanded', 'true');
									BX.onCustomEvent(window, 'onDiskUploadPopupShow', [BX(uploadItemId).parentNode, componentId]);
								},
								onPopupClose: function() {
									addButton.setAttribute('aria-expanded', 'false');
									BX.onCustomEvent(window, 'onDiskUploadPopupClose', [BX(uploadItemId).parentNode, componentId]);
								},
							},
						}
					);

					BX.bind(addButton, "click", function()	{
						if (!BX.hasClass(addButton, 'ui-btn-disabled'))
						{
							menu.popupWindow.show();
						}
					});
				}
			<?
		}
	?>

	BX.bind(BX("bx-disk-destroy-btn"), "click", function()	{
		BX.Disk['FolderListClass_<?= $component->getComponentId() ?>'].openConfirmEmptyTrash();
	});
});
BX.ready(() => {
	const collabImagePath = '<?=$arResult['STORAGE']['AVATAR']?>' || null;
	const collabName = '<?=CUtil::JSEscape($arResult['STORAGE']['NAME'])?>';
	const ownerId = '<?=$arResult['STORAGE']['ID']?>';
	const avatar = new BX.UI.AvatarHexagonGuest({
		size: 41,
		userName: collabName.toUpperCase(),
		userpicPath: collabImagePath,
	});
	avatar.renderTo(BX('disk-collab-icon-' + ownerId));

	BX.Reflection.namespace('BX.Disk.Folder.List.Bizproc');
	BX.Disk.Folder.List.Bizproc.showTemplates = (params) => {
		if (
			!BX.Type.isPlainObject(params)
			|| !BX.Type.isStringFilled(params.documentType)
			|| !BX.Type.isStringFilled(params.documentId)
		)
		{
			return;
		}

		const starter = BX.Reflection.getClass(BX.Bizproc.Workflow.Starter);
		if (!starter)
		{
			return;
		}

		starter.showTemplates(
			{ signedDocumentType: params.documentType, signedDocumentId: params.documentId },
			{
				callback: () => {
					if (!BX.Type.isStringFilled(params.gridId) || !BX.Type.isStringFilled(params.rowId))
					{
						return;
					}

					if (BX.Main.gridManager)
					{
						const grid = BX.Main.gridManager.getById(params.gridId);
						const row = (grid && grid.instance) ? grid.instance.getRows().getById(params.rowId) : null;
						if (row)
						{
							row.closeActionsMenu();
						}
					}

					if (BX.Main.tileGridManager)
					{
						const instance = BX.Main.tileGridManager.getInstanceById(params.gridId);
						const item = instance ? instance.getItem(params.rowId) : null;
						if (item)
						{
							item.destroyActionsMenu();
						}
					}
				},
			}
		);
	};
});
</script>

<?
$APPLICATION->IncludeComponent('bitrix:disk.help.network.drive','');

global $USER;
if(
	Bitrix24Manager::isEnabled()
)
{
	?>
	<div id="bx-bitrix24-business-tools-info" style="display: none; width: 600px; margin: 9px;">
		<? $APPLICATION->IncludeComponent('bitrix:bitrix24.business.tools.info', '', array()); ?>
	</div>
	<script>
	BX.message({
		disk_restriction: <?= (!Bitrix24Manager::checkAccessEnabled('disk', $USER->getId())? 'true' : 'false') ?>
	});
	</script>
	<?
		$APPLICATION->IncludeComponent("bitrix:bitrix24.limit.lock", "");
	?>
<?
}

$APPLICATION->includeComponent("bitrix:spotlight", "", array(
	"ID" => "disk-view-mod2e-feature",
	"JS_OPTIONS" => array(
		"targetElement" => ".disk-folder-list-view",
		"content" => Loc::getMessage("DISK_FOLDER_LIST_SPOTLIGHT_VIEW_MODE"),
		"targetVertex" => "middle-center",
	)
));
?>

<?php
$showObject = $arResult['SHOW_OBJECT'] ?? null;
$showObjectType = $showObject['type'] ?? null;

if ($showObjectType === 'file')
{
	$attributes = $showObject['attributes'] ?? null;

	if (is_string($attributes) && $attributes !== '')
	{?>
		<span id="showObject" <?= $attributes ?>></span>
		<?php
	}
}
?>

<script>
	BX.Disk.UrlCleaner.cleanUrl(window.location, window.history, [
		/^show_object_code$/,
	]);
</script>

<?php
// The hint about the section of restrictions lives on this page rather than in the section itself:
// the section has not been opened yet, and that is the whole point of the onboarding. The page has
// already been told whom to offer it to - `false` is an administrator who has the section and has
// not been offered it; `null` and `true` leave the page exactly as it was.
if (($arResult['IS_QUOTA_ONBOARDING_SHOWN'] ?? null) === false)
{
	Extension::load('disk.restrictions-onboarding');
	// The hint offers the way into the section only when there is one: on a tariff without the
	// section the entry of the menu carries no URL, and the hint is left to speak alone.
	$onboardingOptions = [];
	if (($arResult['RESTRICTIONS_MENU_ENTRY']['URL'] ?? null) !== null)
	{
		$onboardingOptions['sectionUrl'] = $arResult['RESTRICTIONS_MENU_ENTRY']['URL'];
	}
	?>
	<script>
		BX.ready(() => {
			BX.Disk.RestrictionsOnboarding.show(<?= Json::encode((object)$onboardingOptions) ?>);
		});
	</script>
	<?php
}
