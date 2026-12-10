<?php

declare(strict_types=1);

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Disk\Internal\Enum\DocumentHeaderElement;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;

/** @var array $arResult */
/** @var CBitrixComponentTemplate $this */
/** @var CMain $APPLICATION */

Extension::load([
	'disk.document-header',
	'ui.buttons',
	'ui.a11y',
	'disk.editor-html',
]);

$APPLICATION->SetPageProperty(
	'BodyClass',
	trim($APPLICATION->GetPageProperty('BodyClass') . ' disk-html-editor-page'),
);

$composition = $arResult['HEADER_COMPOSITION'];
$hasFileChat = in_array(DocumentHeaderElement::BitrixGpt->value, (array)($composition['elements'] ?? []), true)
	&& is_int($composition['fileChat']['fileId'] ?? null)
	&& $composition['fileChat']['fileId'] > 0
	&& $composition['fileChat']['fileId'] === $arResult['SOURCE']['fileId']
;
$portalUrl = (string)$arResult['PORTAL_URL'];
$containerId = 'disk-html-editor-' . $this->randString();
$headerContainerId = 'disk-html-editor-header-' . $this->randString();
$boostContainerId = 'disk-html-editor-boost-' . $this->randString();
?>
<div class="disk-html-editor-shell" data-testid="disk-html-editor-page">
	<header class="disk-html-editor-shell__header">
		<h1 class="disk-html-editor-shell__name"><?= htmlspecialcharsbx((string)$arResult['NAME']) ?></h1>
		<div class="disk-document-header-container" id="<?= $headerContainerId ?>"></div>
	</header>
	<main class="disk-html-editor-shell__content" id="<?= $containerId ?>" data-testid="disk-html-editor"></main>
</div>
<script>
	var hasChatIntent = BX.Disk.consumeHtmlChatIntent(<?= Json::encode($arResult['SOURCE']['fileId']) ?>);
	BX.ready(function() {
		var headerContainer = document.getElementById('<?= $headerContainerId ?>');
		var page = headerContainer.closest('.disk-html-editor-shell');

		var context = {
			adapter: {
				subscribeToSaveStatus: function() {
					return function() {};
				},
				retrySave: function() {
					return Promise.resolve();
				},
				canRetrySave: function() {
					return false;
				},
			},
			boostContainerId: '<?= $boostContainerId ?>',
			logoUrl: <?= Json::encode($portalUrl) ?>,
			editUrl: '',
			sessionBoost: null,
			shouldShowPromoImmediately: false,
			shouldRenderNameAsPageHeading: true,
			composition: <?= Json::encode($composition) ?>,
		};

		var fileChatEntry = null;
		var markHeaderMounted = function() {
			var header = headerContainer.querySelector('[data-testid="disk-document-header"]');
			if (header === null)
			{
				return false;
			}

			page.classList.add('disk-html-editor-shell--header-mounted');

			if (fileChatEntry !== null)
			{
				BX.Disk.mountFileChatHeaderButton(header, fileChatEntry.run);
			}

			return true;
		};

		if (!markHeaderMounted())
		{
			var headerObserver = new MutationObserver(function() {
				if (markHeaderMounted())
				{
					headerObserver.disconnect();
				}
			});

			headerObserver.observe(headerContainer, { childList: true, subtree: true });
		}

		var editorApplication = BX.Disk.HtmlEditorApplication.mount(
			document.getElementById('<?= $containerId ?>'),
			<?= Json::encode($arResult['SOURCE']) ?>,
			{
				busyUrl: <?= Json::encode($arResult['BUSY_URL']) ?>,
				lang: <?= Json::encode((string)LANGUAGE_ID) ?>,
				hasFileChat: <?= Json::encode($hasFileChat) ?>,
				getFileChatEntry: () => fileChatEntry,
			},
		);
		<?php if ($hasFileChat): ?>
		fileChatEntry = BX.Disk.createHtmlFileChatEntry({
			mode: 'editor',
			sourceContext: <?= Json::encode([
				'attachedObjectId' => $arResult['SOURCE']['attachedObjectId'] ?? null,
				'uniqueCode' => $arResult['SOURCE']['uniqueCode'] ?? null,
			]) ?>,
			fileId: <?= Json::encode($composition['fileChat']['fileId']) ?>,
			existingChatId: <?= Json::encode($arResult['FILE_CHAT_ID']) ?>,
			startupResult: editorApplication.startupResult,
			isEditorReady: () => editorApplication.isReady,
			hasIntent: hasChatIntent,
		});
		<?php endif ?>

		context.presentationAdapter = editorApplication.presentationAdapter;

		new BX.Disk.DocumentHeader(headerContainer, context);
	});
</script>
