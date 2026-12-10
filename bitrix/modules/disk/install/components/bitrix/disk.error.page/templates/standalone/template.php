<?php
use Bitrix\Disk\Internal\Service\UnifiedLink\Render\ErrorPageState;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\UI\Extension;
use Bitrix\UI\Buttons\AirButtonStyle;
use Bitrix\UI\Buttons\Button;
use Bitrix\UI\Buttons\Tag;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true) die();
/** @var array $arParams */
/** @var array $arResult */
/** @global CMain $APPLICATION */
/** @var CBitrixComponentTemplate $this */
/** @var \Bitrix\Disk\Internals\BaseComponent $component */

$errorPageTemplatePath = '/bitrix/components/bitrix/disk.error.page/templates/.default';
$accessCardTemplatePath = '/bitrix/components/bitrix/disk.external.link/templates/.default';

Loc::loadMessages($_SERVER['DOCUMENT_ROOT'] . $errorPageTemplatePath . '/template.php');

include $_SERVER['DOCUMENT_ROOT'] . $accessCardTemplatePath . '/access-page.php';

$isEditNotSupported = ($arResult['STATE'] ?? null) === ErrorPageState::EditNotSupported->value;
$isEditFormatNotSupported = ($arResult['STATE'] ?? null) === ErrorPageState::EditFormatNotSupported->value;
$isHtmlSessionBusy = ($arResult['STATE'] ?? null) === ErrorPageState::HtmlSessionBusy->value;
$viewUrl = $isHtmlSessionBusy && is_string($arResult['VIEW_URL'] ?? null)
	? $arResult['VIEW_URL']
	: null;
$isAdmin = $isEditNotSupported && ($arResult['IS_ADMIN'] ?? false) === true;
$settingsUrl = $isAdmin && is_string($arResult['SETTINGS_URL'] ?? null)
	? $arResult['SETTINGS_URL']
	: null;

$extensions = [
	'ui.design-tokens',
	'ui.design-tokens.air',
	'ui.fonts.opensans',
];
if ($showExternalHeader || $settingsUrl !== null)
{
	$extensions[] = 'ui.buttons';
}
elseif ($viewUrl !== null)
{
	$extensions[] = 'ui.buttons';
}
if ($isEditNotSupported || $isEditFormatNotSupported)
{
	$extensions[] = 'disk.url-cleaner';
}

Extension::load($extensions);

$APPLICATION->SetAdditionalCSS($accessCardTemplatePath . '/access-card.css');
if ($showExternalHeader)
{
	// The header markup is styled by the external page stylesheet.
	$APPLICATION->SetAdditionalCSS($accessCardTemplatePath . '/style.css');
}

$langId = LANGUAGE_ID;

$illustration = $accessCardTemplatePath . '/images/access-lock.png';
$mode = 'denied';
$slotHtml = '';

if ($isHtmlSessionBusy)
{
	$illustration = '';
	$title = Loc::getMessage('DISK_ERROR_PAGE_STANDALONE_HTML_BUSY_TITLE');
	$description = Loc::getMessage('DISK_ERROR_PAGE_STANDALONE_HTML_BUSY_DESCRIPTION');
	$mode = 'action';

	if ($viewUrl !== null)
	{
		/** @var callable $applyAirStyle */
		include $_SERVER['DOCUMENT_ROOT'] . $accessCardTemplatePath . '/access-button.php';

		$viewButton = new Button([
			'text' => Loc::getMessage('DISK_ERROR_PAGE_STANDALONE_HTML_BUSY_ACTION'),
			'tag' => Tag::LINK,
			'link' => $viewUrl,
		]);
		$applyAirStyle($viewButton, AirButtonStyle::FILLED);
		$viewButton
			->addClass('ui-btn-xl')
			->addClass('--wide')
			->addAttribute('data-testid', 'disk-error-page-view-btn')
		;
		$slotHtml = $viewButton->render(false);
	}
}
elseif ($isEditNotSupported || $isEditFormatNotSupported)
{
	$illustration = '';
	$title = Loc::getMessage('DISK_ERROR_PAGE_STANDALONE_EDIT_NOT_SUPPORTED_TITLE');
	$description = $isEditFormatNotSupported
		? Loc::getMessage('DISK_ERROR_PAGE_STANDALONE_EDIT_FORMAT_NOT_SUPPORTED_DESCRIPTION')
		: Loc::getMessage(
			$isAdmin
				? 'DISK_ERROR_PAGE_STANDALONE_EDIT_NOT_SUPPORTED_ADMIN_DESCRIPTION'
				: 'DISK_ERROR_PAGE_STANDALONE_EDIT_NOT_SUPPORTED_USER_DESCRIPTION',
		)
	;
	$mode = 'action';

	if ($settingsUrl !== null)
	{
		/** @var callable $applyAirStyle */
		include $_SERVER['DOCUMENT_ROOT'] . $accessCardTemplatePath . '/access-button.php';

		$settingsButton = new Button([
			'text' => Loc::getMessage('DISK_ERROR_PAGE_STANDALONE_EDIT_NOT_SUPPORTED_ACTION'),
			'tag' => Tag::LINK,
			'link' => $settingsUrl,
		]);
		$applyAirStyle($settingsButton, AirButtonStyle::FILLED);
		$settingsButton
			->addClass('ui-btn-xl')
			->addClass('--wide')
			->addAttribute('target', '_blank')
			->addAttribute('rel', 'noopener')
			->addAttribute('data-testid', 'disk-error-page-settings-btn')
		;
		$slotHtml = $settingsButton->render(false);
	}
}
else
{
	// Own phrases: the _V2 ones of the .default template are shared with its other consumers.
	$titleMessageCode = $arParams['TITLE_MESSAGE_CODE'] ?? null;
	if (!is_string($titleMessageCode) || $titleMessageCode === '')
	{
		$titleMessageCode = 'DISK_ERROR_PAGE_STANDALONE_DENIED_TITLE';
	}
	$title = Loc::getMessage($titleMessageCode) ?: Loc::getMessage('DISK_ERROR_PAGE_STANDALONE_DENIED_TITLE');
	$description = Loc::getMessage('DISK_ERROR_PAGE_STANDALONE_DENIED_DESCRIPTION');
}
$cardTestId = 'disk-error-page-card';
$titleTag = 'h1';
?>
<!DOCTYPE html>
<html lang="<?= LANGUAGE_ID ?>">
<head>
	<?php $APPLICATION->ShowHead(); ?>
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<title><?= htmlspecialcharsbx($title) ?></title>
	<?php if ($isEditNotSupported || $isEditFormatNotSupported): ?>
		<script>
			BX.Disk.UrlCleaner.cleanUrl(window.location, window.history, [/^analytics\[/i]);
		</script>
	<?php endif; ?>
</head>
<body class="<?= $pageBodyClass ?>">
	<?php if ($showExternalHeader): ?>
		<?php include $_SERVER['DOCUMENT_ROOT'] . $accessCardTemplatePath . '/access-header.php'; ?>
	<?php endif; ?>
	<div class="<?= $cardLayoutClass ?>">
		<?php include $_SERVER['DOCUMENT_ROOT'] . $accessCardTemplatePath . '/access-card.php'; ?>
	</div>
</body>
</html>
