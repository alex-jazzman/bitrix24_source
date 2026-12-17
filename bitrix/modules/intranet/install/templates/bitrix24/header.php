<?
/** @global CMain $APPLICATION */
/** @global CUser $USER */

use Bitrix\Intranet\Integration\Templates\Air\AirTemplate;
use Bitrix\Intranet\Integration\Templates\Air\HighContrast;
use Bitrix\Intranet\Internal\Integration\AiAssistant\MartaService;
use Bitrix\Main\Composite\StaticArea;
use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\ModuleManager;
use Bitrix\Main\Page\Asset;
use Bitrix\Main\Page\AssetMode;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

$asset = Asset::getInstance();

// Performance optimization for sliders
if (isset($_GET['IFRAME']) && $_GET['IFRAME'] === 'Y' && !isset($_GET['SONET']))
{
	$asset->addCss(SITE_TEMPLATE_PATH . '/src/css/typography.css', true);
	$asset->addCss(SITE_TEMPLATE_PATH . '/src/css/standalone/iframe-scrollbar.css', true);

	if (Loader::includeModule('intranet'))
	{
		AirTemplate::registerHighContrastApi($asset, SITE_TEMPLATE_PATH);
		if (HighContrast::isEnabled())
		{
			AirTemplate::registerHighContrastAssets($asset, SITE_TEMPLATE_PATH);
			AirTemplate::applyHighContrastContext($asset, SITE_TEMPLATE_PATH);
		}
	}

	return;
}

$request = \Bitrix\Main\Context::getCurrent()->getRequest();
$isSearchTitleRequest = !empty($request->get('ajax_call'));
if ($request->isAjaxRequest() && !$isSearchTitleRequest)
{
	return;
}

// Live Feed Ajax
if (isset($_GET['RELOAD']) && $_GET['RELOAD'] == 'Y')
{
	return;
}

Loader::includeModule('intranet');
AirTemplate::registerHighContrastApi($asset, SITE_TEMPLATE_PATH);

if (
	ModuleManager::isModuleInstalled('timeman')
	&& \Bitrix\Main\UI\Extension::getConfig('timeman.manual-day-report') !== null
)
{
	\Bitrix\Main\UI\Extension::load('timeman.manual-day-report');
}

\Bitrix\Main\UI\Extension::load([
	'intranet.sidepanel.air',
	'intranet.skip-to-content',
	'socialnetwork.slider',
	'calendar.sliderloader',
	'ui.counter',
	'ui.buttons',
	'ui.icon-set.solid',
	'ui.icon-set.outline',
]);

// per-user assets are safe here: the composite cache is per-user too
$isHighContrast = HighContrast::isEnabled();
if ($isHighContrast)
{
	AirTemplate::registerHighContrastAssets($asset, SITE_TEMPLATE_PATH);
	AirTemplate::applyHighContrastContext($asset, SITE_TEMPLATE_PATH);
}

$isBitrix24Cloud = ModuleManager::isModuleInstalled('bitrix24');
$showAiAssistantHeaderButton = MartaService::shouldShowBitrixGpt();

$isCompositeMode = defined('USE_HTML_STATIC_CACHE');
$isIndexPage =
	$APPLICATION->GetCurPage(true) === SITE_DIR . 'stream/index.php' ||
	$APPLICATION->GetCurPage(true) === SITE_DIR . 'index.php' ||
	(defined('BITRIX24_INDEX_PAGE') && constant('BITRIX_INDEX_PAGE') === true)
;

if ($isIndexPage)
{
	if (!defined('BITRIX24_INDEX_PAGE'))
	{
		define('BITRIX24_INDEX_PAGE', true);
	}

	if ($isCompositeMode)
	{
		define('BITRIX24_INDEX_COMPOSITE', true);
	}
}

if (defined('AIR_TEMPLATE_HIDE_CHAR_BAR') && !defined('BX_IM_FULLSCREEN'))
{
	define('BX_IM_FULLSCREEN', true);
}

Loc::loadMessages(__DIR__ . '/site_template.php');

?><!DOCTYPE html>
<html lang="<?=AirTemplate::getLang()?>"<?=$isHighContrast ? ' class="' . HighContrast::getHtmlClass() . '"' : ''?>>
<head>
<? if ($isBitrix24Cloud): ?>
<meta name="apple-itunes-app" content="app-id=561683423">
<link rel="icon" href="<?= SITE_TEMPLATE_PATH ?>/src/images/favicons/favicon.ico" sizes="32x32">
<link rel="icon" href="<?= SITE_TEMPLATE_PATH ?>/src/images/favicons/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="<?= SITE_TEMPLATE_PATH ?>/src/images/favicons/apple-touch-icon.png">
<? endif ?>
<meta name="viewport" content="width=device-width, initial-scale=1.0, shrink-to-fit=no"><?

$APPLICATION->showHead(false);
$asset->addCss(SITE_TEMPLATE_PATH . '/dist/bitrix24.bundle.css', true);
$asset->addJs(SITE_TEMPLATE_PATH . '/dist/bitrix24.bundle.js', true);

AirTemplate::showHeadAssets();

$layoutMode = \Bitrix\Intranet\UI\LeftMenu\Menu::isCollapsed() ? ' menu-collapsed-mode' : '';
$bodyClasses = AirTemplate::getBodyClasses($isHighContrast);

?>
<title><? if (!$isCompositeMode) $APPLICATION->showTitle() ?></title>
</head>
<body class="<?= $bodyClasses ?>" <?= AirTemplate::getBodyAttributes($isHighContrast) ?>><?
	AirTemplate::restoreRightPanelBodyState();
	AirTemplate::showBodyAssets();
	$frame = new StaticArea('title');
	$frame->startDynamicArea();
		?><script data-skip-moving="true">
			document.title = "<? AirTemplate::showJsTitle() ?>";
			document.body.classList.add(<?= AirTemplate::getCompositeBodyClasses() ?>);
		</script><?
	$frame->finishDynamicArea();
?>
<div id="a11y-slider-container" style="display: contents"></div>
<div class="root<?= $layoutMode ?> js-app">
	<? if ((!$isBitrix24Cloud || $USER->isAdmin()) && !defined('SKIP_SHOW_PANEL')): ?>
	<div id="panel"><? $APPLICATION->showPanel() ?></div>
	<? endif ?>
	<div class="app__left-menu js-app__left-menu --air-context-blurred-bg">
		<? $APPLICATION->includeComponent(
			'bitrix:menu',
			'left_vertical',
			[
				'ROOT_MENU_TYPE' => (
				file_exists($_SERVER['DOCUMENT_ROOT'] . SITE_DIR . '.superleft.menu_ext.php')
					? 'superleft'
					: 'top'
				),
				'MENU_CACHE_TYPE' => 'Y',
				'MENU_CACHE_TIME' => '604800',
				'MENU_CACHE_USE_GROUPS' => 'N',
				'MENU_CACHE_USE_USERS' => 'Y',
				'CACHE_SELECTED_ITEMS' => 'N',
				'MENU_CACHE_GET_VARS' => [],
				'MAX_LEVEL' => '1',
				'USE_EXT' => 'Y',
				'DELAY' => 'N',
				'ALLOW_MULTI_SELECT' => 'N',
				'ADD_ADMIN_PANEL_BUTTONS' => 'N',
			],
			false
		) ?>
	</div>
	<header class="app__header" id="app-header">
		<div class="air-header --air-context-blurred-bg<?= IsAmPmMode() ? ' --12-hour-format' : '' ?>" id="header">
			<button class="air-header__burger --ui-hoverable" id="air-header-burger" type="button" aria-label="Menu">
				<span class="air-header__burger-icon"></span>
				<span class="air-header__burger-counter"></span>
			</button>
			<div class="air-header__menu" id="air-header-menu"><?
				$headerArea = new StaticArea('header-menu');
				$headerArea->setContainerId('air-header-menu');
				$headerArea->setAssetMode(AssetMode::STANDARD);
				$headerArea->startDynamicArea();
				$headerArea->setStub('');

				$APPLICATION->showViewContent('above_pagetitle');
				// $APPLICATION->showViewContent('main-navigation');
				$APPLICATION->includeComponent(
					'bitrix:menu',
					'top_horizontal',
					[
						'ROOT_MENU_TYPE' => 'left',
						'CHILD_MENU_TYPE' => 'sub',
						'MENU_CACHE_TYPE' => 'N',
						'MENU_CACHE_TIME' => '604800',
						'MENU_CACHE_USE_GROUPS' => 'N',
						'MENU_CACHE_USE_USERS' => 'Y',
						'CACHE_SELECTED_ITEMS' => 'Y',
						'MENU_CACHE_GET_VARS' => [],
						'MAX_LEVEL' => '3',
						'USE_EXT' => 'Y',
						'DELAY' => 'N',
						'ALLOW_MULTI_SELECT' => 'N',
						'ADD_ADMIN_PANEL_BUTTONS' => 'N',
					],
					false
				);

				$APPLICATION->showViewContent('inline-scripts');

				$headerArea->finishDynamicArea();
				?>
			</div>
			<div class="air-header__personal-info"><?php
				$APPLICATION->includeComponent('bitrix:intranet.search.title', 'air', [
					'CHECK_DATES' => 'N',
					'SHOW_OTHERS' => 'N',
					'TOP_COUNT' => 7,
					'CATEGORY_0_TITLE' => Loc::getMessage('BITRIX24_SEARCH_EMPLOYEE'),
					'CATEGORY_0' => [
						0 => 'custom_users',
					],
					'CATEGORY_1_TITLE' => Loc::getMessage('BITRIX24_SEARCH_PROJECT'),
					'CATEGORY_1' => [
						0 => 'custom_sonetgroups',
					],
					'CATEGORY_2_TITLE' => Loc::getMessage('BITRIX24_SEARCH_PROJECT'),
					'CATEGORY_2' => [
						0 => 'custom_collabs',
					],
					'CATEGORY_3_TITLE' => Loc::getMessage('BITRIX24_SEARCH_MENUITEMS'),
					'CATEGORY_3' => [
						0 => 'custom_menuitems',
					],
					'NUM_CATEGORIES' => '4',
					'CATEGORY_OTHERS_TITLE' => Loc::getMessage('BITRIX24_SEARCH_OTHER'),
					'SHOW_INPUT' => 'N',
					'INPUT_ID' => 'search-textbox-input',
					'CONTAINER_ID' => 'search',
					'USE_LANGUAGE_GUESS' => (LANGUAGE_ID == 'ru') ? 'Y' : 'N',
					]);
				?>
				<div class="air-header__logo">
					<? include(__DIR__ . '/logo.php'); ?>
				</div>
				<div class="air-header__settings-slot" data-testid="header-settings-slot"><?php
				$APPLICATION->IncludeComponent(
					'bitrix:intranet.settings.widget',
					'.default'
				);
				?></div>
				<div class="air-header__buttons"><?php
					$APPLICATION->includeComponent('bitrix:intranet.invitation.widget', 'air', []);
					$APPLICATION->includeComponent(
						$isBitrix24Cloud
							? 'bitrix:bitrix24.license.widget'
							: 'bitrix:intranet.license.widget'
						,
						'air'
					);
					$APPLICATION->includeComponent('bitrix:intranet.helpdesk', 'air', [], false);
					if ($showAiAssistantHeaderButton): ?>
						<div class="air-header__marta-slot" id="air-header-marta-slot"></div>
					<?php endif ?>
				</div>
			</div>
		</div>
	</header>
	<div class="app__avatar" id="avatar-area">
		<?php $APPLICATION->includeComponent('bitrix:intranet.avatar.widget', '', [], false, ['HIDE_ICONS' => 'Y']) ?>
	</div>
	<main tabindex="-1" class="app__page" id="page-area"><?
		$dynamicArea = new StaticArea("page-area");
		$dynamicArea->setContainerId('page-area');
		$dynamicArea->setAssetMode(AssetMode::STANDARD);
		$dynamicArea->setStub('<script>BX.Intranet.Bitrix24.Template.getComposite().showLoader()</script>');
		$dynamicArea->startDynamicArea();
		?>
		<div class="page <?$APPLICATION->showProperty('BodyClass');?>">
			<div class="page__header">
				<div class="page__menu"><? $APPLICATION->showViewContent('page_menu') ?></div>
				<div class="page__toolbar"><? $APPLICATION->includeComponent('bitrix:ui.toolbar', '', []) ?></div>
				<div class="page__actions"><? $APPLICATION->showViewContent('below_pagetitle') ?></div>
			</div>
			<div class="page__workarea">
				<div tabindex="-1" id="air-workarea-content" class="page__workarea-content<?
					$GLOBALS['APPLICATION']->addBufferContent([AirTemplate::class, 'getWorkAreaContent'])?>"><?
