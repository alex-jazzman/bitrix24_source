<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\Context;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\Page\Asset;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;

/** @var CMain $APPLICATION */
/** @var array $arResult */

// Nobody indexes a link handed out to named people. The rule is ours to set: the site
// template note_document_detail calls $APPLICATION->ShowHead(), which prints what is collected
// here.
Asset::getInstance()->addString(
	'<meta name="robots" content="noindex, nofollow, noarchive">',
	true,
);

$APPLICATION->SetTitle(Loc::getMessage('NOTE_PUBLIC_TEMPLATE_PAGE_TITLE'));

// WCAG 3.1.1. The <html> tag belongs to the site template, so the language is put on the element
// from here, above the refusal branch so that both pages carry it. The value is the code of the
// language and not LANGUAGE_ID: on some locales they differ (kz against kk), and an id is not a
// language tag.
$languageCode = (string)(Context::getCurrent()->getLanguageObject()?->getCode() ?? '');
if ($languageCode === '')
{
	$languageCode = defined('LANGUAGE_ID') ? LANGUAGE_ID : '';
}

if ($languageCode !== '')
{
	echo '<script>document.documentElement.lang = ' . CUtil::PhpToJSObject($languageCode) . ';</script>';
}

$error = (array)($arResult['ERROR'] ?? []);
if (!empty($error['TITLE']))
{
	// The refusal page carries no application, and `ui.info.error` draws its title as a plain div. The
	// landmark and the heading are added around it here (WCAG 1.3.1, 2.4.6); the heading repeats the
	// title the visitor already sees, so it is kept out of sight.
	?>
	<main class="note-public-error" data-testid="note-public-error">
		<h1 class="note-public-error-title"><?= htmlspecialcharsbx((string)$error['TITLE']) ?></h1>
		<?php
		$APPLICATION->IncludeComponent(
			'bitrix:ui.info.error',
			'',
			[
				'TITLE' => (string)$error['TITLE'],
				'DESCRIPTION' => (string)($error['DESCRIPTION'] ?? ''),
			]
		);
		?>
	</main>
	<?php

	return;
}

Extension::load('note.app');

$mountId = 'note-public-app';
$routerBase = (string)($arResult['ROUTER_BASE'] ?? '/note/');
$initialCollectionsJson = Json::encode($arResult['INITIAL_COLLECTIONS'] ?? null);
$sidebarOptionsJson = Json::encode($arResult['SIDEBAR_OPTIONS'] ?? null);
$pullConfigJson = Json::encode($arResult['PULL_CONFIG'] ?? null);
$isMobile = !empty($arResult['IS_MOBILE']);
$passwordRequired = !empty($arResult['PASSWORD_REQUIRED']);
$markdownIoEnabled = !empty($arResult['MARKDOWN_IO_ENABLED']);
$diskAttachmentsEnabled = !empty($arResult['DISK_ATTACHMENTS_ENABLED']);
$treeBranchesRenameEnabled = !empty($arResult['TREE_BRANCHES_RENAME_ENABLED']);
$htmlViewerMaxSize = (int)($arResult['HTML_VIEWER_MAX_SIZE'] ?? 0);
$theme = ($arResult['THEME'] ?? 'light') === 'dark' ? 'dark' : 'light';
$themeContextClass = $theme === 'dark' ? '--ui-context-content-dark' : '--ui-context-content-light';

// The viewport of the page, and not of a mobile entry into it. IS_MOBILE is raised by the address of
// the request (the /mobile/ prefix), which an ordinary public link never carries - yet that link is
// most often opened from a phone. Without this tag a mobile browser lays the page out in a wide
// virtual viewport, the application's matchMedia threshold never fires and the visitor gets the
// desktop layout on a phone screen. The tag belongs to every visitor, so it is printed above the
// mobile branch and independently of it.
Asset::getInstance()->addString(
	'<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
	true,
);
?>
<div class="note-editor-page" data-testid="note-public-page">
	<div id="<?= htmlspecialcharsbx($mountId) ?>" class="note-editor-app <?= htmlspecialcharsbx($themeContextClass) ?>" data-testid="note-public-app"></div>
</div>
<script>
	BX.ready(() => {
		const app = new BX.Note.App.NoteApp();
		// The application is mounted in every case: the sidebar is a half-empty skeleton with no
		// real data and the content area is empty until the visitor is through the password.
		app.mount('#<?= CUtil::JSEscape($mountId) ?>', {
			routerBase: '<?= CUtil::JSEscape($routerBase) ?>',
			isPublicMode: true,
			directLink: 'N',
			documentId: 0,
			initialCollections: <?= $initialCollectionsJson ?>,
			sidebarOptions: <?= $sidebarOptionsJson ?>,
			isMobile: <?= $isMobile ? 'true' : 'false' ?>,
			passwordRequired: <?= $passwordRequired ? 'true' : 'false' ?>,
			pullConfig: <?= $pullConfigJson ?>,
			markdownIoEnabled: <?= $markdownIoEnabled ? 'true' : 'false' ?>,
			diskAttachmentsEnabled: <?= $diskAttachmentsEnabled ? 'true' : 'false' ?>,
			treeBranchesRenameEnabled: <?= $treeBranchesRenameEnabled ? 'true' : 'false' ?>,
			htmlViewerMaxSize: <?= $htmlViewerMaxSize ?>,
			theme: '<?= CUtil::JSEscape($theme) ?>',
		});
	});
</script>
