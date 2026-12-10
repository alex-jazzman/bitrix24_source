<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Import\Source\Landing;

use Bitrix\Main\Loader;
use Bitrix\Note\Internal\Integration\Landing\PageReader;
use Bitrix\Note\Internal\Mention\MentionType;
use Bitrix\Note\Internal\Service\Import\Transformer\LandingMentionTransformer;

/**
 * Binding hrefs of landing in the text of a page - a page, a profile, a CRM form, a file of Disk, a
 * block - brought to what the note editor keeps: a link marker, a mention, a public URL, or the plain
 * text of the link.
 */
final class BindingLinks
{
	public function __construct(
		private readonly PageReader $pageReader,
		private readonly SiteCatalog $siteCatalog,
		private readonly MenuLayout $menuLayout,
		private readonly DiskFiles $diskFiles,
	)
	{
	}

	/**
	 * Rewrites landing in-body links whose href is a landing binding scheme into a real portal URL:
	 *   - `#landing<id>` / `page:#landing<id>`      -> link marker carrying the page id, with the
	 *     public /knowledge/<siteCode>/<pageCode>/ address as its fallback
	 *   - `user:#user<id>` (button "открыть профиль") -> the mention token `@{user:<id>}` (TPL-02)
	 *   - `form:#crmForm{Inline|Popup}<id>` (CRM-form action / inline embed) -> the form's public URL
	 *   - `file:#diskFile<id>` / `#diskFile<id>` (a file of Disk attached to the page) -> the marker
	 *     of an attachment, {@see DiskFiles::resolveDiskFileLinks}
	 *   - `block:#block<id>` (jump to a block of a landing page) -> plain text: a note document is
	 *     one whole, its blocks carry no addressable ids, so this scheme has no receiver at all
	 *
	 * HtmlToMarkdown emits these hrefs verbatim, so without this pass they would never reach
	 * {@see \Bitrix\Note\Internal\Service\Import\Transformer\LandingMentionTransformer}, which turns
	 * a marker into /note/document/<id>/ during fillContent. Form URLs are absolute portal paths the
	 * note editor keeps as ordinary links.
	 *
	 * A profile is the one target note has a shape of its own for: the editor draws a mention of a
	 * user, name and avatar included ([P7.T3], TPL-02). The label of the link is dropped with it -
	 * the editor renders the name of the user, so a wording of the page such as "наш руководитель"
	 * cannot be kept alongside it.
	 *
	 * Whatever cannot become a valid URL is downgraded to its plain link text: an unresolvable
	 * `#landing<id>` (deleted / cross-site), a missing/inactive user, a form CRM cannot resolve (or
	 * CRM absent), a file of Disk no block of the page names, a jump to a block, or any bare
	 * `[text](#anchor)` fragment jump becomes just `text`.
	 * This is mandatory - note's editor sanitizes hrefs (install/js/note/editor/src/utils/url.js) and
	 * REJECTS `#...`/`block:#...`/`user:#...`/`form:#...` outright, after which safe-parse-markdown drops the
	 * link mark and the text with it. Emitting readable text instead keeps the words visible. Only
	 * these binding schemes are touched; already-valid absolute links (/knowledge/, /note/, external)
	 * pass through untouched.
	 *
	 * @param int|null $homePageId home page of the base, {@see SiteCatalog::indexPageId}
	 * @param array $blocks rows from BlockReader::listForPages of the page the markdown is rendered from
	 */
	public function resolveBodyInternalLinks(
		string $markdown,
		int $siteId,
		string $siteCode,
		?int $homePageId = null,
		array $blocks = [],
	): string
	{
		$markdown = $this->diskFiles->resolveDiskFileLinks($markdown, $blocks);

		// Match the WHOLE link (label included) so unresolved ones can be downgraded to
		// plain text rather than leaking a binding href. The negative lookbehind keeps image
		// syntax (`![alt](...)`) out of scope. `file:` is in the prefix list for the Disk scheme
		// only, whose well-formed links are already markers: the `#` right after it keeps a raw
		// `file:///...` href out, as landing's own Sanitizer does. Case-insensitive, because landing
		// matches its own binding hrefs that way - a scheme in another case is a link landing serves,
		// so it must not reach the editor unresolved either.
		$pattern = '~(?<!!)\[(?P<label>[^\]\n]+)\]\((?P<href>(?:page:|block:|user:|form:|file:)?#[^)\s]*)\)~i';
		if (!preg_match_all($pattern, $markdown, $matches))
		{
			return $markdown;
		}

		$landingHref = '~^(?:page:)?#landing(?P<lid>\d+)$~';
		$userHref = '~^user:#user(?P<uid>\d+)$~i';
		$formHref = '~^form:#crmForm(?:Inline|Popup)(?P<fid>\d+)$~i';

		$landingIds = [];
		$userIds = [];
		$formIds = [];
		foreach ($matches['href'] as $href)
		{
			if (preg_match($landingHref, $href, $m))
			{
				$landingIds[] = (int)$m['lid'];
			}
			elseif (preg_match($userHref, $href, $m))
			{
				$userIds[] = (int)$m['uid'];
			}
			elseif (preg_match($formHref, $href, $m))
			{
				$formIds[] = (int)$m['fid'];
			}
		}

		$pages = $this->pageReader->getByIds($landingIds);
		$users = $this->filterExistingUserIds($userIds);
		$formUrls = $this->resolveCrmFormUrls($formIds);
		// With a main menu there are no sections: the index page of a folder is an article of its own,
		// and so is a folder of the old model ({@see SiteCatalog::menuModePages}).
		$menuMode = $this->menuLayout->forSite($siteId) !== null;
		$sectionIdsByIndexPage = $menuMode
			? []
			: $this->siteCatalog->sectionIdsByIndexPage($this->siteCatalog->foldersForSite($siteId), $homePageId)
		;

		$result = preg_replace_callback(
			$pattern,
			function (array $m) use (
				$pages,
				$users,
				$formUrls,
				$sectionIdsByIndexPage,
				$menuMode,
				$homePageId,
				$siteId,
				$siteCode,
				$landingHref,
				$userHref,
				$formHref
			): string {
				$label = $m['label'];
				$href = $m['href'];

				if (preg_match($landingHref, $href, $lm))
				{
					$lid = (int)$lm['lid'];
					$page = $pages[$lid] ?? null;
					$isFolder = (bool)($page['IS_FOLDER'] ?? false);
					if ($page !== null && $page['SITE_ID'] === $siteId)
					{
						$pageCode = ($page['CODE'] !== null && $page['CODE'] !== '')
							? $page['CODE']
							: (string)$lid;

						// The binding already names the element, so the marker is built straight
						// from its id - no address has to be resolved back into one. The home page
						// is the description of the collection, as in AddressIndex::addressIndex().
						$anchor = $lid === $homePageId
							? LandingId::collectionAnchor($siteId)
							: AddressIndex::elementAnchor($lid, $isFolder && !$menuMode, $sectionIdsByIndexPage);

						return '[' . $label . '](' . LandingMentionTransformer::linkMarker(
							$anchor,
							'/knowledge/' . $siteCode . '/' . $pageCode . '/',
						) . ')';
					}

					return $label;
				}

				if (preg_match($userHref, $href, $um))
				{
					$uid = (int)$um['uid'];

					return isset($users[$uid])
						? '@{' . MentionType::User->value . ':' . $uid . '}'
						: $label;
				}

				if (preg_match($formHref, $href, $fm))
				{
					$fid = (int)$fm['fid'];

					return isset($formUrls[$fid])
						? '[' . $label . '](' . $formUrls[$fid] . ')'
						: $label;
				}

				// A jump to a block, a bare `#fragment` jump or any other unresolved binding: keep
				// readable text only - never let a `#`/`block:#`/`user:#`/`form:#` href reach the editor.
				return $label;
			},
			$markdown,
		);

		return $result ?? $markdown;
	}

	/**
	 * Filters landing profile-button user ids down to the ones that actually exist and are active
	 * on this portal, so a "открыть профиль" link to a deleted/fired user degrades to plain text
	 * instead of a mention of nobody, which the editor would draw as an empty chip.
	 *
	 * @param int[] $ids
	 * @return array<int, true> set keyed by existing user id
	 */
	private function filterExistingUserIds(array $ids): array
	{
		$ids = array_values(array_unique(array_filter($ids, static fn(int $id): bool => $id > 0)));
		if ($ids === [])
		{
			return [];
		}

		$existing = [];
		$rows = \Bitrix\Main\UserTable::getList([
			'select' => ['ID'],
			'filter' => ['@ID' => $ids, '=ACTIVE' => 'Y'],
		]);
		foreach ($rows as $row)
		{
			$existing[(int)$row['ID']] = true;
		}

		return $existing;
	}

	/**
	 * Resolves landing CRM web-form ids to their public URL. Only active forms on this portal
	 * resolve; an unknown/inactive form - or an absent CRM module - yields no entry, so the link
	 * degrades to plain text rather than pointing at a form the reader cannot open.
	 *
	 * @param int[] $ids
	 * @return array<int, string> formId => public URL
	 */
	private function resolveCrmFormUrls(array $ids): array
	{
		$ids = array_values(array_unique(array_filter($ids, static fn(int $id): bool => $id > 0)));
		if ($ids === [] || !Loader::includeModule('crm'))
		{
			return [];
		}

		$urls = [];
		$rows = \Bitrix\Crm\WebForm\Internals\FormTable::getList([
			'select' => ['ID', 'CODE', 'SECURITY_CODE'],
			'filter' => ['@ID' => $ids, '=ACTIVE' => 'Y'],
		]);
		foreach ($rows as $row)
		{
			$url = \Bitrix\Crm\WebForm\Script::getPublicUrl([
				'ID' => $row['ID'],
				'CODE' => $row['CODE'],
				'SECURITY_CODE' => $row['SECURITY_CODE'],
			]);
			if (is_string($url) && $url !== '')
			{
				$urls[(int)$row['ID']] = $url;
			}
		}

		return $urls;
	}
}
