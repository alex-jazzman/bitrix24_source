<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\Localization\Loc;
use Bitrix\Main\Page\Asset;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;

$error = (array)($arResult['ERROR'] ?? []);
if (!empty($error['TITLE']))
{
	$APPLICATION->IncludeComponent(
		'bitrix:ui.info.error',
		'',
		[
			'TITLE' => (string)$error['TITLE'],
			'DESCRIPTION' => (string)($error['DESCRIPTION'] ?? ''),
		]
	);

	return;
}

Extension::load('note.app');

// Avatar rules for the chat button, loaded only when the chat is reachable. Position matters: the
// tariff slider below loads its extensions after the mount script, and copying that spot here would
// leave the button unstyled for the first frames.
if (!empty($arResult['AI_CHAT_ENABLED']))
{
	Extension::load('note.ui.ai-chat-avatar');
}

$mountId = 'note-editor-app';
$routerBase = (string)($arResult['ROUTER_BASE'] ?? '/note/');
$isPublicMode = !empty($arResult['IS_PUBLIC_MODE']);
$documentId = (int)($arResult['DOCUMENT_ID'] ?? 0);
$directLink = (string)($arResult['DIRECT_LINK'] ?? 'N');
$initialCollectionsJson = Json::encode($arResult['INITIAL_COLLECTIONS'] ?? null);
$initialFavoritesJson = Json::encode($arResult['INITIAL_FAVORITES'] ?? null);
$hasSubscriptions = !empty($arResult['HAS_SUBSCRIPTIONS']);
$favoritesCount = (int)($arResult['FAVORITES_COUNT'] ?? 0);
$favoritesCountCap = (int)($arResult['FAVORITES_COUNT_CAP'] ?? 0);
$subscriptionsCount = (int)($arResult['SUBSCRIPTIONS_COUNT'] ?? 0);
$subscriptionsCountCap = (int)($arResult['SUBSCRIPTIONS_COUNT_CAP'] ?? 0);
$initialSidebarContextJson = Json::encode($arResult['INITIAL_SIDEBAR_CONTEXT'] ?? null);
$initialWelcomeDocId = (int)($arResult['INITIAL_WELCOME_DOC_ID'] ?? 0);
$sidebarOptionsJson = Json::encode($arResult['SIDEBAR_OPTIONS'] ?? null);
$isMobile = !empty($arResult['IS_MOBILE']);
$tariffSliderCode = (string)($arResult['TARIFF_SLIDER_CODE'] ?? '');
$notificationsEnabled = !empty($arResult['NOTIFICATIONS_ENABLED']);
$sharedTreeEnabled = !empty($arResult['SHARED_TREE_ENABLED']);
$sharedUnreadCount = (int)($arResult['SHARED_UNREAD_COUNT'] ?? 0);
$sharedUnreadCountCap = (int)($arResult['SHARED_UNREAD_COUNT_CAP'] ?? 0);
$sharedCount = isset($arResult['SHARED_COUNT']) ? (string)(int)$arResult['SHARED_COUNT'] : 'null';
$sharedCountCap = (int)($arResult['SHARED_COUNT_CAP'] ?? 0);
$externalAccessEnabled = !empty($arResult['EXTERNAL_ACCESS_ENABLED']);
$diskAttachmentsEnabled = !empty($arResult['DISK_ATTACHMENTS_ENABLED']);
$videoEmbedLinkEnabled = !empty($arResult['VIDEO_EMBED_LINK_ENABLED']);
$interactiveBlockAiEnabled = !empty($arResult['INTERACTIVE_BLOCK_AI_ENABLED']);
$interactiveBlockPresetsJson = Json::encode(
	is_array($arResult['INTERACTIVE_BLOCK_PRESETS'] ?? null) ? $arResult['INTERACTIVE_BLOCK_PRESETS'] : [],
);
$templatesEnabled = !empty($arResult['TEMPLATES_ENABLED']);
$treeBranchesRenameEnabled = !empty($arResult['TREE_BRANCHES_RENAME_ENABLED']);
$htmlViewerMaxSize = (int)($arResult['HTML_VIEWER_MAX_SIZE'] ?? 0);
$aiChatEnabled = !empty($arResult['AI_CHAT_ENABLED']);
$aiChatName = (string)($arResult['AI_CHAT_NAME'] ?? '');
$aiEditorEnabled = !empty($arResult['AI_EDITOR_ENABLED']);
$aiEditorImageEnabled = !empty($arResult['AI_EDITOR_IMAGE_ENABLED']);
$aiEditorName = (string)($arResult['AI_EDITOR_NAME'] ?? '');
$aiEditorCategory = (string)($arResult['AI_EDITOR_CATEGORY'] ?? '');
$aiEditorReadonlyCategory = (string)($arResult['AI_EDITOR_READONLY_CATEGORY'] ?? '');
$theme = ($arResult['THEME'] ?? 'light') === 'dark' ? 'dark' : 'light';
$themeContextClass = $theme === 'dark' ? '--ui-context-content-dark' : '--ui-context-content-light';
$documentFullWidth = !empty($arResult['DOCUMENT_FULL_WIDTH']);
$htmlViewHintSeen = !empty($arResult['HTML_VIEW_HINT_SEEN']);
// Painted with the page, like the theme context: the document column is at its saved width in the
// first frame instead of snapping out of the 1000px default once the app mounts.
$documentWidthClass = $documentFullWidth ? ' note-editor-app--full-width' : '';

\CJSCore::Init(['helper']);

// Printed for every hit, not only for the /mobile/ entry: a phone browser opening /note/ directly lays
// the page out in a wide virtual viewport without it, and the app's matchMedia threshold never fires.
Asset::getInstance()->addString(
	'<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
	true,
);

if ($isMobile)
{
	// The first frame belongs to the browser, not to the app: the context of the theme reaches the
	// root of the document only once the app has mounted, and until then the root is white - which is
	// what the reader sees in a dark theme while the page is on its way. The literal repeats the token
	// because nothing has defined the token on the root yet; as soon as the context arrives, the token
	// wins and the literal is never read again.
	$earlyBackground = $theme === 'dark' ? '#262626' : '#FFFFFF';
	Asset::getInstance()->addString(
		'<style>html,body{background-color:var(--ui-color-bg-content-primary,' . $earlyBackground . ');}</style>',
		true,
	);

	// Mobile app bridge: CMobile::Init() attaches bitrix_mobile.js / mobile_lib.js
	// (which define window.BXMobileApp / app) and mobile_tools exposes BX.MobileTools,
	// so portal links and task/user mentions open natively instead of the OS browser.
	// The bare note site template omits the mobile bootstrap, so we do it here.
	if (\Bitrix\Main\Loader::includeModule('mobileapp') && !defined('SKIP_MOBILEAPP_INIT'))
	{
		\CMobile::Init();
	}
	\CJSCore::Init(['mobile_tools']);
}

$APPLICATION->SetTitle(Loc::getMessage('NOTE_EDITOR_TEMPLATE_PAGE_TITLE'));
?>
<div class="note-editor-page">
	<div id="<?= htmlspecialcharsbx($mountId) ?>" class="note-editor-app <?= htmlspecialcharsbx($themeContextClass . $documentWidthClass) ?>"></div>
</div>
<script>
	BX.ready(() => {
		const app = new BX.Note.App.NoteApp();
		app.mount('#<?= CUtil::JSEscape($mountId) ?>', {
			routerBase: '<?= CUtil::JSEscape($routerBase) ?>',
			isPublicMode: <?= $isPublicMode ? 'true' : 'false' ?>,
			directLink: '<?= CUtil::JSEscape($directLink) ?>',
			documentId: <?= $documentId ?>,
			initialCollections: <?= $initialCollectionsJson ?>,
			initialFavorites: <?= $initialFavoritesJson ?>,
			hasSubscriptions: <?= $hasSubscriptions ? 'true' : 'false' ?>,
			favoritesCount: <?= $favoritesCount ?>,
			favoritesCountCap: <?= $favoritesCountCap ?>,
			subscriptionsCount: <?= $subscriptionsCount ?>,
			subscriptionsCountCap: <?= $subscriptionsCountCap ?>,
			initialSidebarContext: <?= $initialSidebarContextJson ?>,
			initialWelcomeDocId: <?= $initialWelcomeDocId ?>,
			sidebarOptions: <?= $sidebarOptionsJson ?>,
			isMobile: <?= $isMobile ? 'true' : 'false' ?>,
			notificationsEnabled: <?= $notificationsEnabled ? 'true' : 'false' ?>,
			sharedTreeEnabled: <?= $sharedTreeEnabled ? 'true' : 'false' ?>,
			sharedUnreadCount: <?= $sharedUnreadCount ?>,
			sharedUnreadCountCap: <?= $sharedUnreadCountCap ?>,
			sharedCount: <?= $sharedCount ?>,
			sharedCountCap: <?= $sharedCountCap ?>,
			externalAccessEnabled: <?= $externalAccessEnabled ? 'true' : 'false' ?>,
			diskAttachmentsEnabled: <?= $diskAttachmentsEnabled ? 'true' : 'false' ?>,
			videoEmbedLinkEnabled: <?= $videoEmbedLinkEnabled ? 'true' : 'false' ?>,
			interactiveBlockAiEnabled: <?= $interactiveBlockAiEnabled ? 'true' : 'false' ?>,
			interactiveBlockPresets: <?= $interactiveBlockPresetsJson ?>,
			templatesEnabled: <?= $templatesEnabled ? 'true' : 'false' ?>,
			treeBranchesRenameEnabled: <?= $treeBranchesRenameEnabled ? 'true' : 'false' ?>,
			htmlViewerMaxSize: <?= $htmlViewerMaxSize ?>,
			aiChatEnabled: <?= $aiChatEnabled ? 'true' : 'false' ?>,
			aiChatName: '<?= CUtil::JSEscape($aiChatName) ?>',
			aiEditorEnabled: <?= $aiEditorEnabled ? 'true' : 'false' ?>,
			aiEditorImageEnabled: <?= $aiEditorImageEnabled ? 'true' : 'false' ?>,
			aiEditorName: '<?= CUtil::JSEscape($aiEditorName) ?>',
			aiEditorCategory: '<?= CUtil::JSEscape($aiEditorCategory) ?>',
			aiEditorReadonlyCategory: '<?= CUtil::JSEscape($aiEditorReadonlyCategory) ?>',
			theme: '<?= CUtil::JSEscape($theme) ?>',
			documentFullWidth: <?= $documentFullWidth ? 'true' : 'false' ?>,
			htmlViewHintSeen: <?= $htmlViewHintSeen ? 'true' : 'false' ?>,
			tariffBlocked: <?= $tariffSliderCode !== '' ? 'true' : 'false' ?>,
		});
	});
</script>
<?php
if ($tariffSliderCode !== '')
{
	// Tariff/tool blocks access: the interface stays mounted underneath while the
	// tariff slider opens on top. On desktop, closing the slider redirects the user
	// away. On mobile we intentionally skip the redirect: navigating the webview to
	// the portal root escapes into the external OS browser, so we leave the user on
	// the (blocked) page instead.
	Extension::load(['main.sidepanel', 'ui.info-helper']);
	?>
	<script>
		BX.ready(() => {
			<?php if (!$isMobile): ?>
			BX.addCustomEvent('SidePanel.Slider:onCloseComplete', () => {
				window.location.replace('/');
			});
			<?php endif; ?>
			BX.UI.InfoHelper.show('<?= CUtil::JSEscape($tariffSliderCode) ?>', {
				isLimit: true,
				limitAnalyticsLabels: { module: 'note' },
			});
		});
	</script>
	<?php
}
?>
