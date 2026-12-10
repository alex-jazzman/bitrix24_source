<?php

use Bitrix\Bizproc\FieldType;
use Bitrix\Bizproc\Integration\AiAssistant\ActivityAiPropertyConverter;
use Bitrix\Bizproc\Integration\AiAssistant\Interface\IBPActivityAiDescription;
use Bitrix\Bizproc\Internal\Entity\Activity\Setting;
use Bitrix\Bizproc\Internal\Entity\Activity\SettingCategory;
use Bitrix\Bizproc\Internal\Entity\Activity\SettingCollection;
use Bitrix\Bizproc\Internal\Entity\Activity\SettingKeyMode;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/**
 * The block sends one document identifier and, since the payload was added, whatever the author put beside it.
 * The payload is the one setting the properties map cannot type: the block stores a map, while the three windows
 * hold text, so the map is drawn as a JSON object of a plain text field
 * ({@see CBPWebHookActivity::getPropertiesMap()}) and the map itself is described only here.
 *
 * Written as a whole schema rather than as an enrichment of the properties map, which is why the activity turns
 * `AI_AUTO_DESCRIPTION` off in its description: the map types the payload as the text its field holds, and a
 * text is not what the agent authors here - it authors the map that text spells out. Merged with the map, the
 * structural half wins and the payload reaches the agent as a text with no keys judged. The two names of this
 * block are few enough to state in full, and stating them is what keeps the payload a map.
 *
 * Every value is a scalar the receiver reads as it arrives, or a substitution resolved when the process runs -
 * and the result of a substitution is checked for being a scalar again before anything is sent
 * ({@see CBPWebHookActivity::execute()}), because a multiple field of the document yields a list.
 */
class CBPAiWebHookActivity extends CBPWebHookActivity implements IBPActivityAiDescription
{
	public function __construct($name = 'webhookactivity')
	{
		parent::__construct($name);
	}

	public function getAiDescribedSettings(array $documentType): SettingCollection
	{
		$settings = new SettingCollection();

		$settings->add(new Setting(
			name: 'Handler',
			description:
				'Address the block sends the event to: an http or https url with a real host, for example'
				. ' "https://example.com/hook". Required - a block without it sends nothing at all, and a'
				. ' payload does not stand in for it.',
			type: ActivityAiPropertyConverter::settingTypeOf(FieldType::TEXT),
			required: true,
		));

		$settings->add(new Setting(
			name: 'Payload',
			description:
				'What to send beside the identifier of the document, as a free map: the key is the name the'
				. ' receiver reads the value under, the value is a scalar - a literal, or a substitution like'
				. ' "{=Document:TITLE}" resolved when the process runs. Nested maps and lists are refused, and'
				. ' so is a substitution that resolves into one. Leave it out and the block sends the body it'
				. ' has always sent, carrying the document identifier alone.',
			type: ActivityAiPropertyConverter::SETTING_TYPE_MAP,
			keyMode: SettingKeyMode::Open,
			category: SettingCategory::EditableFreeMap,
		));

		return $settings;
	}
}
