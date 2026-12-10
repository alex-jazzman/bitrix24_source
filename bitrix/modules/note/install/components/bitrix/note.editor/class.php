<?php

use Bitrix\Main\Context;
use Bitrix\Main\Loader;
use Bitrix\Main\Config\Feature;
use Bitrix\Main\Localization\Loc;
use Bitrix\Note\Internal\Access\AccessController;
use Bitrix\Note\Internal\Access\ActionDictionary;
use Bitrix\Note\Internal\Access\PortalAdmin;
use Bitrix\Note\Internal\Access\Service\CollectionAccessService;
use Bitrix\Note\Internal\Config\Feature\DocumentNotifications;
use Bitrix\Main\Engine\CurrentUser;
use Bitrix\Note\Internal\Integration\AiAssistant\AiChatAvailability;
use Bitrix\Note\Internal\Integration\AiAssistant\EditorCopilotAvailability;
use Bitrix\Note\Internal\Service\App\AppBootstrapContext;
use Bitrix\Note\Internal\Service\App\AppBootstrapService;
use Bitrix\Note\Internal\Service\App\AppMode;
use Bitrix\Note\Internal\Service\License\LicenseService;
use Bitrix\Note\Internal\Service\Sidebar\AccessibleTreeService;
use Bitrix\Note\Internal\Service\Sidebar\DirectOpenContextService;
use Bitrix\Note\Internal\Service\Sidebar\InitialCollectionsService;
use Bitrix\Note\Internal\Service\Sidebar\InitialFavoritesService;
use Bitrix\Note\Internal\Service\Sidebar\InitialSubscriptionsService;
use Bitrix\Note\Internal\Service\Sidebar\WelcomeRedirectService;
use Bitrix\Note\Public\Provider\FavoriteProvider;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

class NoteEditorComponent extends CBitrixComponent
{
	private const THEME_LIGHT = 'light';
	private const THEME_DARK = 'dark';
	private const THEME_REQUEST_PARAM = 'theme';

	public function onPrepareComponentParams($arParams): array
	{
		$arParams['DOCUMENT_ID'] = (int)($arParams['DOCUMENT_ID'] ?? 0);
		$arParams['DIRECT_LINK'] = strtoupper((string)($arParams['DIRECT_LINK'] ?? 'N'));
		if ($arParams['DIRECT_LINK'] !== 'Y')
		{
			$arParams['DIRECT_LINK'] = 'N';
		}

		return parent::onPrepareComponentParams($arParams);
	}

	public function executeComponent(): void
	{
		if (!Loader::includeModule('note'))
		{
			$this->arResult = [
				'ERROR' => [
					'TITLE' => (string)Loc::getMessage('NOTE_EDITOR_COMPONENT_MODULE_NOT_INSTALLED'),
				],
			];
			$this->includeComponentTemplate();

			return;
		}

		// Tariff/tool blocking no longer short-circuits the entry: we always mount the
		// interface (once ACL passes) and open the tariff slider on top of it.
		$blockSliderCode = $this->createLicenseService()->resolveBlockingSliderCode();

		if (!AccessController::getCurrent()->check(ActionDictionary::ACTION_NOTE_ACCESS))
		{
			$this->arResult = [
				'ERROR' => [
					'TITLE' => (string)Loc::getMessage('NOTE_EDITOR_COMPONENT_ACCESS_DENIED'),
				],
			];
			$this->includeComponentTemplate();

			return;
		}

		// A tariff/tool block mounts the interface only as a read-only teaser behind the
		// slider, which redirects to '/' the moment it closes. Suppress every side-effect
		// write in that case: no pull-watch registration, no welcome resolving, and no
		// has_visited persistence (the user has not actually seen the welcome document).
		$isBlocked = $blockSliderCode !== null;

		$documentId = (int)$this->arParams['DOCUMENT_ID'];
		$isDirectLink = (string)$this->arParams['DIRECT_LINK'] === 'Y';
		$initialSidebarContext = null;
		$initialCollections = (new InitialCollectionsService())->resolve(registerPullWatches: !$isBlocked);
		// An empty page hides protected titles and prevents the client's fallback request under a block.
		$favoritesService = new InitialFavoritesService();
		$initialFavorites = $isBlocked
			? ['items' => [], 'nextCursor' => null]
			: $favoritesService->resolve();
		if (!$isBlocked && is_array($initialFavorites))
		{
			$this->registerFavoritesPullWatches($initialFavorites['items'] ?? []);
		}
		// Mode switch counters exist only when notifications add a second mode; not taken under a block.
		$modeSwitchDrawn = !$isBlocked && Feature::isEnabled(DocumentNotifications::class);
		$favoritesCount = $modeSwitchDrawn ? $favoritesService->resolveCount($initialFavorites) : null;
		$subscriptionsCount = $modeSwitchDrawn ? (new InitialSubscriptionsService())->resolve() : null;
		$welcomeDocumentId = 0;

		// Under a tariff/tool block the document body must not be server-rendered even
		// for a direct link the user could open by ACL: the interface stays a shell teaser
		// behind the paywall slider. Loading it here would leak the protected content into
		// the page source, bypassing the AJAX/REST tariff gate.
		if ($isDirectLink && $documentId > 0 && !$isBlocked)
		{
			$initialSidebarContext = $this->createDirectOpenContextService()->resolve($documentId);
		}
		elseif ($documentId === 0 && !$isDirectLink && !$isBlocked)
		{
			$userId = (int)CurrentUser::get()->getId();
			$resolved = (new WelcomeRedirectService())->resolveFor($userId);
			\CUserOptions::SetOption('note', 'has_visited', 'Y');

			if ($resolved !== null)
			{
				$initialSidebarContext = $this->createDirectOpenContextService()->resolve($resolved);
				if ($initialSidebarContext !== null)
				{
					$welcomeDocumentId = $resolved;
				}
			}
		}

		// Taken after the opening above: a new row opened by a direct link is already read, and the push
		// that tells it goes out before this page listens.
		$sharedTreeEnabled = $this->isSharedTreeEnabled();
		$sharedSummary = null;
		if ($sharedTreeEnabled && !$isBlocked)
		{
			$userId = (int)CurrentUser::get()->getId();
			$sharedSummary = (new AccessibleTreeService())->summarize(
				$userId,
				CollectionAccessService::buildUserAccessCodes($userId),
			);
		}

		$this->arResult = $this->createAppBootstrapService()->build(
			new AppBootstrapContext(
				mode: AppMode::Workspace,
				initialCollections: $initialCollections,
				documentId: $documentId,
				isDirectLink: $isDirectLink,
				initialSidebarContext: $initialSidebarContext,
				initialFavorites: $initialFavorites,
				subscriptionsCount: $subscriptionsCount,
				welcomeDocumentId: $welcomeDocumentId,
				rawSidebarOptions: \CUserOptions::GetOption('note', 'sidebar', []),
				// The shell of the mobile app carries the theme of the app in the address, and it wins over the
				// preference of the web: inside the app the reader has no switch of ours to press.
				rawTheme: $this->resolveRequestedTheme() ?? \CUserOptions::GetOption('note', 'theme', 'light'),
				rawDocumentFullWidth: \CUserOptions::GetOption('note', 'document_full_width', 'N'),
				tariffSliderCode: $blockSliderCode,
				sharedTreeEnabled: $sharedTreeEnabled,
				favoritesCount: $favoritesCount,
				sharedSummary: $sharedSummary,
				rawHtmlViewHint: \CUserOptions::GetOption('note', 'html_view_hint', 'N'),
			),
		);

		$this->renderTemplate();
	}

	/**
	 * A portal admin reads every base in full, so nothing is shared with them apart from that and the
	 * section is not drawn.
	 */
	protected function isSharedTreeEnabled(): bool
	{
		return !PortalAdmin::isAdmin((int)CurrentUser::get()->getId());
	}

	protected function createLicenseService(): LicenseService
	{
		return new LicenseService();
	}

	protected function createAiChatAvailability(): AiChatAvailability
	{
		return new AiChatAvailability();
	}

	protected function createEditorCopilotAvailability(): EditorCopilotAvailability
	{
		return new EditorCopilotAvailability();
	}

	// Seam for unit tests: lets a test observe whether the direct-open document body
	// is loaded (it must not be under a tariff block).
	protected function createDirectOpenContextService(): DirectOpenContextService
	{
		return new DirectOpenContextService();
	}

	// Seam for unit tests: lets a test spy on the pull watches of the initial favorites.
	protected function createFavoriteProvider(): FavoriteProvider
	{
		return new FavoriteProvider();
	}

	// Seam for unit tests: CBitrixComponent::includeComponentTemplate() is final.
	protected function renderTemplate(): void
	{
		$this->includeComponentTemplate();
	}

	/**
	 * Only the two known values pass; anything else is dropped here, before it reaches the parameters
	 * of the component, and the preference of the user decides as it always has.
	 */
	private function resolveRequestedTheme(): ?string
	{
		$raw = Context::getCurrent()->getRequest()->get(self::THEME_REQUEST_PARAM);
		$value = is_string($raw) ? strtolower(trim($raw)) : '';

		return in_array($value, [self::THEME_LIGHT, self::THEME_DARK], true) ? $value : null;
	}

	/**
	 * Watches the bases behind the rows of the first favorites page, so a move inside one of them reaches
	 * every tab of the user. A failure costs live updates only, never the page itself.
	 */
	private function registerFavoritesPullWatches(array $items): void
	{
		try
		{
			$this->createFavoriteProvider()->registerPullWatches((int)CurrentUser::get()->getId(), $items);
		}
		catch (\Throwable)
		{
		}
	}

	private function createAppBootstrapService(): AppBootstrapService
	{
		// Availability services stay component seams: the tests substitute them here.
		return new AppBootstrapService(
			$this->createAiChatAvailability(),
			$this->createEditorCopilotAvailability(),
		);
	}
}
