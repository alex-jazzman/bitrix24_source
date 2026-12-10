<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Landing\Block;
use Bitrix\Landing\Hook\Page\Settings;
use Bitrix\Main\Loader;

class HeaderWithContactsSearchWoLogoBlock extends \Bitrix\Landing\LandingBlock
{
	private const SEARCH_COMPONENT = 'bitrix:search.title';

	public function init(array $params = [])
	{
		$this->params = Settings::getDataForSite($params['site_id'] ?? null);
	}

	/**
	 * Returns true when the search component of the block can be shown.
	 * @return bool
	 */
	public function canUseSearch(): bool
	{
		return Loader::includeModule('search') || Block::checkComponentExists(self::SEARCH_COMPONENT);
	}
}
