<?php

use Bitrix\Main\Config\Feature;
use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;
use Bitrix\Note\Internal\Config\Feature\ExternalAccess;
use Bitrix\Note\Internal\Service\App\AppBootstrapContext;
use Bitrix\Note\Internal\Service\App\AppBootstrapService;
use Bitrix\Note\Internal\Service\App\AppMode;
use Bitrix\Note\Internal\Service\ExternalAccess\PublicLinkResolver;
use Bitrix\Note\Internal\Service\ExternalAccess\ResolvedPublicLink;
use Bitrix\Note\Internal\Service\ExternalAccess\RevokePullService;
use Bitrix\Note\Internal\Service\ExternalAccess\VisitorSessionService;
use Bitrix\Note\Public\Provider\ExternalAccessProvider;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/**
 * The knowledge base as an external-access link shows it: no account, no rights of a visitor, and
 * the scope of what may be read defined by the token alone.
 *
 * The component decides the fate of the request itself instead of leaning on the pre-filter of the
 * public actions: the filter answers an action, and here the answer has to be ready before anything
 * is mounted. The chain of questions is the shared PublicLinkResolver, so the page and the actions
 * cannot come to different conclusions about the same token.
 *
 * A visitor never becomes a subject of rights: nothing here reads CUserOptions, the access
 * controller or the current user.
 */
class NotePublicComponent extends CBitrixComponent
{
	public function onPrepareComponentParams($arParams): array
	{
		$arParams['TOKEN'] = trim((string)($arParams['TOKEN'] ?? ''));

		return parent::onPrepareComponentParams($arParams);
	}

	public function executeComponent(): void
	{
		if (!Loader::includeModule('note'))
		{
			$this->arResult = $this->buildUnavailableResult();
			$this->renderTemplate();

			return;
		}

		// The kill-switch is asked here and not on the page that includes the component: the page is
		// a delivered file of the intranet module and may lag a portal behind, while the answer to a
		// switched-off entry point has to be the same answer an unknown token gets - one place decides
		// the fate of the request.
		$link = $this->isPublicEntryEnabled()
			? $this->createLinkResolver()->resolve((string)$this->arParams['TOKEN'])
			: null
		;
		if ($link === null)
		{
			// Every refusal looks the same, the switched-off feature flag included: "there was no
			// such link", "access is closed" and "the tariff does not allow it" must be
			// indistinguishable from the outside. A tariff block therefore shows this very
			// message and never the selling slider of the workspace contour - a visitor has
			// nothing to buy.
			$this->arResult = $this->buildUnavailableResult();
			$this->renderTemplate();

			return;
		}

		$visitorSession = $this->createVisitorSessionService();
		// The context mark belongs to any resolved link, with or without a password: it is what
		// tells a later request for an attachment that the visitor came through this link.
		$visitorSession->markContext($link->linkRecordId, $link->token);
		$isConfirmed = $visitorSession->isConfirmed($link->linkRecordId);

		$this->arResult = $this->createAppBootstrapService()->build(
			new AppBootstrapContext(
				mode: AppMode::PublicLink,
				initialCollections: $this->buildInitialCollections($link, $isConfirmed),
				routerBase: $this->buildRouterBase((string)$this->arParams['TOKEN']),
				passwordRequired: !$isConfirmed,
				pullConfig: $this->createRevokePullService()->getPullConfig($link->linkRecordId),
			),
		);

		$this->renderTemplate();
	}

	/**
	 * The application lives under the address of the link, so its router works from there: the set
	 * of routes stays single for both contours, only the base differs.
	 *
	 * The base is asked of ExternalAccessProvider and not spelled out here: the address of a link
	 * lives under /pub/, where the portal authorization does not reach, but on a box portal that
	 * /pub/ lies inside the directory of the site. The provider hands out the very same base to the
	 * moderator, and a router mounted on another one would not match the address of its own page.
	 */
	private function buildRouterBase(string $token): string
	{
		return ExternalAccessProvider::publicBasePath() . $token . '/';
	}

	protected function isPublicEntryEnabled(): bool
	{
		return Feature::isEnabled(ExternalAccess::class);
	}

	/**
	 * The one knowledge base of the link, and nothing else. Until the password is confirmed even
	 * its name stays out: an unconfirmed visitor sees a skeleton, and a name in the page source
	 * would be the answer the password is there to withhold.
	 *
	 * A neutral placeholder, not an empty string: the client reads an empty name as "the name is
	 * unknown" and puts the raw section id in its place, which would show the visitor a number that
	 * says nothing and belongs to the inside of the portal.
	 *
	 * The permission dictionary keeps the shape of the workspace payload with every answer false -
	 * the client reads permissions from this one place, and a missing dictionary would leave it
	 * guessing instead of refusing.
	 */
	private function buildInitialCollections(ResolvedPublicLink $link, bool $isConfirmed): array
	{
		return [
			'items' => [
				[
					'id' => $link->collectionId,
					'name' => $isConfirmed
						? (string)$link->collection->getName()
						: (string)Loc::getMessage('NOTE_PUBLIC_COMPONENT_COLLECTION_PLACEHOLDER')
					,
					'emoji' => $isConfirmed ? $link->collection->getEmoji() : null,
					'canEditCollection' => false,
					'canManagePermissions' => false,
				],
			],
			'nextCursor' => null,
			'permissions' => [
				'canEditCollections' => false,
				'canEditGlobalPermissions' => false,
				'canImport' => false,
				'canImportWiki' => false,
				'canImportLanding' => false,
				'hasManageableCollection' => false,
			],
		];
	}

	private function buildUnavailableResult(): array
	{
		return [
			'ERROR' => [
				'TITLE' => (string)Loc::getMessage('NOTE_PUBLIC_COMPONENT_LINK_UNAVAILABLE'),
				'DESCRIPTION' => (string)Loc::getMessage('NOTE_PUBLIC_COMPONENT_LINK_UNAVAILABLE_DESCRIPTION'),
			],
		];
	}

	protected function createLinkResolver(): PublicLinkResolver
	{
		return new PublicLinkResolver();
	}

	protected function createVisitorSessionService(): VisitorSessionService
	{
		return new VisitorSessionService();
	}

	protected function createRevokePullService(): RevokePullService
	{
		return new RevokePullService();
	}

	protected function createAppBootstrapService(): AppBootstrapService
	{
		return new AppBootstrapService();
	}

	// Seam for tests: CBitrixComponent::includeComponentTemplate() is final.
	protected function renderTemplate(): void
	{
		$this->includeComponentTemplate();
	}
}
