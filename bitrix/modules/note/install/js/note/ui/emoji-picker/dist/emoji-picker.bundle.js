/* eslint-disable */
this.BX = this.BX || {};
this.BX.Note = this.BX.Note || {};
(function (exports, main_core, main_popup, ui_vue3, note_ui_themeContext, ui_iconSet_api_vue, ui_vue3_components_button) {
	'use strict';

	// A copy of the im chat picker catalog taken once: later changes in the chat are not picked up.
	const EmojiCatalog = [{
		id: 1,
		code: 'PEOPLE',
		showForWindows: true,
		emoji: [{
			symbol: '\uD83D\uDE00'
		}, {
			symbol: '\uD83D\uDE03'
		}, {
			symbol: '\uD83D\uDE04'
		}, {
			symbol: '\uD83D\uDE01'
		}, {
			symbol: '\uD83D\uDE06'
		}, {
			symbol: '\uD83D\uDE05'
		}, {
			symbol: '\uD83D\uDE02'
		}, {
			symbol: '\uD83E\uDD23'
		}, {
			symbol: '\uD83D\uDE0A'
		}, {
			symbol: '\uD83D\uDE07'
		}, {
			symbol: '\uD83D\uDE42'
		}, {
			symbol: '\uD83D\uDE43'
		}, {
			symbol: '\uD83D\uDE09'
		}, {
			symbol: '\uD83D\uDE0C'
		}, {
			symbol: '\uD83D\uDE0D'
		}, {
			symbol: '\uD83E\uDD70'
		}, {
			symbol: '\uD83D\uDE18'
		}, {
			symbol: '\uD83D\uDE17'
		}, {
			symbol: '\uD83D\uDE19'
		}, {
			symbol: '\uD83D\uDE1A'
		}, {
			symbol: '\uD83D\uDE0B'
		}, {
			symbol: '\uD83D\uDE1B'
		}, {
			symbol: '\uD83D\uDE1D'
		}, {
			symbol: '\uD83D\uDE1C'
		}, {
			symbol: '\uD83E\uDD2A'
		}, {
			symbol: '\uD83E\uDD28'
		}, {
			symbol: '\uD83E\uDDD0'
		}, {
			symbol: '\uD83E\uDD13'
		}, {
			symbol: '\uD83D\uDE0E'
		}, {
			symbol: '\uD83E\uDD29'
		}, {
			symbol: '\uD83E\uDD73'
		}, {
			symbol: '\uD83D\uDE0F'
		}, {
			symbol: '\uD83D\uDE12'
		}, {
			symbol: '\uD83D\uDE1E'
		}, {
			symbol: '\uD83D\uDE14'
		}, {
			symbol: '\uD83D\uDE1F'
		}, {
			symbol: '\uD83D\uDE15'
		}, {
			symbol: '\uD83D\uDE41'
		}, {
			symbol: '\uD83D\uDE23'
		}, {
			symbol: '\uD83D\uDE2B'
		}, {
			symbol: '\uD83D\uDE29'
		}, {
			symbol: '\uD83E\uDD7A'
		}, {
			symbol: '\uD83D\uDE22'
		}, {
			symbol: '\uD83D\uDE2D'
		}, {
			symbol: '\uD83D\uDE24'
		}, {
			symbol: '\uD83D\uDE20'
		}, {
			symbol: '\uD83D\uDE21'
		}, {
			symbol: '\uD83E\uDD2C'
		}, {
			symbol: '\uD83E\uDD2F'
		}, {
			symbol: '\uD83D\uDE33'
		}, {
			symbol: '\uD83E\uDD75'
		}, {
			symbol: '\uD83E\uDD76'
		}, {
			symbol: '\uD83D\uDE31'
		}, {
			symbol: '\uD83D\uDE28'
		}, {
			symbol: '\uD83D\uDE30'
		}, {
			symbol: '\uD83D\uDE25'
		}, {
			symbol: '\uD83D\uDE13'
		}, {
			symbol: '\uD83E\uDD17'
		}, {
			symbol: '\uD83E\uDD14'
		}, {
			symbol: '\uD83E\uDD2D'
		}, {
			symbol: '\uD83E\uDD2B'
		}, {
			symbol: '\uD83E\uDD25'
		}, {
			symbol: '\uD83D\uDE36'
		}, {
			symbol: '\uD83D\uDE10'
		}, {
			symbol: '\uD83D\uDE11'
		}, {
			symbol: '\uD83D\uDE2C'
		}, {
			symbol: '\uD83D\uDE44'
		}, {
			symbol: '\uD83D\uDE2F'
		}, {
			symbol: '\uD83D\uDE26'
		}, {
			symbol: '\uD83D\uDE27'
		}, {
			symbol: '\uD83D\uDE2E'
		}, {
			symbol: '\uD83D\uDE32'
		}, {
			symbol: '\uD83D\uDE34'
		}, {
			symbol: '\uD83E\uDD24'
		}, {
			symbol: '\uD83D\uDE2A'
		}, {
			symbol: '\uD83D\uDE35'
		}, {
			symbol: '\uD83E\uDD10'
		}, {
			symbol: '\uD83E\uDD74'
		}, {
			symbol: '\uD83E\uDD22'
		}, {
			symbol: '\uD83E\uDD2E'
		}, {
			symbol: '\uD83E\uDD27'
		}, {
			symbol: '\uD83D\uDE37'
		}, {
			symbol: '\uD83E\uDD12'
		}, {
			symbol: '\uD83E\uDD15'
		}, {
			symbol: '\uD83E\uDD11'
		}, {
			symbol: '\uD83E\uDD20'
		}, {
			symbol: '\uD83D\uDE08'
		}, {
			symbol: '\uD83D\uDC7F'
		}, {
			symbol: '\uD83D\uDC79'
		}, {
			symbol: '\uD83D\uDC7A'
		}, {
			symbol: '\uD83E\uDD21'
		}, {
			symbol: '\uD83D\uDCA9'
		}, {
			symbol: '\uD83D\uDC7B'
		}, {
			symbol: '\u2620\uFE0F'
		}, {
			symbol: '\uD83D\uDC80'
		}, {
			symbol: '\uD83D\uDC7D'
		}, {
			symbol: '\uD83D\uDC7E'
		}, {
			symbol: '\uD83E\uDD16'
		}, {
			symbol: '\uD83C\uDF83'
		}, {
			symbol: '\uD83D\uDE3A'
		}, {
			symbol: '\uD83D\uDE38'
		}, {
			symbol: '\uD83D\uDE39'
		}, {
			symbol: '\uD83D\uDE3B'
		}, {
			symbol: '\uD83D\uDE3C'
		}, {
			symbol: '\uD83D\uDE3D'
		}, {
			symbol: '\uD83D\uDE40'
		}, {
			symbol: '\uD83D\uDE3F'
		}, {
			symbol: '\uD83D\uDE3E'
		}, {
			symbol: '\uD83E\uDD32'
		}, {
			symbol: '\uD83D\uDC50'
		}, {
			symbol: '\uD83D\uDE4C'
		}, {
			symbol: '\uD83D\uDC4F'
		}, {
			symbol: '\uD83E\uDD1D'
		}, {
			symbol: '\uD83D\uDC4D'
		}, {
			symbol: '\uD83D\uDC4E'
		}, {
			symbol: '\uD83D\uDC4A'
		}, {
			symbol: '\u270A'
		}, {
			symbol: '\uD83E\uDD1B'
		}, {
			symbol: '\uD83E\uDD1C'
		}, {
			symbol: '\uD83E\uDD1E'
		}, {
			symbol: '\u270C\uFE0F'
		}, {
			symbol: '\uD83E\uDD1F'
		}, {
			symbol: '\uD83E\uDD18'
		}, {
			symbol: '\uD83D\uDC4C'
		}, {
			symbol: '\uD83D\uDC48'
		}, {
			symbol: '\uD83D\uDC49'
		}, {
			symbol: '\uD83D\uDC46'
		}, {
			symbol: '\uD83D\uDC47'
		}, {
			symbol: '\uD83E\uDD1A'
		}, {
			symbol: '\uD83D\uDD90\uFE0F'
		}, {
			symbol: '\uD83D\uDD96'
		}, {
			symbol: '\uD83D\uDC4B'
		}, {
			symbol: '\uD83E\uDD19'
		}, {
			symbol: '\uD83D\uDCAA'
		}, {
			symbol: '\uD83D\uDD95'
		}, {
			symbol: '\u270D\uFE0F'
		}, {
			symbol: '\uD83D\uDE4F'
		}, {
			symbol: '\uD83E\uDDB6'
		}, {
			symbol: '\uD83E\uDDB5'
		}, {
			symbol: '\uD83D\uDC84'
		}, {
			symbol: '\uD83D\uDC8B'
		}, {
			symbol: '\uD83D\uDC44'
		}, {
			symbol: '\uD83E\uDDB7'
		}, {
			symbol: '\uD83D\uDC45'
		}, {
			symbol: '\uD83D\uDC43'
		}, {
			symbol: '\uD83D\uDC63'
		}, {
			symbol: '\uD83D\uDC41\uFE0F'
		}, {
			symbol: '\uD83D\uDC40'
		}, {
			symbol: '\uD83E\uDDE0'
		}, {
			symbol: '\uD83D\uDDE3\uFE0F'
		}, {
			symbol: '\uD83D\uDC64'
		}, {
			symbol: '\uD83D\uDC65'
		}, {
			symbol: '\uD83D\uDC76'
		}, {
			symbol: '\uD83D\uDC67'
		}, {
			symbol: '\uD83E\uDDD2'
		}, {
			symbol: '\uD83D\uDC66'
		}, {
			symbol: '\uD83D\uDC69'
		}, {
			symbol: '\uD83E\uDDD1'
		}, {
			symbol: '\uD83D\uDC68'
		}, {
			symbol: '\uD83D\uDC71'
		}, {
			symbol: '\uD83E\uDDD4'
		}, {
			symbol: '\uD83D\uDC75'
		}, {
			symbol: '\uD83E\uDDD3'
		}, {
			symbol: '\uD83D\uDC74'
		}, {
			symbol: '\uD83D\uDC72'
		}, {
			symbol: '\uD83D\uDC73'
		}, {
			symbol: '\uD83E\uDDD5'
		}, {
			symbol: '\uD83D\uDC6E'
		}, {
			symbol: '\uD83D\uDC77'
		}, {
			symbol: '\uD83D\uDC82'
		}, {
			symbol: '\uD83D\uDD75\uFE0F'
		}, {
			symbol: '\u2695\uFE0F'
		}, {
			symbol: '\uD83C\uDF3E'
		}, {
			symbol: '\uD83C\uDF73'
		}, {
			symbol: '\uD83C\uDF93'
		}, {
			symbol: '\uD83C\uDFA4'
		}, {
			symbol: '\uD83C\uDFEB'
		}, {
			symbol: '\uD83C\uDFED'
		}, {
			symbol: '\uD83D\uDCBB'
		}, {
			symbol: '\uD83D\uDCBC'
		}, {
			symbol: '\uD83D\uDC69'
		}, {
			symbol: '\u2764\uFE0F'
		}, {
			symbol: '\uD83D\uDD27'
		}, {
			symbol: '\uD83D\uDD2C'
		}, {
			symbol: '\uD83C\uDFA8'
		}, {
			symbol: '\uD83D\uDE92'
		}, {
			symbol: '\uD83D\uDE80'
		}, {
			symbol: '\uD83D\uDC70'
		}, {
			symbol: '\uD83E\uDD35'
		}, {
			symbol: '\uD83D\uDC78'
		}, {
			symbol: '\uD83E\uDD34'
		}, {
			symbol: '\uD83E\uDDB8'
		}, {
			symbol: '\uD83E\uDDB9'
		}, {
			symbol: '\uD83E\uDD36'
		}, {
			symbol: '\uD83C\uDF85'
		}, {
			symbol: '\uD83E\uDDD9'
		}, {
			symbol: '\uD83E\uDDDD'
		}, {
			symbol: '\uD83E\uDDDB'
		}, {
			symbol: '\uD83E\uDDDF'
		}, {
			symbol: '\uD83E\uDDDE'
		}, {
			symbol: '\uD83E\uDDDC'
		}, {
			symbol: '\uD83E\uDDDA'
		}, {
			symbol: '\uD83D\uDC7C'
		}, {
			symbol: '\uD83E\uDD30'
		}, {
			symbol: '\uD83E\uDD31'
		}, {
			symbol: '\uD83D\uDE47'
		}, {
			symbol: '\uD83D\uDC81'
		}, {
			symbol: '\uD83D\uDE45'
		}, {
			symbol: '\uD83D\uDE46'
		}, {
			symbol: '\uD83D\uDE4B'
		}, {
			symbol: '\uD83E\uDD26'
		}, {
			symbol: '\uD83E\uDD37'
		}, {
			symbol: '\uD83D\uDE4E'
		}, {
			symbol: '\uD83D\uDE4D'
		}, {
			symbol: '\uD83D\uDC87'
		}, {
			symbol: '\uD83D\uDC86'
		}, {
			symbol: '\uD83E\uDDD6'
		}, {
			symbol: '\uD83D\uDC85'
		}, {
			symbol: '\uD83E\uDD33'
		}, {
			symbol: '\uD83D\uDC83'
		}, {
			symbol: '\uD83D\uDD7A'
		}, {
			symbol: '\uD83D\uDC6F'
		}, {
			symbol: '\uD83D\uDD74\uFE0F'
		}, {
			symbol: '\uD83D\uDEB6'
		}, {
			symbol: '\uD83C\uDFC3'
		}, {
			symbol: '\uD83D\uDC6B'
		}, {
			symbol: '\uD83D\uDC6D'
		}, {
			symbol: '\uD83D\uDC6C'
		}, {
			symbol: '\uD83D\uDC91'
		}, {
			symbol: '\uD83D\uDC8F'
		}, {
			symbol: '\uD83D\uDC6A'
		}, {
			symbol: '\uD83E\uDDF6'
		}, {
			symbol: '\uD83E\uDDF5'
		}, {
			symbol: '\uD83E\uDDE5'
		}, {
			symbol: '\uD83E\uDD7C'
		}, {
			symbol: '\uD83D\uDC5A'
		}, {
			symbol: '\uD83D\uDC55'
		}, {
			symbol: '\uD83D\uDC56'
		}, {
			symbol: '\uD83D\uDC54'
		}, {
			symbol: '\uD83D\uDC57'
		}, {
			symbol: '\uD83D\uDC59'
		}, {
			symbol: '\uD83D\uDC58'
		}, {
			symbol: '\uD83E\uDD7F'
		}, {
			symbol: '\uD83D\uDC60'
		}, {
			symbol: '\uD83D\uDC61'
		}, {
			symbol: '\uD83D\uDC62'
		}, {
			symbol: '\uD83D\uDC5E'
		}, {
			symbol: '\uD83D\uDC5F'
		}, {
			symbol: '\uD83E\uDD7E'
		}, {
			symbol: '\uD83E\uDDE6'
		}, {
			symbol: '\uD83E\uDDE4'
		}, {
			symbol: '\uD83E\uDDE3'
		}, {
			symbol: '\uD83C\uDFA9'
		}, {
			symbol: '\uD83E\uDDE2'
		}, {
			symbol: '\uD83D\uDC52'
		}, {
			symbol: '\uD83C\uDF93'
		}, {
			symbol: '\u26D1\uFE0F'
		}, {
			symbol: '\uD83D\uDC51'
		}, {
			symbol: '\uD83D\uDC8D'
		}, {
			symbol: '\uD83D\uDC5D'
		}, {
			symbol: '\uD83D\uDC5B'
		}, {
			symbol: '\uD83D\uDC5C'
		}, {
			symbol: '\uD83D\uDCBC'
		}, {
			symbol: '\uD83C\uDF92'
		}, {
			symbol: '\uD83E\uDDF3'
		}, {
			symbol: '\uD83D\uDC53'
		}, {
			symbol: '\uD83D\uDD76\uFE0F'
		}, {
			symbol: '\uD83E\uDD7D'
		}, {
			symbol: '\uD83C\uDF02'
		}]
	}, {
		id: 2,
		code: 'ANIMALS',
		showForWindows: true,
		emoji: [{
			symbol: '\uD83D\uDC36'
		}, {
			symbol: '\uD83D\uDC31'
		}, {
			symbol: '\uD83D\uDC2D'
		}, {
			symbol: '\uD83D\uDC39'
		}, {
			symbol: '\uD83D\uDC30'
		}, {
			symbol: '\uD83E\uDD8A'
		}, {
			symbol: '\uD83D\uDC3B'
		}, {
			symbol: '\uD83D\uDC3C'
		}, {
			symbol: '\uD83D\uDC28'
		}, {
			symbol: '\uD83D\uDC2F'
		}, {
			symbol: '\uD83E\uDD81'
		}, {
			symbol: '\uD83D\uDC2E'
		}, {
			symbol: '\uD83D\uDC37'
		}, {
			symbol: '\uD83D\uDC3D'
		}, {
			symbol: '\uD83D\uDC38'
		}, {
			symbol: '\uD83D\uDC35'
		}, {
			symbol: '\uD83D\uDE48'
		}, {
			symbol: '\uD83D\uDE49'
		}, {
			symbol: '\uD83D\uDE4A'
		}, {
			symbol: '\uD83D\uDC12'
		}, {
			symbol: '\uD83D\uDC14'
		}, {
			symbol: '\uD83D\uDC27'
		}, {
			symbol: '\uD83D\uDC26'
		}, {
			symbol: '\uD83D\uDC24'
		}, {
			symbol: '\uD83D\uDC23'
		}, {
			symbol: '\uD83D\uDC25'
		}, {
			symbol: '\uD83E\uDD86'
		}, {
			symbol: '\uD83E\uDD85'
		}, {
			symbol: '\uD83E\uDD89'
		}, {
			symbol: '\uD83E\uDD87'
		}, {
			symbol: '\uD83D\uDC3A'
		}, {
			symbol: '\uD83D\uDC17'
		}, {
			symbol: '\uD83D\uDC34'
		}, {
			symbol: '\uD83E\uDD84'
		}, {
			symbol: '\uD83D\uDC1D'
		}, {
			symbol: '\uD83D\uDC1B'
		}, {
			symbol: '\uD83E\uDD8B'
		}, {
			symbol: '\uD83D\uDC0C'
		}, {
			symbol: '\uD83D\uDC1E'
		}, {
			symbol: '\uD83D\uDC1C'
		}, {
			symbol: '\uD83E\uDD9F'
		}, {
			symbol: '\uD83E\uDD97'
		}, {
			symbol: '\uD83D\uDD77\uFE0F'
		}, {
			symbol: '\uD83D\uDD78\uFE0F'
		}, {
			symbol: '\uD83E\uDD82'
		}, {
			symbol: '\uD83D\uDC22'
		}, {
			symbol: '\uD83D\uDC0D'
		}, {
			symbol: '\uD83E\uDD8E'
		}, {
			symbol: '\uD83E\uDD96'
		}, {
			symbol: '\uD83E\uDD95'
		}, {
			symbol: '\uD83D\uDC19'
		}, {
			symbol: '\uD83E\uDD91'
		}, {
			symbol: '\uD83E\uDD90'
		}, {
			symbol: '\uD83E\uDD9E'
		}, {
			symbol: '\uD83E\uDD80'
		}, {
			symbol: '\uD83D\uDC21'
		}, {
			symbol: '\uD83D\uDC20'
		}, {
			symbol: '\uD83D\uDC1F'
		}, {
			symbol: '\uD83D\uDC2C'
		}, {
			symbol: '\uD83D\uDC33'
		}, {
			symbol: '\uD83D\uDC0B'
		}, {
			symbol: '\uD83E\uDD88'
		}, {
			symbol: '\uD83D\uDC0A'
		}, {
			symbol: '\uD83D\uDC05'
		}, {
			symbol: '\uD83D\uDC06'
		}, {
			symbol: '\uD83E\uDD93'
		}, {
			symbol: '\uD83E\uDD8D'
		}, {
			symbol: '\uD83D\uDC18'
		}, {
			symbol: '\uD83E\uDD9B'
		}, {
			symbol: '\uD83E\uDD8F'
		}, {
			symbol: '\uD83D\uDC2A'
		}, {
			symbol: '\uD83D\uDC2B'
		}, {
			symbol: '\uD83E\uDD92'
		}, {
			symbol: '\uD83E\uDD98'
		}, {
			symbol: '\uD83D\uDC03'
		}, {
			symbol: '\uD83D\uDC02'
		}, {
			symbol: '\uD83D\uDC04'
		}, {
			symbol: '\uD83D\uDC0E'
		}, {
			symbol: '\uD83D\uDC16'
		}, {
			symbol: '\uD83D\uDC0F'
		}, {
			symbol: '\uD83D\uDC11'
		}, {
			symbol: '\uD83E\uDD99'
		}, {
			symbol: '\uD83D\uDC10'
		}, {
			symbol: '\uD83E\uDD8C'
		}, {
			symbol: '\uD83D\uDC15'
		}, {
			symbol: '\uD83D\uDC29'
		}, {
			symbol: '\uD83D\uDC08'
		}, {
			symbol: '\uD83D\uDC13'
		}, {
			symbol: '\uD83E\uDD83'
		}, {
			symbol: '\uD83E\uDD9A'
		}, {
			symbol: '\uD83E\uDD9C'
		}, {
			symbol: '\uD83E\uDDA2'
		}, {
			symbol: '\uD83D\uDD4A\uFE0F'
		}, {
			symbol: '\uD83D\uDC07'
		}, {
			symbol: '\uD83E\uDD9D'
		}, {
			symbol: '\uD83E\uDDA1'
		}, {
			symbol: '\uD83D\uDC01'
		}, {
			symbol: '\uD83D\uDC00'
		}, {
			symbol: '\uD83D\uDC3F\uFE0F'
		}, {
			symbol: '\uD83E\uDD94'
		}, {
			symbol: '\uD83D\uDC3E'
		}, {
			symbol: '\uD83D\uDC09'
		}, {
			symbol: '\uD83D\uDC32'
		}, {
			symbol: '\uD83C\uDF35'
		}, {
			symbol: '\uD83C\uDF84'
		}, {
			symbol: '\uD83C\uDF32'
		}, {
			symbol: '\uD83C\uDF33'
		}, {
			symbol: '\uD83C\uDF34'
		}, {
			symbol: '\uD83C\uDF31'
		}, {
			symbol: '\uD83C\uDF3F'
		}, {
			symbol: '\u2618\uFE0F'
		}, {
			symbol: '\uD83C\uDF40'
		}, {
			symbol: '\uD83C\uDF8D'
		}, {
			symbol: '\uD83C\uDF8B'
		}, {
			symbol: '\uD83C\uDF43'
		}, {
			symbol: '\uD83C\uDF42'
		}, {
			symbol: '\uD83C\uDF41'
		}, {
			symbol: '\uD83C\uDF44'
		}, {
			symbol: '\uD83D\uDC1A'
		}, {
			symbol: '\uD83C\uDF3E'
		}, {
			symbol: '\uD83D\uDC90'
		}, {
			symbol: '\uD83C\uDF37'
		}, {
			symbol: '\uD83C\uDF39'
		}, {
			symbol: '\uD83E\uDD40'
		}, {
			symbol: '\uD83C\uDF3A'
		}, {
			symbol: '\uD83C\uDF38'
		}, {
			symbol: '\uD83C\uDF3C'
		}, {
			symbol: '\uD83C\uDF3B'
		}, {
			symbol: '\uD83C\uDF1E'
		}, {
			symbol: '\uD83C\uDF1D'
		}, {
			symbol: '\uD83C\uDF1B'
		}, {
			symbol: '\uD83C\uDF1C'
		}, {
			symbol: '\uD83C\uDF1A'
		}, {
			symbol: '\uD83C\uDF15'
		}, {
			symbol: '\uD83C\uDF16'
		}, {
			symbol: '\uD83C\uDF17'
		}, {
			symbol: '\uD83C\uDF18'
		}, {
			symbol: '\uD83C\uDF11'
		}, {
			symbol: '\uD83C\uDF12'
		}, {
			symbol: '\uD83C\uDF13'
		}, {
			symbol: '\uD83C\uDF14'
		}, {
			symbol: '\uD83C\uDF19'
		}, {
			symbol: '\uD83C\uDF0E'
		}, {
			symbol: '\uD83C\uDF0D'
		}, {
			symbol: '\uD83C\uDF0F'
		}, {
			symbol: '\uD83D\uDCAB'
		}, {
			symbol: '\u2B50'
		}, {
			symbol: '\uD83C\uDF1F'
		}, {
			symbol: '\u2728'
		}, {
			symbol: '\u26A1'
		}, {
			symbol: '\u2604\uFE0F'
		}, {
			symbol: '\uD83D\uDCA5'
		}, {
			symbol: '\uD83D\uDD25'
		}, {
			symbol: '\uD83C\uDF2A\uFE0F'
		}, {
			symbol: '\uD83C\uDF08'
		}, {
			symbol: '\u2600\uFE0F'
		}, {
			symbol: '\uD83C\uDF24\uFE0F'
		}, {
			symbol: '\uD83C\uDF25\uFE0F'
		}, {
			symbol: '\uD83C\uDF26\uFE0F'
		}, {
			symbol: '\uD83C\uDF27\uFE0F'
		}, {
			symbol: '\uD83C\uDF29\uFE0F'
		}, {
			symbol: '\uD83C\uDF28\uFE0F'
		}, {
			symbol: '\u2744\uFE0F'
		}, {
			symbol: '\u2603\uFE0F'
		}, {
			symbol: '\u26C4'
		}, {
			symbol: '\uD83C\uDF2C\uFE0F'
		}, {
			symbol: '\uD83D\uDCA8'
		}, {
			symbol: '\uD83D\uDCA7'
		}, {
			symbol: '\uD83D\uDCA6'
		}, {
			symbol: '\u2614'
		}, {
			symbol: '\u2602\uFE0F'
		}, {
			symbol: '\uD83C\uDF0A'
		}, {
			symbol: '\uD83C\uDF2B\uFE0F'
		}]
	}, {
		id: 3,
		code: 'FOOD',
		showForWindows: true,
		emoji: [{
			symbol: '\uD83C\uDF4F'
		}, {
			symbol: '\uD83C\uDF4E'
		}, {
			symbol: '\uD83C\uDF50'
		}, {
			symbol: '\uD83C\uDF4A'
		}, {
			symbol: '\uD83C\uDF4B'
		}, {
			symbol: '\uD83C\uDF4C'
		}, {
			symbol: '\uD83C\uDF49'
		}, {
			symbol: '\uD83C\uDF47'
		}, {
			symbol: '\uD83C\uDF53'
		}, {
			symbol: '\uD83C\uDF48'
		}, {
			symbol: '\uD83C\uDF52'
		}, {
			symbol: '\uD83C\uDF51'
		}, {
			symbol: '\uD83E\uDD6D'
		}, {
			symbol: '\uD83C\uDF4D'
		}, {
			symbol: '\uD83E\uDD65'
		}, {
			symbol: '\uD83E\uDD5D'
		}, {
			symbol: '\uD83C\uDF45'
		}, {
			symbol: '\uD83C\uDF46'
		}, {
			symbol: '\uD83E\uDD51'
		}, {
			symbol: '\uD83E\uDD66'
		}, {
			symbol: '\uD83E\uDD6C'
		}, {
			symbol: '\uD83E\uDD52'
		}, {
			symbol: '\uD83C\uDF36\uFE0F'
		}, {
			symbol: '\uD83C\uDF3D'
		}, {
			symbol: '\uD83E\uDD55'
		}, {
			symbol: '\uD83E\uDD54'
		}, {
			symbol: '\uD83C\uDF60'
		}, {
			symbol: '\uD83E\uDD50'
		}, {
			symbol: '\uD83E\uDD6F'
		}, {
			symbol: '\uD83C\uDF5E'
		}, {
			symbol: '\uD83E\uDD56'
		}, {
			symbol: '\uD83E\uDD68'
		}, {
			symbol: '\uD83E\uDDC0'
		}, {
			symbol: '\uD83E\uDD5A'
		}, {
			symbol: '\uD83C\uDF73'
		}, {
			symbol: '\uD83E\uDD5E'
		}, {
			symbol: '\uD83E\uDD53'
		}, {
			symbol: '\uD83E\uDD69'
		}, {
			symbol: '\uD83C\uDF57'
		}, {
			symbol: '\uD83C\uDF56'
		}, {
			symbol: '\uD83E\uDDB4'
		}, {
			symbol: '\uD83C\uDF2D'
		}, {
			symbol: '\uD83C\uDF54'
		}, {
			symbol: '\uD83C\uDF5F'
		}, {
			symbol: '\uD83C\uDF55'
		}, {
			symbol: '\uD83E\uDD6A'
		}, {
			symbol: '\uD83E\uDD59'
		}, {
			symbol: '\uD83C\uDF2E'
		}, {
			symbol: '\uD83C\uDF2F'
		}, {
			symbol: '\uD83E\uDD57'
		}, {
			symbol: '\uD83E\uDD58'
		}, {
			symbol: '\uD83E\uDD6B'
		}, {
			symbol: '\uD83C\uDF5D'
		}, {
			symbol: '\uD83C\uDF5C'
		}, {
			symbol: '\uD83C\uDF72'
		}, {
			symbol: '\uD83C\uDF5B'
		}, {
			symbol: '\uD83C\uDF63'
		}, {
			symbol: '\uD83C\uDF71'
		}, {
			symbol: '\uD83E\uDD5F'
		}, {
			symbol: '\uD83C\uDF64'
		}, {
			symbol: '\uD83C\uDF59'
		}, {
			symbol: '\uD83C\uDF5A'
		}, {
			symbol: '\uD83C\uDF58'
		}, {
			symbol: '\uD83C\uDF65'
		}, {
			symbol: '\uD83E\uDD60'
		}, {
			symbol: '\uD83E\uDD6E'
		}, {
			symbol: '\uD83C\uDF62'
		}, {
			symbol: '\uD83C\uDF61'
		}, {
			symbol: '\uD83C\uDF67'
		}, {
			symbol: '\uD83C\uDF68'
		}, {
			symbol: '\uD83C\uDF66'
		}, {
			symbol: '\uD83E\uDD67'
		}, {
			symbol: '\uD83E\uDDC1'
		}, {
			symbol: '\uD83C\uDF70'
		}, {
			symbol: '\uD83C\uDF82'
		}, {
			symbol: '\uD83C\uDF6E'
		}, {
			symbol: '\uD83C\uDF6D'
		}, {
			symbol: '\uD83C\uDF6C'
		}, {
			symbol: '\uD83C\uDF6B'
		}, {
			symbol: '\uD83C\uDF7F'
		}, {
			symbol: '\uD83C\uDF69'
		}, {
			symbol: '\uD83C\uDF6A'
		}, {
			symbol: '\uD83C\uDF30'
		}, {
			symbol: '\uD83E\uDD5C'
		}, {
			symbol: '\uD83C\uDF6F'
		}, {
			symbol: '\uD83E\uDD5B'
		}, {
			symbol: '\uD83C\uDF7C'
		}, {
			symbol: '\u2615'
		}, {
			symbol: '\uD83C\uDF75'
		}, {
			symbol: '\uD83E\uDD64'
		}, {
			symbol: '\uD83C\uDF76'
		}, {
			symbol: '\uD83C\uDF7A'
		}, {
			symbol: '\uD83C\uDF7B'
		}, {
			symbol: '\uD83E\uDD42'
		}, {
			symbol: '\uD83C\uDF77'
		}, {
			symbol: '\uD83E\uDD43'
		}, {
			symbol: '\uD83C\uDF78'
		}, {
			symbol: '\uD83C\uDF79'
		}, {
			symbol: '\uD83C\uDF7E'
		}, {
			symbol: '\uD83E\uDD44'
		}, {
			symbol: '\uD83C\uDF74'
		}, {
			symbol: '\uD83C\uDF7D\uFE0F'
		}, {
			symbol: '\uD83E\uDD63'
		}, {
			symbol: '\uD83E\uDD61'
		}, {
			symbol: '\uD83E\uDD62'
		}, {
			symbol: '\uD83E\uDDC2'
		}]
	}, {
		id: 4,
		code: 'HOBBY',
		showForWindows: true,
		emoji: [{
			symbol: '\u26BD'
		}, {
			symbol: '\uD83C\uDFC0'
		}, {
			symbol: '\uD83C\uDFC8'
		}, {
			symbol: '\u26BE'
		}, {
			symbol: '\uD83E\uDD4E'
		}, {
			symbol: '\uD83C\uDFBE'
		}, {
			symbol: '\uD83C\uDFD0'
		}, {
			symbol: '\uD83C\uDFC9'
		}, {
			symbol: '\uD83E\uDD4F'
		}, {
			symbol: '\uD83C\uDFB1'
		}, {
			symbol: '\uD83C\uDFD3'
		}, {
			symbol: '\uD83C\uDFF8'
		}, {
			symbol: '\uD83C\uDFD2'
		}, {
			symbol: '\uD83C\uDFD1'
		}, {
			symbol: '\uD83E\uDD4D'
		}, {
			symbol: '\uD83C\uDFCF'
		}, {
			symbol: '\uD83E\uDD45'
		}, {
			symbol: '\u26F3'
		}, {
			symbol: '\uD83C\uDFF9'
		}, {
			symbol: '\uD83C\uDFA3'
		}, {
			symbol: '\uD83E\uDD4A'
		}, {
			symbol: '\uD83E\uDD4B'
		}, {
			symbol: '\uD83C\uDFBD'
		}, {
			symbol: '\uD83D\uDEF9'
		}, {
			symbol: '\uD83D\uDEF7'
		}, {
			symbol: '\u26F8\uFE0F'
		}, {
			symbol: '\uD83E\uDD4C'
		}, {
			symbol: '\uD83C\uDFBF'
		}, {
			symbol: '\u26F7\uFE0F'
		}, {
			symbol: '\uD83C\uDFC2'
		}, {
			symbol: '\uD83C\uDFCB\uFE0F'
		}, {
			symbol: '\uD83E\uDD3C'
		}, {
			symbol: '\uD83E\uDD38'
		}, {
			symbol: '\u26F9\uFE0F'
		}, {
			symbol: '\uD83E\uDD3A'
		}, {
			symbol: '\uD83E\uDD3E'
		}, {
			symbol: '\uD83C\uDFCC\uFE0F'
		}, {
			symbol: '\uD83C\uDFC7'
		}, {
			symbol: '\uD83E\uDDD8'
		}, {
			symbol: '\uD83C\uDFC4'
		}, {
			symbol: '\uD83C\uDFCA'
		}, {
			symbol: '\uD83E\uDD3D'
		}, {
			symbol: '\uD83D\uDEA3'
		}, {
			symbol: '\uD83E\uDDD7'
		}, {
			symbol: '\uD83D\uDEB5'
		}, {
			symbol: '\uD83D\uDEB4'
		}, {
			symbol: '\uD83C\uDFC6'
		}, {
			symbol: '\uD83E\uDD47'
		}, {
			symbol: '\uD83E\uDD48'
		}, {
			symbol: '\uD83E\uDD49'
		}, {
			symbol: '\uD83C\uDFC5'
		}, {
			symbol: '\uD83C\uDF96\uFE0F'
		}, {
			symbol: '\uD83C\uDFF5\uFE0F'
		}, {
			symbol: '\uD83C\uDF97\uFE0F'
		}, {
			symbol: '\uD83C\uDFAB'
		}, {
			symbol: '\uD83C\uDF9F\uFE0F'
		}, {
			symbol: '\uD83C\uDFAA'
		}, {
			symbol: '\uD83E\uDD39'
		}, {
			symbol: '\uD83C\uDFAD'
		}, {
			symbol: '\uD83C\uDFA8'
		}, {
			symbol: '\uD83C\uDFAC'
		}, {
			symbol: '\uD83C\uDFA4'
		}, {
			symbol: '\uD83C\uDFA7'
		}, {
			symbol: '\uD83C\uDFBC'
		}, {
			symbol: '\uD83C\uDFB9'
		}, {
			symbol: '\uD83E\uDD41'
		}, {
			symbol: '\uD83C\uDFB7'
		}, {
			symbol: '\uD83C\uDFBA'
		}, {
			symbol: '\uD83C\uDFB8'
		}, {
			symbol: '\uD83C\uDFBB'
		}, {
			symbol: '\uD83C\uDFB2'
		}, {
			symbol: '\u265F\uFE0F'
		}, {
			symbol: '\uD83C\uDFAF'
		}, {
			symbol: '\uD83C\uDFB3'
		}, {
			symbol: '\uD83C\uDFAE'
		}, {
			symbol: '\uD83C\uDFB0'
		}, {
			symbol: '\uD83E\uDDE9'
		}]
	}, {
		id: 5,
		code: 'TRAVEL',
		showForWindows: true,
		emoji: [{
			symbol: '\uD83D\uDE97'
		}, {
			symbol: '\uD83D\uDE95'
		}, {
			symbol: '\uD83D\uDE99'
		}, {
			symbol: '\uD83D\uDE8C'
		}, {
			symbol: '\uD83D\uDE8E'
		}, {
			symbol: '\uD83C\uDFCE\uFE0F'
		}, {
			symbol: '\uD83D\uDE93'
		}, {
			symbol: '\uD83D\uDE91'
		}, {
			symbol: '\uD83D\uDE92'
		}, {
			symbol: '\uD83D\uDE90'
		}, {
			symbol: '\uD83D\uDE9A'
		}, {
			symbol: '\uD83D\uDE9B'
		}, {
			symbol: '\uD83D\uDE9C'
		}, {
			symbol: '\uD83D\uDEF4'
		}, {
			symbol: '\uD83D\uDEB2'
		}, {
			symbol: '\uD83D\uDEF5'
		}, {
			symbol: '\uD83C\uDFCD\uFE0F'
		}, {
			symbol: '\uD83D\uDEA8'
		}, {
			symbol: '\uD83D\uDE94'
		}, {
			symbol: '\uD83D\uDE8D'
		}, {
			symbol: '\uD83D\uDE98'
		}, {
			symbol: '\uD83D\uDE96'
		}, {
			symbol: '\uD83D\uDEA1'
		}, {
			symbol: '\uD83D\uDEA0'
		}, {
			symbol: '\uD83D\uDE9F'
		}, {
			symbol: '\uD83D\uDE83'
		}, {
			symbol: '\uD83D\uDE8B'
		}, {
			symbol: '\uD83D\uDE9E'
		}, {
			symbol: '\uD83D\uDE9D'
		}, {
			symbol: '\uD83D\uDE84'
		}, {
			symbol: '\uD83D\uDE85'
		}, {
			symbol: '\uD83D\uDE88'
		}, {
			symbol: '\uD83D\uDE82'
		}, {
			symbol: '\uD83D\uDE86'
		}, {
			symbol: '\uD83D\uDE87'
		}, {
			symbol: '\uD83D\uDE8A'
		}, {
			symbol: '\uD83D\uDE89'
		}, {
			symbol: '\u2708\uFE0F'
		}, {
			symbol: '\uD83D\uDEEB'
		}, {
			symbol: '\uD83D\uDEEC'
		}, {
			symbol: '\uD83D\uDEE9\uFE0F'
		}, {
			symbol: '\uD83D\uDCBA'
		}, {
			symbol: '\uD83D\uDEF0\uFE0F'
		}, {
			symbol: '\uD83D\uDE80'
		}, {
			symbol: '\uD83D\uDEF8'
		}, {
			symbol: '\uD83D\uDE81'
		}, {
			symbol: '\uD83D\uDEF6'
		}, {
			symbol: '\u26F5'
		}, {
			symbol: '\uD83D\uDEA4'
		}, {
			symbol: '\uD83D\uDEE5\uFE0F'
		}, {
			symbol: '\uD83D\uDEF3\uFE0F'
		}, {
			symbol: '\u26F4\uFE0F'
		}, {
			symbol: '\uD83D\uDEA2'
		}, {
			symbol: '\u2693'
		}, {
			symbol: '\u26FD'
		}, {
			symbol: '\uD83D\uDEA7'
		}, {
			symbol: '\uD83D\uDEA6'
		}, {
			symbol: '\uD83D\uDEA5'
		}, {
			symbol: '\uD83D\uDE8F'
		}, {
			symbol: '\uD83D\uDDFA\uFE0F'
		}, {
			symbol: '\uD83D\uDDFF'
		}, {
			symbol: '\uD83D\uDDFD'
		}, {
			symbol: '\uD83D\uDDFC'
		}, {
			symbol: '\uD83C\uDFF0'
		}, {
			symbol: '\uD83C\uDFEF'
		}, {
			symbol: '\uD83C\uDFDF\uFE0F'
		}, {
			symbol: '\uD83C\uDFA1'
		}, {
			symbol: '\uD83C\uDFA2'
		}, {
			symbol: '\uD83C\uDFA0'
		}, {
			symbol: '\u26F2'
		}, {
			symbol: '\u26F1\uFE0F'
		}, {
			symbol: '\uD83C\uDFD6\uFE0F'
		}, {
			symbol: '\uD83C\uDFDD\uFE0F'
		}, {
			symbol: '\uD83C\uDFDC\uFE0F'
		}, {
			symbol: '\uD83C\uDF0B'
		}, {
			symbol: '\u26F0\uFE0F'
		}, {
			symbol: '\uD83C\uDFD4\uFE0F'
		}, {
			symbol: '\uD83D\uDDFB'
		}, {
			symbol: '\uD83C\uDFD5\uFE0F'
		}, {
			symbol: '\u26FA'
		}, {
			symbol: '\uD83C\uDFE0'
		}, {
			symbol: '\uD83C\uDFE1'
		}, {
			symbol: '\uD83C\uDFD8\uFE0F'
		}, {
			symbol: '\uD83C\uDFDA\uFE0F'
		}, {
			symbol: '\uD83C\uDFD7\uFE0F'
		}, {
			symbol: '\uD83C\uDFED'
		}, {
			symbol: '\uD83C\uDFE2'
		}, {
			symbol: '\uD83C\uDFEC'
		}, {
			symbol: '\uD83C\uDFE3'
		}, {
			symbol: '\uD83C\uDFE4'
		}, {
			symbol: '\uD83C\uDFE5'
		}, {
			symbol: '\uD83C\uDFE6'
		}, {
			symbol: '\uD83C\uDFE8'
		}, {
			symbol: '\uD83C\uDFEA'
		}, {
			symbol: '\uD83C\uDFEB'
		}, {
			symbol: '\uD83C\uDFE9'
		}, {
			symbol: '\uD83D\uDC92'
		}, {
			symbol: '\uD83C\uDFDB\uFE0F'
		}, {
			symbol: '\u26EA'
		}, {
			symbol: '\uD83D\uDD4C'
		}, {
			symbol: '\uD83D\uDD4D'
		}, {
			symbol: '\uD83D\uDD4B'
		}, {
			symbol: '\u26E9\uFE0F'
		}, {
			symbol: '\uD83D\uDEE4\uFE0F'
		}, {
			symbol: '\uD83D\uDEE3\uFE0F'
		}, {
			symbol: '\uD83D\uDDFE'
		}, {
			symbol: '\uD83C\uDF91'
		}, {
			symbol: '\uD83C\uDFDE\uFE0F'
		}, {
			symbol: '\uD83C\uDF05'
		}, {
			symbol: '\uD83C\uDF04'
		}, {
			symbol: '\uD83C\uDF20'
		}, {
			symbol: '\uD83C\uDF87'
		}, {
			symbol: '\uD83C\uDF86'
		}, {
			symbol: '\uD83C\uDF07'
		}, {
			symbol: '\uD83C\uDF06'
		}, {
			symbol: '\uD83C\uDFD9\uFE0F'
		}, {
			symbol: '\uD83C\uDF03'
		}, {
			symbol: '\uD83C\uDF0C'
		}, {
			symbol: '\uD83C\uDF09'
		}, {
			symbol: '\uD83C\uDF01'
		}]
	}, {
		id: 6,
		code: 'OBJECTS',
		showForWindows: true,
		emoji: [{
			symbol: '\u231A'
		}, {
			symbol: '\uD83D\uDCF1'
		}, {
			symbol: '\uD83D\uDCF2'
		}, {
			symbol: '\uD83D\uDCBB'
		}, {
			symbol: '\u2328\uFE0F'
		}, {
			symbol: '\uD83D\uDDA5\uFE0F'
		}, {
			symbol: '\uD83D\uDDA8\uFE0F'
		}, {
			symbol: '\uD83D\uDDB1\uFE0F'
		}, {
			symbol: '\uD83D\uDDB2\uFE0F'
		}, {
			symbol: '\uD83D\uDD79\uFE0F'
		}, {
			symbol: '\uD83D\uDDDC\uFE0F'
		}, {
			symbol: '\uD83D\uDCBD'
		}, {
			symbol: '\uD83D\uDCBE'
		}, {
			symbol: '\uD83D\uDCBF'
		}, {
			symbol: '\uD83D\uDCC0'
		}, {
			symbol: '\uD83D\uDCFC'
		}, {
			symbol: '\uD83D\uDCF7'
		}, {
			symbol: '\uD83D\uDCF8'
		}, {
			symbol: '\uD83D\uDCF9'
		}, {
			symbol: '\uD83C\uDFA5'
		}, {
			symbol: '\uD83D\uDCFD\uFE0F'
		}, {
			symbol: '\uD83C\uDF9E\uFE0F'
		}, {
			symbol: '\uD83D\uDCDE'
		}, {
			symbol: '\u260E\uFE0F'
		}, {
			symbol: '\uD83D\uDCDF'
		}, {
			symbol: '\uD83D\uDCE0'
		}, {
			symbol: '\uD83D\uDCFA'
		}, {
			symbol: '\uD83D\uDCFB'
		}, {
			symbol: '\uD83C\uDF99\uFE0F'
		}, {
			symbol: '\uD83C\uDF9A\uFE0F'
		}, {
			symbol: '\uD83C\uDF9B\uFE0F'
		}, {
			symbol: '\uD83E\uDDED'
		}, {
			symbol: '\u23F1\uFE0F'
		}, {
			symbol: '\u23F2\uFE0F'
		}, {
			symbol: '\u23F0'
		}, {
			symbol: '\uD83D\uDD70\uFE0F'
		}, {
			symbol: '\u231B'
		}, {
			symbol: '\u23F3'
		}, {
			symbol: '\uD83D\uDCE1'
		}, {
			symbol: '\uD83D\uDD0B'
		}, {
			symbol: '\uD83D\uDD0C'
		}, {
			symbol: '\uD83D\uDCA1'
		}, {
			symbol: '\uD83D\uDD26'
		}, {
			symbol: '\uD83D\uDD6F\uFE0F'
		}, {
			symbol: '\uD83E\uDDEF'
		}, {
			symbol: '\uD83D\uDEE2\uFE0F'
		}, {
			symbol: '\uD83D\uDCB8'
		}, {
			symbol: '\uD83D\uDCB5'
		}, {
			symbol: '\uD83D\uDCB4'
		}, {
			symbol: '\uD83D\uDCB6'
		}, {
			symbol: '\uD83D\uDCB7'
		}, {
			symbol: '\uD83D\uDCB0'
		}, {
			symbol: '\uD83D\uDCB3'
		}, {
			symbol: '\uD83D\uDC8E'
		}, {
			symbol: '\u2696\uFE0F'
		}, {
			symbol: '\uD83E\uDDF0'
		}, {
			symbol: '\uD83D\uDD27'
		}, {
			symbol: '\uD83D\uDD28'
		}, {
			symbol: '\u2692\uFE0F'
		}, {
			symbol: '\uD83D\uDEE0\uFE0F'
		}, {
			symbol: '\u26CF\uFE0F'
		}, {
			symbol: '\uD83D\uDD29'
		}, {
			symbol: '\u2699\uFE0F'
		}, {
			symbol: '\uD83E\uDDF1'
		}, {
			symbol: '\u26D3\uFE0F'
		}, {
			symbol: '\uD83E\uDDF2'
		}, {
			symbol: '\uD83D\uDD2B'
		}, {
			symbol: '\uD83D\uDCA3'
		}, {
			symbol: '\uD83E\uDDE8'
		}, {
			symbol: '\uD83D\uDD2A'
		}, {
			symbol: '\uD83D\uDDE1\uFE0F'
		}, {
			symbol: '\u2694\uFE0F'
		}, {
			symbol: '\uD83D\uDEE1\uFE0F'
		}, {
			symbol: '\uD83D\uDEAC'
		}, {
			symbol: '\u26B0\uFE0F'
		}, {
			symbol: '\u26B1\uFE0F'
		}, {
			symbol: '\uD83C\uDFFA'
		}, {
			symbol: '\uD83D\uDD2E'
		}, {
			symbol: '\uD83D\uDCFF'
		}, {
			symbol: '\uD83E\uDDFF'
		}, {
			symbol: '\uD83D\uDC88'
		}, {
			symbol: '\u2697\uFE0F'
		}, {
			symbol: '\uD83D\uDD2D'
		}, {
			symbol: '\uD83D\uDD2C'
		}, {
			symbol: '\uD83D\uDD73\uFE0F'
		}, {
			symbol: '\uD83D\uDC8A'
		}, {
			symbol: '\uD83D\uDC89'
		}, {
			symbol: '\uD83E\uDDEC'
		}, {
			symbol: '\uD83E\uDDA0'
		}, {
			symbol: '\uD83E\uDDEB'
		}, {
			symbol: '\uD83E\uDDEA'
		}, {
			symbol: '\uD83C\uDF21\uFE0F'
		}, {
			symbol: '\uD83E\uDDF9'
		}, {
			symbol: '\uD83E\uDDFA'
		}, {
			symbol: '\uD83E\uDDFB'
		}, {
			symbol: '\uD83D\uDEBD'
		}, {
			symbol: '\uD83D\uDEB0'
		}, {
			symbol: '\uD83D\uDEBF'
		}, {
			symbol: '\uD83D\uDEC1'
		}, {
			symbol: '\uD83D\uDEC0'
		}, {
			symbol: '\uD83E\uDDFC'
		}, {
			symbol: '\uD83E\uDDFD'
		}, {
			symbol: '\uD83E\uDDF4'
		}, {
			symbol: '\uD83D\uDECE\uFE0F'
		}, {
			symbol: '\uD83D\uDD11'
		}, {
			symbol: '\uD83D\uDDDD\uFE0F'
		}, {
			symbol: '\uD83D\uDEAA'
		}, {
			symbol: '\uD83D\uDECB\uFE0F'
		}, {
			symbol: '\uD83D\uDECF\uFE0F'
		}, {
			symbol: '\uD83D\uDECC'
		}, {
			symbol: '\uD83E\uDDF8'
		}, {
			symbol: '\uD83D\uDDBC\uFE0F'
		}, {
			symbol: '\uD83D\uDECD\uFE0F'
		}, {
			symbol: '\uD83D\uDED2'
		}, {
			symbol: '\uD83C\uDF81'
		}, {
			symbol: '\uD83C\uDF88'
		}, {
			symbol: '\uD83C\uDF8F'
		}, {
			symbol: '\uD83C\uDF80'
		}, {
			symbol: '\uD83C\uDF8A'
		}, {
			symbol: '\uD83C\uDF89'
		}, {
			symbol: '\uD83C\uDF8E'
		}, {
			symbol: '\uD83C\uDFEE'
		}, {
			symbol: '\uD83C\uDF90'
		}, {
			symbol: '\uD83E\uDDE7'
		}, {
			symbol: '\u2709\uFE0F'
		}, {
			symbol: '\uD83D\uDCE9'
		}, {
			symbol: '\uD83D\uDCE8'
		}, {
			symbol: '\uD83D\uDCE7'
		}, {
			symbol: '\uD83D\uDC8C'
		}, {
			symbol: '\uD83D\uDCE5'
		}, {
			symbol: '\uD83D\uDCE4'
		}, {
			symbol: '\uD83D\uDCE6'
		}, {
			symbol: '\uD83C\uDFF7\uFE0F'
		}, {
			symbol: '\uD83D\uDCEA'
		}, {
			symbol: '\uD83D\uDCEB'
		}, {
			symbol: '\uD83D\uDCEC'
		}, {
			symbol: '\uD83D\uDCED'
		}, {
			symbol: '\uD83D\uDCEE'
		}, {
			symbol: '\uD83D\uDCEF'
		}, {
			symbol: '\uD83D\uDCDC'
		}, {
			symbol: '\uD83D\uDCC3'
		}, {
			symbol: '\uD83D\uDCC4'
		}, {
			symbol: '\uD83D\uDCD1'
		}, {
			symbol: '\uD83E\uDDFE'
		}, {
			symbol: '\uD83D\uDCCA'
		}, {
			symbol: '\uD83D\uDCC8'
		}, {
			symbol: '\uD83D\uDCC9'
		}, {
			symbol: '\uD83D\uDDD2\uFE0F'
		}, {
			symbol: '\uD83D\uDDD3\uFE0F'
		}, {
			symbol: '\uD83D\uDCC6'
		}, {
			symbol: '\uD83D\uDCC5'
		}, {
			symbol: '\uD83D\uDDD1\uFE0F'
		}, {
			symbol: '\uD83D\uDCC7'
		}, {
			symbol: '\uD83D\uDDC3\uFE0F'
		}, {
			symbol: '\uD83D\uDDF3\uFE0F'
		}, {
			symbol: '\uD83D\uDDC4\uFE0F'
		}, {
			symbol: '\uD83D\uDCCB'
		}, {
			symbol: '\uD83D\uDCC1'
		}, {
			symbol: '\uD83D\uDCC2'
		}, {
			symbol: '\uD83D\uDDC2\uFE0F'
		}, {
			symbol: '\uD83D\uDDDE\uFE0F'
		}, {
			symbol: '\uD83D\uDCF0'
		}, {
			symbol: '\uD83D\uDCD3'
		}, {
			symbol: '\uD83D\uDCD4'
		}, {
			symbol: '\uD83D\uDCD2'
		}, {
			symbol: '\uD83D\uDCD5'
		}, {
			symbol: '\uD83D\uDCD7'
		}, {
			symbol: '\uD83D\uDCD8'
		}, {
			symbol: '\uD83D\uDCD9'
		}, {
			symbol: '\uD83D\uDCDA'
		}, {
			symbol: '\uD83D\uDCD6'
		}, {
			symbol: '\uD83D\uDD16'
		}, {
			symbol: '\uD83E\uDDF7'
		}, {
			symbol: '\uD83D\uDD17'
		}, {
			symbol: '\uD83D\uDCCE'
		}, {
			symbol: '\uD83D\uDD87\uFE0F'
		}, {
			symbol: '\uD83D\uDCD0'
		}, {
			symbol: '\uD83D\uDCCF'
		}, {
			symbol: '\uD83D\uDCCC'
		}, {
			symbol: '\uD83D\uDCCD'
		}, {
			symbol: '\u2702\uFE0F'
		}, {
			symbol: '\uD83D\uDD8A\uFE0F'
		}, {
			symbol: '\uD83D\uDD8B\uFE0F'
		}, {
			symbol: '\u2712\uFE0F'
		}, {
			symbol: '\uD83D\uDD8C\uFE0F'
		}, {
			symbol: '\uD83D\uDD8D\uFE0F'
		}, {
			symbol: '\uD83D\uDCDD'
		}, {
			symbol: '\u270F\uFE0F'
		}, {
			symbol: '\uD83D\uDD0D'
		}, {
			symbol: '\uD83D\uDD0E'
		}, {
			symbol: '\uD83D\uDD0F'
		}, {
			symbol: '\uD83D\uDD10'
		}, {
			symbol: '\uD83D\uDD12'
		}, {
			symbol: '\uD83D\uDD13'
		}]
	}, {
		id: 7,
		code: 'SYMBOLS',
		showForWindows: true,
		emoji: [{
			symbol: '\u2764\uFE0F'
		}, {
			symbol: '\uD83E\uDDE1'
		}, {
			symbol: '\uD83D\uDC9B'
		}, {
			symbol: '\uD83D\uDC9A'
		}, {
			symbol: '\uD83D\uDC99'
		}, {
			symbol: '\uD83D\uDC9C'
		}, {
			symbol: '\uD83D\uDDA4'
		}, {
			symbol: '\uD83D\uDC94'
		}, {
			symbol: '\u2763\uFE0F'
		}, {
			symbol: '\uD83D\uDC95'
		}, {
			symbol: '\uD83D\uDC9E'
		}, {
			symbol: '\uD83D\uDC93'
		}, {
			symbol: '\uD83D\uDC97'
		}, {
			symbol: '\uD83D\uDC96'
		}, {
			symbol: '\uD83D\uDC98'
		}, {
			symbol: '\uD83D\uDC9D'
		}, {
			symbol: '\uD83D\uDC9F'
		}, {
			symbol: '\u262E\uFE0F'
		}, {
			symbol: '\u271D\uFE0F'
		}, {
			symbol: '\u262A\uFE0F'
		}, {
			symbol: '\uD83D\uDD49\uFE0F'
		}, {
			symbol: '\u2638\uFE0F'
		}, {
			symbol: '\u2721\uFE0F'
		}, {
			symbol: '\uD83D\uDD2F'
		}, {
			symbol: '\uD83D\uDD4E'
		}, {
			symbol: '\u262F\uFE0F'
		}, {
			symbol: '\u2626\uFE0F'
		}, {
			symbol: '\uD83D\uDED0'
		}, {
			symbol: '\u26CE'
		}, {
			symbol: '\u2648'
		}, {
			symbol: '\u2649'
		}, {
			symbol: '\u264A'
		}, {
			symbol: '\u264B'
		}, {
			symbol: '\u264C'
		}, {
			symbol: '\u264D'
		}, {
			symbol: '\u264E'
		}, {
			symbol: '\u264F'
		}, {
			symbol: '\u2650'
		}, {
			symbol: '\u2651'
		}, {
			symbol: '\u2652'
		}, {
			symbol: '\u2653'
		}, {
			symbol: '\uD83C\uDD94'
		}, {
			symbol: '\u269B\uFE0F'
		}, {
			symbol: '\uD83C\uDE51'
		}, {
			symbol: '\u2622\uFE0F'
		}, {
			symbol: '\u2623\uFE0F'
		}, {
			symbol: '\uD83D\uDCF4'
		}, {
			symbol: '\uD83D\uDCF3'
		}, {
			symbol: '\uD83C\uDE36'
		}, {
			symbol: '\uD83C\uDE1A'
		}, {
			symbol: '\uD83C\uDE38'
		}, {
			symbol: '\uD83C\uDE3A'
		}, {
			symbol: '\uD83C\uDE37\uFE0F'
		}, {
			symbol: '\u2734\uFE0F'
		}, {
			symbol: '\uD83C\uDD9A'
		}, {
			symbol: '\uD83D\uDCAE'
		}, {
			symbol: '\uD83C\uDE50'
		}, {
			symbol: '\u3299\uFE0F'
		}, {
			symbol: '\u3297\uFE0F'
		}, {
			symbol: '\uD83C\uDE34'
		}, {
			symbol: '\uD83C\uDE35'
		}, {
			symbol: '\uD83C\uDE39'
		}, {
			symbol: '\uD83C\uDE32'
		}, {
			symbol: '\uD83C\uDD70\uFE0F'
		}, {
			symbol: '\uD83C\uDD71\uFE0F'
		}, {
			symbol: '\uD83C\uDD8E'
		}, {
			symbol: '\uD83C\uDD91'
		}, {
			symbol: '\uD83C\uDD7E\uFE0F'
		}, {
			symbol: '\uD83C\uDD98'
		}, {
			symbol: '\u274C'
		}, {
			symbol: '\u2B55'
		}, {
			symbol: '\uD83D\uDED1'
		}, {
			symbol: '\u26D4'
		}, {
			symbol: '\uD83D\uDCDB'
		}, {
			symbol: '\uD83D\uDEAB'
		}, {
			symbol: '\uD83D\uDCAF'
		}, {
			symbol: '\uD83D\uDCA2'
		}, {
			symbol: '\u2668\uFE0F'
		}, {
			symbol: '\uD83D\uDEB7'
		}, {
			symbol: '\uD83D\uDEAF'
		}, {
			symbol: '\uD83D\uDEB3'
		}, {
			symbol: '\uD83D\uDEB1'
		}, {
			symbol: '\uD83D\uDD1E'
		}, {
			symbol: '\uD83D\uDCF5'
		}, {
			symbol: '\uD83D\uDEAD'
		}, {
			symbol: '\u2757'
		}, {
			symbol: '\u2755'
		}, {
			symbol: '\u2753'
		}, {
			symbol: '\u2754'
		}, {
			symbol: '\u203C\uFE0F'
		}, {
			symbol: '\u2049\uFE0F'
		}, {
			symbol: '\uD83D\uDD05'
		}, {
			symbol: '\uD83D\uDD06'
		}, {
			symbol: '\u303D\uFE0F'
		}, {
			symbol: '\u26A0\uFE0F'
		}, {
			symbol: '\uD83D\uDEB8'
		}, {
			symbol: '\uD83D\uDD31'
		}, {
			symbol: '\u269C\uFE0F'
		}, {
			symbol: '\uD83D\uDD30'
		}, {
			symbol: '\u267B\uFE0F'
		}, {
			symbol: '\u2705'
		}, {
			symbol: '\uD83C\uDE2F'
		}, {
			symbol: '\uD83D\uDCB9'
		}, {
			symbol: '\u2747\uFE0F'
		}, {
			symbol: '\u2733\uFE0F'
		}, {
			symbol: '\u274E'
		}, {
			symbol: '\uD83C\uDF10'
		}, {
			symbol: '\uD83D\uDCA0'
		}, {
			symbol: '\u24C2\uFE0F'
		}, {
			symbol: '\uD83C\uDF00'
		}, {
			symbol: '\uD83D\uDCA4'
		}, {
			symbol: '\uD83C\uDFE7'
		}, {
			symbol: '\uD83D\uDEBE'
		}, {
			symbol: '\u267F'
		}, {
			symbol: '\uD83C\uDD7F\uFE0F'
		}, {
			symbol: '\uD83C\uDE33'
		}, {
			symbol: '\uD83C\uDE02\uFE0F'
		}, {
			symbol: '\uD83D\uDEC2'
		}, {
			symbol: '\uD83D\uDEC3'
		}, {
			symbol: '\uD83D\uDEC4'
		}, {
			symbol: '\uD83D\uDEC5'
		}, {
			symbol: '\uD83D\uDEB9'
		}, {
			symbol: '\uD83D\uDEBA'
		}, {
			symbol: '\uD83D\uDEBC'
		}, {
			symbol: '\uD83D\uDEBB'
		}, {
			symbol: '\uD83D\uDEAE'
		}, {
			symbol: '\uD83C\uDFA6'
		}, {
			symbol: '\uD83D\uDCF6'
		}, {
			symbol: '\uD83C\uDE01'
		}, {
			symbol: '\uD83D\uDD23'
		}, {
			symbol: '\u2139\uFE0F'
		}, {
			symbol: '\uD83D\uDD24'
		}, {
			symbol: '\uD83D\uDD21'
		}, {
			symbol: '\uD83D\uDD20'
		}, {
			symbol: '\uD83C\uDD96'
		}, {
			symbol: '\uD83C\uDD97'
		}, {
			symbol: '\uD83C\uDD99'
		}, {
			symbol: '\uD83C\uDD92'
		}, {
			symbol: '\uD83C\uDD95'
		}, {
			symbol: '\uD83C\uDD93'
		},
		// Keycaps: im has bare digits, '#' and '*' here; they are not emoji and the server refuses them.
		{
			symbol: '\u0030\uFE0F\u20E3'
		}, {
			symbol: '\u0031\uFE0F\u20E3'
		}, {
			symbol: '\u0032\uFE0F\u20E3'
		}, {
			symbol: '\u0033\uFE0F\u20E3'
		}, {
			symbol: '\u0034\uFE0F\u20E3'
		}, {
			symbol: '\u0035\uFE0F\u20E3'
		}, {
			symbol: '\u0036\uFE0F\u20E3'
		}, {
			symbol: '\u0037\uFE0F\u20E3'
		}, {
			symbol: '\u0038\uFE0F\u20E3'
		}, {
			symbol: '\u0039\uFE0F\u20E3'
		}, {
			symbol: '\uD83D\uDD1F'
		}, {
			symbol: '\uD83D\uDD22'
		}, {
			symbol: '\u0023\uFE0F\u20E3'
		}, {
			symbol: '\u002A\uFE0F\u20E3'
		}, {
			symbol: '\u23CF\uFE0F'
		}, {
			symbol: '\u25B6\uFE0F'
		}, {
			symbol: '\u23F8\uFE0F'
		}, {
			symbol: '\u23EF\uFE0F'
		}, {
			symbol: '\u23F9\uFE0F'
		}, {
			symbol: '\u23FA\uFE0F'
		}, {
			symbol: '\u23ED\uFE0F'
		}, {
			symbol: '\u23EE\uFE0F'
		}, {
			symbol: '\u23E9'
		}, {
			symbol: '\u23EA'
		}, {
			symbol: '\u23EB'
		}, {
			symbol: '\u23EC'
		}, {
			symbol: '\u25C0\uFE0F'
		}, {
			symbol: '\uD83D\uDD3C'
		}, {
			symbol: '\uD83D\uDD3D'
		}, {
			symbol: '\u27A1\uFE0F'
		}, {
			symbol: '\u2B05\uFE0F'
		}, {
			symbol: '\u2B06\uFE0F'
		}, {
			symbol: '\u2B07\uFE0F'
		}, {
			symbol: '\u2197\uFE0F'
		}, {
			symbol: '\u2198\uFE0F'
		}, {
			symbol: '\u2199\uFE0F'
		}, {
			symbol: '\u2196\uFE0F'
		}, {
			symbol: '\u2195\uFE0F'
		}, {
			symbol: '\u2194\uFE0F'
		}, {
			symbol: '\u21AA\uFE0F'
		}, {
			symbol: '\u21A9\uFE0F'
		}, {
			symbol: '\u2934\uFE0F'
		}, {
			symbol: '\u2935\uFE0F'
		}, {
			symbol: '\uD83D\uDD00'
		}, {
			symbol: '\uD83D\uDD01'
		}, {
			symbol: '\uD83D\uDD02'
		}, {
			symbol: '\uD83D\uDD04'
		}, {
			symbol: '\uD83D\uDD03'
		}, {
			symbol: '\uD83C\uDFB5'
		}, {
			symbol: '\uD83C\uDFB6'
		}, {
			symbol: '\u2795'
		}, {
			symbol: '\u2796'
		}, {
			symbol: '\u2797'
		}, {
			symbol: '\u2716\uFE0F'
		}, {
			symbol: '\u267E\uFE0F'
		}, {
			symbol: '\uD83D\uDCB2'
		}, {
			symbol: '\uD83D\uDCB1'
		}, {
			symbol: '\u2122\uFE0F'
		}, {
			symbol: '\u00A9\uFE0F'
		}, {
			symbol: '\u00AE\uFE0F'
		}, {
			symbol: '\uD83D\uDC41\uFE0F'
		}, {
			symbol: '\uD83D\uDDE8\uFE0F'
		}, {
			symbol: '\uD83D\uDD1A'
		}, {
			symbol: '\uD83D\uDD19'
		}, {
			symbol: '\uD83D\uDD1B'
		}, {
			symbol: '\uD83D\uDD1D'
		}, {
			symbol: '\uD83D\uDD1C'
		}, {
			symbol: '\u3030\uFE0F'
		}, {
			symbol: '\u27B0'
		}, {
			symbol: '\u27BF'
		}, {
			symbol: '\u2714\uFE0F'
		}, {
			symbol: '\u2611\uFE0F'
		}, {
			symbol: '\uD83D\uDD18'
		}, {
			symbol: '\u26AA'
		}, {
			symbol: '\u26AB'
		}, {
			symbol: '\uD83D\uDD34'
		}, {
			symbol: '\uD83D\uDD35'
		}, {
			symbol: '\uD83D\uDD3A'
		}, {
			symbol: '\uD83D\uDD3B'
		}, {
			symbol: '\uD83D\uDD38'
		}, {
			symbol: '\uD83D\uDD39'
		}, {
			symbol: '\uD83D\uDD36'
		}, {
			symbol: '\uD83D\uDD37'
		}, {
			symbol: '\uD83D\uDD33'
		}, {
			symbol: '\uD83D\uDD32'
		}, {
			symbol: '\u25AA\uFE0F'
		}, {
			symbol: '\u25AB\uFE0F'
		}, {
			symbol: '\u25FE'
		}, {
			symbol: '\u25FD'
		}, {
			symbol: '\u25FC\uFE0F'
		}, {
			symbol: '\u25FB\uFE0F'
		}, {
			symbol: '\u2B1B'
		}, {
			symbol: '\u2B1C'
		}, {
			symbol: '\uD83D\uDD08'
		}, {
			symbol: '\uD83D\uDD07'
		}, {
			symbol: '\uD83D\uDD09'
		}, {
			symbol: '\uD83D\uDD0A'
		}, {
			symbol: '\uD83D\uDD14'
		}, {
			symbol: '\uD83D\uDD15'
		}, {
			symbol: '\uD83D\uDCE3'
		}, {
			symbol: '\uD83D\uDCE2'
		}, {
			symbol: '\uD83D\uDCAC'
		}, {
			symbol: '\uD83D\uDCAD'
		}, {
			symbol: '\uD83D\uDDEF\uFE0F'
		}, {
			symbol: '\u2660\uFE0F'
		}, {
			symbol: '\u2663\uFE0F'
		}, {
			symbol: '\u2665\uFE0F'
		}, {
			symbol: '\u2666\uFE0F'
		}, {
			symbol: '\uD83C\uDCCF'
		}, {
			symbol: '\uD83C\uDFB4'
		}, {
			symbol: '\uD83C\uDC04'
		}, {
			symbol: '\uD83D\uDD50'
		}, {
			symbol: '\uD83D\uDD51'
		}, {
			symbol: '\uD83D\uDD52'
		}, {
			symbol: '\uD83D\uDD53'
		}, {
			symbol: '\uD83D\uDD54'
		}, {
			symbol: '\uD83D\uDD55'
		}, {
			symbol: '\uD83D\uDD56'
		}, {
			symbol: '\uD83D\uDD57'
		}, {
			symbol: '\uD83D\uDD58'
		}, {
			symbol: '\uD83D\uDD59'
		}, {
			symbol: '\uD83D\uDD5A'
		}, {
			symbol: '\uD83D\uDD5B'
		}, {
			symbol: '\uD83D\uDD5C'
		}, {
			symbol: '\uD83D\uDD5D'
		}, {
			symbol: '\uD83D\uDD5E'
		}, {
			symbol: '\uD83D\uDD5F'
		}, {
			symbol: '\uD83D\uDD60'
		}, {
			symbol: '\uD83D\uDD61'
		}, {
			symbol: '\uD83D\uDD62'
		}, {
			symbol: '\uD83D\uDD63'
		}, {
			symbol: '\uD83D\uDD64'
		}, {
			symbol: '\uD83D\uDD65'
		}, {
			symbol: '\uD83D\uDD66'
		}, {
			symbol: '\uD83D\uDD67'
		}]
	}, {
		id: 8,
		code: 'FLAGS',
		showForWindows: false,
		emoji: [{
			symbol: '\uD83C\uDFF3\uFE0F'
		}, {
			symbol: '\uD83C\uDFF4'
		}, {
			symbol: '\uD83C\uDFC1'
		}, {
			symbol: '\uD83D\uDEA9'
		}, {
			symbol: '\uD83C\uDFF3\uFE0F\u200D\uD83C\uDF08'
		}, {
			symbol: '\uD83C\uDDFA\uD83C\uDDF3'
		}, {
			symbol: '\uD83C\uDDE6\uD83C\uDDEB'
		}, {
			symbol: '\uD83C\uDDE6\uD83C\uDDFD'
		}, {
			symbol: '\uD83C\uDDE6\uD83C\uDDF1'
		}, {
			symbol: '\uD83C\uDDE9\uD83C\uDDFF'
		}, {
			symbol: '\uD83C\uDDE6\uD83C\uDDF8'
		}, {
			symbol: '\uD83C\uDDE6\uD83C\uDDE9'
		}, {
			symbol: '\uD83C\uDDE6\uD83C\uDDF4'
		}, {
			symbol: '\uD83C\uDDE6\uD83C\uDDEE'
		}, {
			symbol: '\uD83C\uDDE6\uD83C\uDDF6'
		}, {
			symbol: '\uD83C\uDDE6\uD83C\uDDEC'
		}, {
			symbol: '\uD83C\uDDE6\uD83C\uDDF7'
		}, {
			symbol: '\uD83C\uDDE6\uD83C\uDDF2'
		}, {
			symbol: '\uD83C\uDDE6\uD83C\uDDFC'
		}, {
			symbol: '\uD83C\uDDE6\uD83C\uDDFA'
		}, {
			symbol: '\uD83C\uDDE6\uD83C\uDDF9'
		}, {
			symbol: '\uD83C\uDDE6\uD83C\uDDFF'
		}, {
			symbol: '\uD83C\uDDE7\uD83C\uDDF8'
		}, {
			symbol: '\uD83C\uDDE7\uD83C\uDDED'
		}, {
			symbol: '\uD83C\uDDE7\uD83C\uDDE9'
		}, {
			symbol: '\uD83C\uDDE7\uD83C\uDDFE'
		}, {
			symbol: '\uD83C\uDDE7\uD83C\uDDEA'
		}, {
			symbol: '\uD83C\uDDE7\uD83C\uDDFF'
		}, {
			symbol: '\uD83C\uDDE7\uD83C\uDDEF'
		}, {
			symbol: '\uD83C\uDDE7\uD83C\uDDF2'
		}, {
			symbol: '\uD83C\uDDE7\uD83C\uDDF9'
		}, {
			symbol: '\uD83C\uDDE7\uD83C\uDDF4'
		}, {
			symbol: '\uD83C\uDDE7\uD83C\uDDE6'
		}, {
			symbol: '\uD83C\uDDE7\uD83C\uDDFC'
		}, {
			symbol: '\uD83C\uDDE7\uD83C\uDDF7'
		}, {
			symbol: '\uD83C\uDDEE\uD83C\uDDF4'
		}, {
			symbol: '\uD83C\uDDFB\uD83C\uDDEC'
		}, {
			symbol: '\uD83C\uDDE7\uD83C\uDDF3'
		}, {
			symbol: '\uD83C\uDDE7\uD83C\uDDEC'
		}, {
			symbol: '\uD83C\uDDE7\uD83C\uDDEB'
		}, {
			symbol: '\uD83C\uDDE7\uD83C\uDDEE'
		}, {
			symbol: '\uD83C\uDDF0\uD83C\uDDED'
		}, {
			symbol: '\uD83C\uDDE8\uD83C\uDDF2'
		}, {
			symbol: '\uD83C\uDDE8\uD83C\uDDE6'
		}, {
			symbol: '\uD83C\uDDEE\uD83C\uDDE8'
		}, {
			symbol: '\uD83C\uDDE8\uD83C\uDDFB'
		}, {
			symbol: '\uD83C\uDDE7\uD83C\uDDF6'
		}, {
			symbol: '\uD83C\uDDF0\uD83C\uDDFE'
		}, {
			symbol: '\uD83C\uDDE8\uD83C\uDDEB'
		}, {
			symbol: '\uD83C\uDDF9\uD83C\uDDE9'
		}, {
			symbol: '\uD83C\uDDE8\uD83C\uDDF1'
		}, {
			symbol: '\uD83C\uDDE8\uD83C\uDDF3'
		}, {
			symbol: '\uD83C\uDDE8\uD83C\uDDFD'
		}, {
			symbol: '\uD83C\uDDE8\uD83C\uDDF4'
		}, {
			symbol: '\uD83C\uDDF0\uD83C\uDDF2'
		}, {
			symbol: '\uD83C\uDDE8\uD83C\uDDEC'
		}, {
			symbol: '\uD83C\uDDE8\uD83C\uDDE9'
		}, {
			symbol: '\uD83C\uDDE8\uD83C\uDDF0'
		}, {
			symbol: '\uD83C\uDDE8\uD83C\uDDF7'
		}, {
			symbol: '\uD83C\uDDE8\uD83C\uDDEE'
		}, {
			symbol: '\uD83C\uDDED\uD83C\uDDF7'
		}, {
			symbol: '\uD83C\uDDE8\uD83C\uDDFA'
		}, {
			symbol: '\uD83C\uDDE8\uD83C\uDDFC'
		}, {
			symbol: '\uD83C\uDDE8\uD83C\uDDFE'
		}, {
			symbol: '\uD83C\uDDE8\uD83C\uDDFF'
		}, {
			symbol: '\uD83C\uDDE9\uD83C\uDDF0'
		}, {
			symbol: '\uD83C\uDDE9\uD83C\uDDEF'
		}, {
			symbol: '\uD83C\uDDE9\uD83C\uDDF2'
		}, {
			symbol: '\uD83C\uDDE9\uD83C\uDDF4'
		}, {
			symbol: '\uD83C\uDDEA\uD83C\uDDE8'
		}, {
			symbol: '\uD83C\uDDEA\uD83C\uDDEC'
		}, {
			symbol: '\uD83C\uDDF8\uD83C\uDDFB'
		}, {
			symbol: '\uD83C\uDDEC\uD83C\uDDF6'
		}, {
			symbol: '\uD83C\uDDEA\uD83C\uDDF7'
		}, {
			symbol: '\uD83C\uDDEA\uD83C\uDDF9'
		}, {
			symbol: '\uD83C\uDDEA\uD83C\uDDFA'
		}, {
			symbol: '\uD83C\uDDEB\uD83C\uDDF0'
		}, {
			symbol: '\uD83C\uDDEB\uD83C\uDDF4'
		}, {
			symbol: '\uD83C\uDDEB\uD83C\uDDEF'
		}, {
			symbol: '\uD83C\uDDEB\uD83C\uDDEE'
		}, {
			symbol: '\uD83C\uDDEB\uD83C\uDDF7'
		}, {
			symbol: '\uD83C\uDDEC\uD83C\uDDEB'
		}, {
			symbol: '\uD83C\uDDF5\uD83C\uDDEB'
		}, {
			symbol: '\uD83C\uDDEC\uD83C\uDDE6'
		}, {
			symbol: '\uD83C\uDDEC\uD83C\uDDF2'
		}, {
			symbol: '\uD83C\uDDEC\uD83C\uDDEA'
		}, {
			symbol: '\uD83C\uDDE9\uD83C\uDDEA'
		}, {
			symbol: '\uD83C\uDDEC\uD83C\uDDED'
		}, {
			symbol: '\uD83C\uDDEC\uD83C\uDDEE'
		}, {
			symbol: '\uD83C\uDDEC\uD83C\uDDF7'
		}, {
			symbol: '\uD83C\uDDEC\uD83C\uDDF1'
		}, {
			symbol: '\uD83C\uDDEC\uD83C\uDDE9'
		}, {
			symbol: '\uD83C\uDDEC\uD83C\uDDF5'
		}, {
			symbol: '\uD83C\uDDEC\uD83C\uDDFA'
		}, {
			symbol: '\uD83C\uDDEC\uD83C\uDDF9'
		}, {
			symbol: '\uD83C\uDDEC\uD83C\uDDF3'
		}, {
			symbol: '\uD83C\uDDEC\uD83C\uDDFC'
		}, {
			symbol: '\uD83C\uDDEC\uD83C\uDDFE'
		}, {
			symbol: '\uD83C\uDDED\uD83C\uDDF9'
		}, {
			symbol: '\uD83C\uDDED\uD83C\uDDF3'
		}, {
			symbol: '\uD83C\uDDED\uD83C\uDDF0'
		}, {
			symbol: '\uD83C\uDDED\uD83C\uDDFA'
		}, {
			symbol: '\uD83C\uDDEE\uD83C\uDDF8'
		}, {
			symbol: '\uD83C\uDDEE\uD83C\uDDF3'
		}, {
			symbol: '\uD83C\uDDEE\uD83C\uDDE9'
		}, {
			symbol: '\uD83C\uDDEE\uD83C\uDDF7'
		}, {
			symbol: '\uD83C\uDDEE\uD83C\uDDF6'
		}, {
			symbol: '\uD83C\uDDEE\uD83C\uDDEA'
		}, {
			symbol: '\uD83C\uDDEE\uD83C\uDDF2'
		}, {
			symbol: '\uD83C\uDDEE\uD83C\uDDF1'
		}, {
			symbol: '\uD83C\uDDEE\uD83C\uDDF9'
		}, {
			symbol: '\uD83C\uDDEF\uD83C\uDDF2'
		}, {
			symbol: '\uD83C\uDDEF\uD83C\uDDF5'
		}, {
			symbol: '\uD83C\uDDEF\uD83C\uDDEA'
		}, {
			symbol: '\uD83C\uDDEF\uD83C\uDDF4'
		}, {
			symbol: '\uD83C\uDDF0\uD83C\uDDFF'
		}, {
			symbol: '\uD83C\uDDF0\uD83C\uDDEA'
		}, {
			symbol: '\uD83C\uDDF0\uD83C\uDDEE'
		}, {
			symbol: '\uD83C\uDDFD\uD83C\uDDF0'
		}, {
			symbol: '\uD83C\uDDF0\uD83C\uDDFC'
		}, {
			symbol: '\uD83C\uDDF0\uD83C\uDDEC'
		}, {
			symbol: '\uD83C\uDDF1\uD83C\uDDE6'
		}, {
			symbol: '\uD83C\uDDF1\uD83C\uDDFB'
		}, {
			symbol: '\uD83C\uDDF1\uD83C\uDDE7'
		}, {
			symbol: '\uD83C\uDDF1\uD83C\uDDF8'
		}, {
			symbol: '\uD83C\uDDF1\uD83C\uDDF7'
		}, {
			symbol: '\uD83C\uDDF1\uD83C\uDDFE'
		}, {
			symbol: '\uD83C\uDDF1\uD83C\uDDEE'
		}, {
			symbol: '\uD83C\uDDF1\uD83C\uDDF9'
		}, {
			symbol: '\uD83C\uDDF1\uD83C\uDDFA'
		}, {
			symbol: '\uD83C\uDDF2\uD83C\uDDF4'
		}, {
			symbol: '\uD83C\uDDF2\uD83C\uDDF0'
		}, {
			symbol: '\uD83C\uDDF2\uD83C\uDDEC'
		}, {
			symbol: '\uD83C\uDDF2\uD83C\uDDFC'
		}, {
			symbol: '\uD83C\uDDF2\uD83C\uDDFE'
		}, {
			symbol: '\uD83C\uDDF2\uD83C\uDDFB'
		}, {
			symbol: '\uD83C\uDDF2\uD83C\uDDF1'
		}, {
			symbol: '\uD83C\uDDF2\uD83C\uDDF9'
		}, {
			symbol: '\uD83C\uDDF2\uD83C\uDDED'
		}, {
			symbol: '\uD83C\uDDF2\uD83C\uDDF7'
		}, {
			symbol: '\uD83C\uDDF2\uD83C\uDDFA'
		}, {
			symbol: '\uD83C\uDDFE\uD83C\uDDF9'
		}, {
			symbol: '\uD83C\uDDF2\uD83C\uDDFD'
		}, {
			symbol: '\uD83C\uDDEB\uD83C\uDDF2'
		}, {
			symbol: '\uD83C\uDDF2\uD83C\uDDE9'
		}, {
			symbol: '\uD83C\uDDF2\uD83C\uDDE8'
		}, {
			symbol: '\uD83C\uDDF2\uD83C\uDDF3'
		}, {
			symbol: '\uD83C\uDDF2\uD83C\uDDEA'
		}, {
			symbol: '\uD83C\uDDF2\uD83C\uDDF8'
		}, {
			symbol: '\uD83C\uDDF2\uD83C\uDDE6'
		}, {
			symbol: '\uD83C\uDDF2\uD83C\uDDFF'
		}, {
			symbol: '\uD83C\uDDF3\uD83C\uDDE6'
		}, {
			symbol: '\uD83C\uDDF3\uD83C\uDDF7'
		}, {
			symbol: '\uD83C\uDDF3\uD83C\uDDF5'
		}, {
			symbol: '\uD83C\uDDF3\uD83C\uDDF1'
		}, {
			symbol: '\uD83C\uDDF3\uD83C\uDDE8'
		}, {
			symbol: '\uD83C\uDDF3\uD83C\uDDFF'
		}, {
			symbol: '\uD83C\uDDF3\uD83C\uDDEE'
		}, {
			symbol: '\uD83C\uDDF3\uD83C\uDDEA'
		}, {
			symbol: '\uD83C\uDDF3\uD83C\uDDEC'
		}, {
			symbol: '\uD83C\uDDF3\uD83C\uDDFA'
		}, {
			symbol: '\uD83C\uDDF3\uD83C\uDDEB'
		}, {
			symbol: '\uD83C\uDDF0\uD83C\uDDF5'
		}, {
			symbol: '\uD83C\uDDF2\uD83C\uDDF5'
		}, {
			symbol: '\uD83C\uDDF3\uD83C\uDDF4'
		}, {
			symbol: '\uD83C\uDDF4\uD83C\uDDF2'
		}, {
			symbol: '\uD83C\uDDF5\uD83C\uDDF0'
		}, {
			symbol: '\uD83C\uDDF5\uD83C\uDDFC'
		}, {
			symbol: '\uD83C\uDDF5\uD83C\uDDF8'
		}, {
			symbol: '\uD83C\uDDF5\uD83C\uDDE6'
		}, {
			symbol: '\uD83C\uDDF5\uD83C\uDDEC'
		}, {
			symbol: '\uD83C\uDDF5\uD83C\uDDFE'
		}, {
			symbol: '\uD83C\uDDF5\uD83C\uDDEA'
		}, {
			symbol: '\uD83C\uDDF5\uD83C\uDDED'
		}, {
			symbol: '\uD83C\uDDF5\uD83C\uDDF3'
		}, {
			symbol: '\uD83C\uDDF5\uD83C\uDDF1'
		}, {
			symbol: '\uD83C\uDDF5\uD83C\uDDF9'
		}, {
			symbol: '\uD83C\uDDF5\uD83C\uDDF7'
		}, {
			symbol: '\uD83C\uDDF6\uD83C\uDDE6'
		}, {
			symbol: '\uD83C\uDDF7\uD83C\uDDF4'
		}, {
			symbol: '\uD83C\uDDF7\uD83C\uDDFA'
		}, {
			symbol: '\uD83C\uDDF7\uD83C\uDDFC'
		}, {
			symbol: '\uD83C\uDDFC\uD83C\uDDF8'
		}, {
			symbol: '\uD83C\uDDF8\uD83C\uDDF2'
		}, {
			symbol: '\uD83C\uDDF8\uD83C\uDDF9'
		}, {
			symbol: '\uD83C\uDDF8\uD83C\uDDE6'
		}, {
			symbol: '\uD83C\uDDF8\uD83C\uDDF3'
		}, {
			symbol: '\uD83C\uDDF7\uD83C\uDDF8'
		}, {
			symbol: '\uD83C\uDDF8\uD83C\uDDE8'
		}, {
			symbol: '\uD83C\uDDF8\uD83C\uDDF1'
		}, {
			symbol: '\uD83C\uDDF8\uD83C\uDDEC'
		}, {
			symbol: '\uD83C\uDDF8\uD83C\uDDFD'
		}, {
			symbol: '\uD83C\uDDF8\uD83C\uDDF0'
		}, {
			symbol: '\uD83C\uDDF8\uD83C\uDDEE'
		}, {
			symbol: '\uD83C\uDDEC\uD83C\uDDF8'
		}, {
			symbol: '\uD83C\uDDF8\uD83C\uDDE7'
		}, {
			symbol: '\uD83C\uDDF8\uD83C\uDDF4'
		}, {
			symbol: '\uD83C\uDDFF\uD83C\uDDE6'
		}, {
			symbol: '\uD83C\uDDF0\uD83C\uDDF7'
		}, {
			symbol: '\uD83C\uDDEA\uD83C\uDDF8'
		}, {
			symbol: '\uD83C\uDDF1\uD83C\uDDF0'
		}, {
			symbol: '\uD83C\uDDF8\uD83C\uDDED'
		}, {
			symbol: '\uD83C\uDDF0\uD83C\uDDF3'
		}, {
			symbol: '\uD83C\uDDF1\uD83C\uDDE8'
		}, {
			symbol: '\uD83C\uDDF5\uD83C\uDDF2'
		}, {
			symbol: '\uD83C\uDDFB\uD83C\uDDE8'
		}, {
			symbol: '\uD83C\uDDF8\uD83C\uDDE9'
		}, {
			symbol: '\uD83C\uDDF8\uD83C\uDDF7'
		}, {
			symbol: '\uD83C\uDDF8\uD83C\uDDFF'
		}, {
			symbol: '\uD83C\uDDF8\uD83C\uDDEA'
		}, {
			symbol: '\uD83C\uDDE8\uD83C\uDDED'
		}, {
			symbol: '\uD83C\uDDF8\uD83C\uDDFE'
		}, {
			symbol: '\uD83C\uDDF9\uD83C\uDDFC'
		}, {
			symbol: '\uD83C\uDDF9\uD83C\uDDEF'
		}, {
			symbol: '\uD83C\uDDF9\uD83C\uDDFF'
		}, {
			symbol: '\uD83C\uDDF9\uD83C\uDDED'
		}, {
			symbol: '\uD83C\uDDF9\uD83C\uDDF1'
		}, {
			symbol: '\uD83C\uDDF9\uD83C\uDDEC'
		}, {
			symbol: '\uD83C\uDDF9\uD83C\uDDF0'
		}, {
			symbol: '\uD83C\uDDF9\uD83C\uDDF4'
		}, {
			symbol: '\uD83C\uDDF9\uD83C\uDDF3'
		}, {
			symbol: '\uD83C\uDDF9\uD83C\uDDF7'
		}, {
			symbol: '\uD83C\uDDF9\uD83C\uDDF2'
		}, {
			symbol: '\uD83C\uDDF9\uD83C\uDDE8'
		}, {
			symbol: '\uD83C\uDDF9\uD83C\uDDFB'
		}, {
			symbol: '\uD83C\uDDFB\uD83C\uDDEE'
		}, {
			symbol: '\uD83C\uDDFA\uD83C\uDDEC'
		}, {
			symbol: '\uD83C\uDDFA\uD83C\uDDE6'
		}, {
			symbol: '\uD83C\uDDE6\uD83C\uDDEA'
		}, {
			symbol: '\uD83C\uDDEC\uD83C\uDDE7'
		}, {
			symbol: '\uD83C\uDDFA\uD83C\uDDF8'
		}, {
			symbol: '\uD83C\uDDFA\uD83C\uDDFE'
		}, {
			symbol: '\uD83C\uDDFA\uD83C\uDDFF'
		}, {
			symbol: '\uD83C\uDDFB\uD83C\uDDFA'
		}, {
			symbol: '\uD83C\uDDFB\uD83C\uDDE6'
		}, {
			symbol: '\uD83C\uDDFB\uD83C\uDDEA'
		}, {
			symbol: '\uD83C\uDDFB\uD83C\uDDF3'
		}, {
			symbol: '\uD83C\uDDFC\uD83C\uDDEB'
		}, {
			symbol: '\uD83C\uDDEA\uD83C\uDDED'
		}, {
			symbol: '\uD83C\uDDFE\uD83C\uDDEA'
		}, {
			symbol: '\uD83C\uDDFF\uD83C\uDDF2'
		}, {
			symbol: '\uD83C\uDDFF\uD83C\uDDFC'
		}]
	}];
	let visibleCatalog = null;

	// Must filter exactly like the im picker: the search dictionary is built over the same positions.
	function getVisibleCatalog() {
		visibleCatalog ??= EmojiCatalog.filter(category => category.code !== 'FLAGS' && category.showForWindows !== false).flatMap(category => category.emoji);
		return visibleCatalog;
	}

	const SEARCH_EXTENSION = 'im.v2.lib.emoji-search';
	// im is optional for note, so the search is a soft dependency: it is never listed in `rel`, and
	// every way it can be missing ends up as "no search field" instead of an error.
	class EmojiSearchAdapter {
		static #page = null;
		#preloadPromise = null;
		#serviceClass = null;
		#searchAvailable = false;
		static preload() {
			return EmojiSearchAdapter.#getPage().preload();
		}
		static start() {
			return EmojiSearchAdapter.#getPage().start();
		}
		static search(query) {
			return EmojiSearchAdapter.#getPage().search(query);
		}
		static onReady(callback) {
			return EmojiSearchAdapter.#getPage().onReady(callback);
		}
		static #getPage() {
			EmojiSearchAdapter.#page ??= new EmojiSearchAdapter();
			return EmojiSearchAdapter.#page;
		}
		preload() {
			this.#preloadPromise ??= new Promise(resolve => {
				resolve(main_core.Runtime.loadExtension(SEARCH_EXTENSION));
			}).then(exports => {
				const serviceClass = exports?.EmojiSearchService;
				if (!main_core.Type.isFunction(serviceClass?.getInstance)) {
					return false;
				}
				this.#serviceClass = serviceClass;
				return true;
			}).catch(() => false);
			return this.#preloadPromise;
		}
		start() {
			const service = this.#getService();
			if (!service) {
				this.#searchAvailable = false;
				return false;
			}

			// Not awaited: the dictionary arrives in the background while the window is already open.
			void service.ensureReady(getVisibleCatalog());
			const {
				state,
				failureReason
			} = service.getSnapshot();
			this.#searchAvailable = !(state === 'degraded' && failureReason === 'invalid_asset_settings');
			return this.#searchAvailable;
		}
		search(query) {
			const service = this.#getService();
			if (!service || !this.#searchAvailable) {
				return {
					effective: false,
					results: []
				};
			}
			const {
				state
			} = service.getSnapshot();
			if (state === 'ready') {
				return service.search(query);
			}
			if (state === 'degraded') {
				return {
					effective: String(query ?? '').trim() !== '',
					results: []
				};
			}
			return {
				effective: false,
				results: []
			};
		}
		onReady(callback) {
			const service = this.#getService();
			if (!service) {
				return () => {};
			}

			// The service reports its current state on subscription; only a later transition is news.
			let subscribed = false;
			const unsubscribe = service.subscribe(({
				state
			}) => {
				if (subscribed && state === 'ready') {
					callback();
				}
			});
			subscribed = true;
			return () => {
				unsubscribe();
			};
		}
		#getService() {
			return this.#serviceClass?.getInstance() ?? null;
		}
	}

	const DESKTOP_COLUMNS = 8;
	// Six cells across the narrow layout keep every cell at least 44px wide on a 320px screen.
	const MOBILE_COLUMNS = 6;
	// A one letter query matches hundreds of names; the ranking already puts the close matches first.
	const MAX_VISIBLE_RESULTS = 100;
	const CELL_SELECTOR = '[data-emoji-index]';
	const SECTION_SELECTOR = '[data-emoji-category]';
	// @vue/component
	const EmojiPickerPanel = {
		name: 'NoteEmojiPickerPanel',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			// Decided once before the window is shown: the field never appears or disappears afterwards.
			searchAvailable: {
				type: Boolean,
				default: false
			},
			current: {
				type: String,
				default: null
			},
			mobile: {
				type: Boolean,
				default: false
			}
		},
		emits: ['select', 'remove'],
		data() {
			return {
				query: '',
				// Bumped when the dictionary arrives: the adapter is not reactive, the answer to the same query changes.
				searchRevision: 0,
				activeCellIndex: 0,
				activeResultIndex: -1,
				activeCategory: ''
			};
		},
		computed: {
			Outline: () => ui_iconSet_api_vue.Outline,
			ButtonSize: () => ui_vue3_components_button.ButtonSize,
			AirButtonStyle: () => ui_vue3_components_button.AirButtonStyle,
			columns() {
				return this.mobile ? MOBILE_COLUMNS : DESKTOP_COLUMNS;
			},
			sections() {
				let index = 0;

				// Hidden categories stay out of the window exactly as in the chat picker.
				return EmojiCatalog.filter(category => category.showForWindows ?? true).map(category => {
					const cells = category.emoji.map(item => ({
						symbol: item.symbol,
						index: index++
					}));
					const rows = [];
					for (let offset = 0; offset < cells.length; offset += this.columns) {
						rows.push(cells.slice(offset, offset + this.columns));
					}
					return {
						code: category.code,
						title: main_core.Loc.getMessage(`NOTE_EMOJI_PICKER_CATEGORY_${category.code}`) ?? '',
						icon: category.emoji[0]?.symbol ?? '',
						rows
					};
				});
			},
			gridRows() {
				return this.sections.flatMap(section => section.rows.map(row => row.map(cell => cell.index)));
			},
			symbols() {
				return this.sections.flatMap(section => section.rows.flat().map(cell => cell.symbol));
			},
			searchResponse() {
				// eslint-disable-next-line no-unused-expressions
				this.searchRevision;
				if (!this.searchAvailable) {
					return {
						effective: false,
						results: []
					};
				}
				return EmojiSearchAdapter.search(this.query);
			},
			isSearchMode() {
				return this.searchResponse.effective === true;
			},
			searchResults() {
				return (this.searchResponse.results ?? []).slice(0, MAX_VISIBLE_RESULTS);
			},
			activeDescendant() {
				return this.isSearchMode && this.searchResults[this.activeResultIndex] ? `${this.idPrefix}-result-${this.activeResultIndex}` : '';
			},
			announcement() {
				return this.isSearchMode && this.searchResults.length === 0 ? this.loc('NOTE_EMOJI_PICKER_SEARCH_EMPTY') : '';
			}
		},
		watch: {
			isSearchMode(searching) {
				if (!searching) {
					this.activeResultIndex = -1;
				}
			}
		},
		created() {
			this.idPrefix = `note-emoji-picker-${main_core.Text.getRandom(8).toLowerCase()}`;
			this.pendingEscapeKeyup = null;
			const currentIndex = this.current ? this.symbols.indexOf(this.current) : -1;
			this.activeCellIndex = Math.max(currentIndex, 0);
			this.activeCategory = this.sections[0]?.code ?? '';
		},
		mounted() {
			this.unsubscribeFromSearch = this.searchAvailable ? EmojiSearchAdapter.onReady(() => {
				this.searchRevision++;
			}) : null;
		},
		beforeUnmount() {
			this.unsubscribeFromSearch?.();
			this.releaseEscapeKeyup();
		},
		methods: {
			loc(code) {
				return main_core.Loc.getMessage(code) ?? '';
			},
			// Called by the window once it is on screen: the panel is mounted before the popup is shown.
			focusInitial() {
				if (this.searchAvailable && !this.mobile) {
					this.$refs.searchInput?.focus();
					return;
				}
				this.focusCell(this.activeCellIndex, {
					scroll: true
				});
			},
			revealCurrent() {
				if (this.current && this.symbols.includes(this.current)) {
					this.getCell(this.activeCellIndex)?.scrollIntoView({
						block: 'center'
					});
					this.syncActiveCategory();
				}
			},
			getCell(index) {
				return this.$refs.grid?.querySelector(`[data-emoji-index="${index}"]`) ?? null;
			},
			focusCell(index, {
				scroll = false
			} = {}) {
				this.activeCellIndex = index;
				void this.$nextTick(() => {
					const cell = this.getCell(index);
					cell?.focus({
						preventScroll: !scroll
					});
					if (!scroll) {
						cell?.scrollIntoView({
							block: 'nearest'
						});
					}
				});
			},
			select(symbol) {
				this.$emit('select', symbol);
			},
			remove() {
				if (this.current) {
					this.$emit('remove');
				}
			},
			onQueryInput(event) {
				this.query = event.target.value;
				this.activeResultIndex = this.searchResults.length > 0 ? 0 : -1;
			},
			clearSearch() {
				this.query = '';
				void this.$nextTick(() => this.$refs.searchInput?.focus());
			},
			onSearchKeydown(event) {
				if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) {
					return;
				}
				if (event.key === 'Escape') {
					if (this.query === '') {
						return;
					}
					event.preventDefault();
					event.stopPropagation();
					this.clearSearch();
					this.consumeEscapeKeyup();
					return;
				}
				if (!this.isSearchMode) {
					if (event.key === 'ArrowDown') {
						event.preventDefault();
						this.focusCell(this.activeCellIndex);
					}
					return;
				}
				const lastIndex = this.searchResults.length - 1;
				const handlers = {
					ArrowDown: () => {
						this.activeResultIndex = Math.min(this.activeResultIndex + 1, lastIndex);
					},
					ArrowUp: () => {
						this.activeResultIndex = Math.max(this.activeResultIndex - 1, 0);
					},
					Enter: () => {
						const result = this.searchResults[this.activeResultIndex];
						if (result) {
							this.select(result.symbol);
						}
					}
				};
				if (!handlers[event.key]) {
					return;
				}
				event.preventDefault();
				handlers[event.key]();
				void this.$nextTick(() => {
					document.getElementById(this.activeDescendant)?.scrollIntoView({
						block: 'nearest'
					});
				});
			},
			// main.popup closes on the keyup of Escape; the one that has just cleared the query must not reach it.
			consumeEscapeKeyup() {
				if (this.pendingEscapeKeyup) {
					return;
				}
				this.pendingEscapeKeyup = event => {
					if (event.key !== 'Escape') {
						return;
					}
					event.stopPropagation();
					this.releaseEscapeKeyup();
				};
				main_core.Event.bind(window, 'keyup', this.pendingEscapeKeyup, true);
				main_core.Event.bind(window, 'blur', this.releaseEscapeKeyup);
			},
			releaseEscapeKeyup() {
				if (!this.pendingEscapeKeyup) {
					return;
				}
				main_core.Event.unbind(window, 'keyup', this.pendingEscapeKeyup, true);
				main_core.Event.unbind(window, 'blur', this.releaseEscapeKeyup);
				this.pendingEscapeKeyup = null;
			},
			onGridClick(event) {
				const cell = event.target.closest?.(CELL_SELECTOR);
				if (!cell) {
					return;
				}
				this.activeCellIndex = Number(cell.dataset.emojiIndex);
				this.select(this.symbols[this.activeCellIndex]);
			},
			onGridKeydown(event) {
				const cell = event.target.closest?.(CELL_SELECTOR);
				if (!cell || event.altKey || event.ctrlKey || event.metaKey) {
					return;
				}
				const index = Number(cell.dataset.emojiIndex);
				if (event.key === 'Enter' || event.key === ' ') {
					event.preventDefault();
					this.select(this.symbols[index]);
					return;
				}
				const next = this.getNeighbourIndex(index, event.key);
				if (next === null) {
					return;
				}
				event.preventDefault();
				this.focusCell(next);
			},
			getNeighbourIndex(index, key) {
				const lastIndex = this.symbols.length - 1;
				const rowIndex = this.gridRows.findIndex(row => row.includes(index));
				const column = this.gridRows[rowIndex]?.indexOf(index) ?? 0;
				const columnIn = row => row ? row[Math.min(column, row.length - 1)] : null;
				switch (key) {
					case 'ArrowRight':
						return Math.min(index + 1, lastIndex);
					case 'ArrowLeft':
						return Math.max(index - 1, 0);
					case 'ArrowDown':
						return columnIn(this.gridRows[rowIndex + 1]) ?? index;
					case 'ArrowUp':
						return columnIn(this.gridRows[rowIndex - 1]) ?? index;
					case 'Home':
						return 0;
					case 'End':
						return lastIndex;
					default:
						return null;
				}
			},
			onResultsClick(event) {
				const option = event.target.closest?.('[data-result-index]');
				const result = option ? this.searchResults[Number(option.dataset.resultIndex)] : null;
				if (result) {
					this.select(result.symbol);
				}
			},
			showCategory(code) {
				this.activeCategory = code;
				if (this.query !== '') {
					this.query = '';
				}
				void this.$nextTick(() => {
					const grid = this.$refs.grid;
					const section = grid?.querySelector(`[data-emoji-category="${code}"]`);
					if (!grid || !section) {
						return;
					}
					grid.scrollTop = section.offsetTop;
				});
			},
			syncActiveCategory() {
				const grid = this.$refs.grid;
				if (!grid) {
					return;
				}
				const top = grid.scrollTop + 1;
				let active = this.sections[0]?.code ?? '';
				grid.querySelectorAll(SECTION_SELECTOR).forEach(section => {
					if (section.offsetTop <= top) {
						active = section.dataset.emojiCategory;
					}
				});
				this.activeCategory = active;
			},
			isCategoryActive(code) {
				return !this.isSearchMode && this.activeCategory === code;
			},
			resultKey(result, index) {
				return String(result.key ?? `${result.symbol}-${index}`);
			}
		},
		template: `
		<div
			class="note-emoji-picker"
			:class="{ '--mobile': mobile }"
			:style="{ '--note-emoji-picker-columns': columns }"
		>
			<div class="note-emoji-picker__header">
				<div v-if="searchAvailable" class="note-emoji-picker__search">
					<input
						ref="searchInput"
						type="search"
						role="combobox"
						class="note-emoji-picker__search-field"
						autocomplete="off"
						:value="query"
						:placeholder="loc('NOTE_EMOJI_PICKER_SEARCH_PLACEHOLDER')"
						:aria-label="loc('NOTE_EMOJI_PICKER_SEARCH_ARIA')"
						:aria-controls="isSearchMode ? idPrefix + '-results' : null"
						:aria-expanded="isSearchMode && searchResults.length > 0 ? 'true' : 'false'"
						:aria-activedescendant="activeDescendant || null"
						aria-autocomplete="list"
						@input="onQueryInput"
						@keydown="onSearchKeydown"
					>
					<button
						v-if="query"
						type="button"
						class="note-emoji-picker__search-clear"
						:aria-label="loc('NOTE_EMOJI_PICKER_SEARCH_CLEAR_ARIA')"
						@click="clearSearch"
					>
						<BIcon :name="Outline.CROSS_M" :size="20" aria-hidden="true" />
					</button>
				</div>
				<UiButton
					v-if="current"
					class="note-emoji-picker__remove"
					:text="loc('NOTE_EMOJI_PICKER_REMOVE')"
					:size="mobile ? ButtonSize.LARGE : ButtonSize.MEDIUM"
					:style="AirButtonStyle.PLAIN_NO_ACCENT"
					no-caps
					@click="remove"
				/>
			</div>
			<div class="note-emoji-picker__categories">
				<button
					v-for="section in sections"
					:key="section.code"
					type="button"
					class="note-emoji-picker__category"
					:class="{ '--active': isCategoryActive(section.code) }"
					:title="section.title"
					:aria-label="section.title"
					:aria-current="isCategoryActive(section.code) ? 'true' : null"
					:data-category-tab="section.code"
					@click="showCategory(section.code)"
				>
					<span class="note-emoji-picker__category-icon" aria-hidden="true">{{ section.icon }}</span>
				</button>
			</div>
			<div class="note-emoji-picker__body">
				<div
					v-if="isSearchMode"
					:id="idPrefix + '-results'"
					class="note-emoji-picker__results"
					:role="searchResults.length > 0 ? 'listbox' : null"
					:aria-label="searchResults.length > 0 ? loc('NOTE_EMOJI_PICKER_LIST_ARIA') : null"
					@mousedown.prevent
					@click="onResultsClick"
				>
					<button
						v-for="(result, index) in searchResults"
						:id="idPrefix + '-result-' + index"
						:key="resultKey(result, index)"
						type="button"
						role="option"
						tabindex="-1"
						class="note-emoji-picker__cell note-emoji-picker__result"
						:class="{ '--active': index === activeResultIndex, '--current': result.symbol === current }"
						:aria-label="result.accessibleName || null"
						:aria-selected="index === activeResultIndex ? 'true' : 'false'"
						:data-result-index="index"
						@mouseenter="activeResultIndex = index"
					>
						<span aria-hidden="true">{{ result.symbol }}</span>
					</button>
					<div
						v-if="searchResults.length === 0"
						class="note-emoji-picker__empty"
						aria-hidden="true"
					>{{ loc('NOTE_EMOJI_PICKER_SEARCH_EMPTY') }}</div>
				</div>
				<div
					v-else
					ref="grid"
					class="note-emoji-picker__grid"
					role="grid"
					:aria-label="loc('NOTE_EMOJI_PICKER_LIST_ARIA')"
					@click="onGridClick"
					@keydown="onGridKeydown"
					@scroll.passive="syncActiveCategory"
				>
					<div
						v-for="section in sections"
						:key="section.code"
						class="note-emoji-picker__section"
						role="rowgroup"
						:aria-labelledby="idPrefix + '-' + section.code"
						:data-emoji-category="section.code"
					>
						<div class="note-emoji-picker__section-header" role="row">
							<p
								:id="idPrefix + '-' + section.code"
								class="note-emoji-picker__section-title"
								role="rowheader"
							>{{ section.title }}</p>
						</div>
						<div
							v-for="(row, rowIndex) in section.rows"
							:key="rowIndex"
							class="note-emoji-picker__row"
							role="row"
						>
							<span
								v-for="cell in row"
								:key="cell.symbol"
								class="note-emoji-picker__cell"
								:class="{ '--current': cell.symbol === current }"
								role="gridcell"
								:tabindex="cell.index === activeCellIndex ? 0 : -1"
								:aria-selected="cell.symbol === current ? 'true' : null"
								:data-emoji-index="cell.index"
							>{{ cell.symbol }}</span>
						</div>
					</div>
				</div>
			</div>
			<div class="note-emoji-picker__sr-only" role="status" aria-live="polite" aria-atomic="true">{{ announcement }}</div>
		</div>
	`
	};

	const POPUP_CLASS = 'note-emoji-picker-popup';

	// The application root sets note-mobile from the server flag or the window width (note-app.js).
	function isMobileLayout() {
		return main_core.Dom.hasClass(document.documentElement, 'note-mobile');
	}

	// One window per page: opening it for another opener closes the previous one.
	class EmojiPicker {
		static #openSequence = 0;
		static #options = null;
		static #popup = null;
		static #app = null;
		static #panel = null;
		static #pendingElement = null;
		static #scrollFrame = 0;
		static #listeners = new Set();

		/**
		 * Shows the window only after the attempt to load the search extension has finished, so it never
		 * changes its layout once on screen.
		 */
		static async open(options) {
			if (!(options?.bindElement instanceof HTMLElement)) {
				return;
			}
			EmojiPicker.close();
			EmojiPicker.#openSequence++;
			const sequence = EmojiPicker.#openSequence;
			EmojiPicker.#pendingElement = options.bindElement;
			await EmojiSearchAdapter.preload();
			if (sequence !== EmojiPicker.#openSequence) {
				return;
			}
			EmojiPicker.#pendingElement = null;
			EmojiPicker.#show(options, EmojiSearchAdapter.start());
		}
		static close() {
			EmojiPicker.#openSequence++;
			EmojiPicker.#pendingElement = null;
			EmojiPicker.#popup?.close();
			EmojiPicker.#destroy();
		}

		// Whichever opener showed the window, a page can take it as a layer of its own (the back press).
		static subscribe(listener) {
			EmojiPicker.#listeners.add(listener);
			return () => {
				EmojiPicker.#listeners.delete(listener);
			};
		}

		// True while the window is shown for the element or still waits for the extension to load.
		static isOpenFor(element) {
			if (!(element instanceof HTMLElement)) {
				return false;
			}
			return EmojiPicker.#pendingElement === element || EmojiPicker.#popup !== null && EmojiPicker.#options?.bindElement === element;
		}
		static #show(options, searchAvailable) {
			const {
				bindElement,
				current,
				ariaLabel,
				onSelect,
				onRemove
			} = options;
			const mount = main_core.Tag.render`<div class="note-emoji-picker-popup__mount"></div>`;
			EmojiPicker.#options = options;

			// Mounted before the popup is shown, so the window appears already complete.
			EmojiPicker.#app = ui_vue3.BitrixVue.createApp(EmojiPickerPanel, {
				searchAvailable,
				current: main_core.Type.isStringFilled(current) ? current : null,
				mobile: isMobileLayout(),
				onSelect: emoji => {
					EmojiPicker.close();
					onSelect?.(emoji);
				},
				onRemove: () => {
					EmojiPicker.close();
					onRemove?.();
				}
			});
			EmojiPicker.#panel = EmojiPicker.#app.mount(mount);
			const popup = new main_popup.Popup({
				bindElement,
				content: mount,
				className: POPUP_CLASS,
				designSystemContext: note_ui_themeContext.NoteThemeContext.getDesignSystemContext(),
				ariaLabel: main_core.Type.isStringFilled(ariaLabel) ? ariaLabel : main_core.Loc.getMessage('NOTE_EMOJI_PICKER_LIST_ARIA') ?? '',
				padding: 0,
				contentPadding: 0,
				borderRadius: '18px',
				contentBorderRadius: '18px',
				background: 'var(--ui-color-bg-content-primary)',
				contentBackground: 'transparent',
				offsetTop: 4,
				angle: false,
				autoHide: true,
				// A click on the opener toggles the window itself; letting autoHide close it first would reopen it.
				autoHideHandler: event => {
					const target = event.target;
					return !bindElement.contains(target) && !popup.getPopupContainer().contains(target);
				},
				closeByEsc: true,
				cacheable: false,
				// Initial focus is placed by the panel: the search field, or the grid on a phone.
				focusTrap: main_popup.Popup.shouldUseFocusTrapByDefault() ? {
					initialFocus: false
				} : undefined,
				events: {
					onPopupClose: () => EmojiPicker.#destroy()
				}
			});
			EmojiPicker.#popup = popup;
			main_core.Dom.attr(bindElement, 'aria-expanded', 'true');
			popup.show();
			EmojiPicker.#notify(true);
			EmojiPicker.#panel.revealCurrent();
			EmojiPicker.#panel.focusInitial();
			// A frame later, so the scroll the opening itself may cause does not close the window.
			EmojiPicker.#scrollFrame = requestAnimationFrame(() => {
				EmojiPicker.#scrollFrame = 0;
				document.addEventListener('scroll', EmojiPicker.#onPageScroll, {
					capture: true,
					passive: true
				});
			});
		}

		// The window stays where it was opened, so a scroll of the page around it closes it;
		// the scroll of its own grid does not.
		static #onPageScroll(event) {
			const popup = EmojiPicker.#popup;
			if (popup && !popup.getPopupContainer().contains(event.target)) {
				EmojiPicker.close();
			}
		}
		static #destroy() {
			const options = EmojiPicker.#options;
			const popup = EmojiPicker.#popup;
			if (!options || !popup) {
				return;
			}
			EmojiPicker.#options = null;
			EmojiPicker.#popup = null;
			cancelAnimationFrame(EmojiPicker.#scrollFrame);
			EmojiPicker.#scrollFrame = 0;
			document.removeEventListener('scroll', EmojiPicker.#onPageScroll, {
				capture: true
			});
			const focusWasInside = popup.getPopupContainer().contains(document.activeElement);
			EmojiPicker.#app?.unmount();
			EmojiPicker.#app = null;
			EmojiPicker.#panel = null;
			popup.destroy();
			const {
				bindElement,
				onClose
			} = options;
			main_core.Dom.attr(bindElement, 'aria-expanded', 'false');
			if (focusWasInside && document.contains(bindElement)) {
				bindElement.focus({
					preventScroll: true
				});
			}
			onClose?.();
			EmojiPicker.#notify(false);
		}
		static #notify(open) {
			EmojiPicker.#listeners.forEach(listener => listener(open));
		}
	}

	const SlotKind = Object.freeze({
		DOCUMENT: 'document',
		COLLECTION: 'collection'
	});
	const ARIA_LABEL_BY_KIND = Object.freeze({
		[SlotKind.DOCUMENT]: 'NOTE_EMOJI_SLOT_DOCUMENT_ARIA',
		[SlotKind.COLLECTION]: 'NOTE_EMOJI_SLOT_COLLECTION_ARIA'
	});

	// @vue/component
	const EmojiSlot = {
		name: 'NoteEmojiSlot',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			emoji: {
				type: String,
				default: null
			},
			editable: {
				type: Boolean,
				default: false
			},
			kind: {
				type: String,
				default: SlotKind.DOCUMENT,
				validator: value => Object.values(SlotKind).includes(value)
			}
		},
		emits: ['change'],
		data() {
			return {
				pickerOpen: false
			};
		},
		computed: {
			Outline: () => ui_iconSet_api_vue.Outline,
			hasEmoji() {
				return main_core.Type.isStringFilled(this.emoji);
			},
			isCollection() {
				return this.kind === SlotKind.COLLECTION;
			},
			// Without the right to change, a document without an emoji keeps its title as it is.
			isVisible() {
				return this.editable || this.hasEmoji || this.isCollection;
			},
			label() {
				return main_core.Loc.getMessage(ARIA_LABEL_BY_KIND[this.kind] ?? ARIA_LABEL_BY_KIND[SlotKind.DOCUMENT]) ?? '';
			}
		},
		watch: {
			editable(value) {
				if (!value) {
					this.closePicker();
				}
			}
		},
		beforeUnmount() {
			this.closePicker();
		},
		methods: {
			// The window may still be waiting for the extension, so pickerOpen alone does not tell.
			closePicker() {
				if (EmojiPicker.isOpenFor(this.$refs.button)) {
					EmojiPicker.close();
				}
				this.pickerOpen = false;
			},
			// Only the extension is fetched ahead; the dictionary waits for the window.
			preloadSearch() {
				void EmojiSearchAdapter.preload();
			},
			// The second way in, the item of the dots menu: it only opens the window. The jump is instant, a
			// smooth scroll would still be running when the window shows and close it.
			open() {
				const button = this.$refs.button;
				if (!button || EmojiPicker.isOpenFor(button)) {
					return;
				}
				button.scrollIntoView?.({
					block: 'nearest',
					behavior: 'instant'
				});
				this.toggle();
			},
			toggle() {
				const button = this.$refs.button;
				if (EmojiPicker.isOpenFor(button)) {
					this.closePicker();
					return;
				}
				this.pickerOpen = true;
				void EmojiPicker.open({
					bindElement: button,
					current: this.hasEmoji ? this.emoji : null,
					ariaLabel: this.label,
					onSelect: emoji => {
						this.$emit('change', emoji);
					},
					onRemove: () => {
						this.$emit('change', null);
					},
					onClose: () => {
						this.pickerOpen = false;
					}
				});
			}
		},
		template: `
		<button
			v-if="editable"
			ref="button"
			type="button"
			class="note-emoji-slot --editable"
			:class="{ '--empty': !hasEmoji, '--collection': isCollection, '--open': pickerOpen }"
			:title="label"
			:aria-label="label"
			aria-haspopup="dialog"
			:aria-expanded="pickerOpen ? 'true' : 'false'"
			@click="toggle"
			@pointerenter="preloadSearch"
			@focusin="preloadSearch"
		>
			<span class="note-emoji-slot__glyph" aria-hidden="true">
				<span v-if="hasEmoji" class="note-emoji-slot__emoji">{{ emoji }}</span>
				<span v-else-if="isCollection" class="note-emoji-slot__book"></span>
				<BIcon v-else class="note-emoji-slot__placeholder" :name="Outline.SMILE" />
			</span>
			<BIcon class="note-emoji-slot__arrow" :name="Outline.CHEVRON_DOWN_S" aria-hidden="true" />
		</button>
		<span
			v-else-if="isVisible"
			class="note-emoji-slot --readonly"
			:class="{ '--collection': isCollection }"
			aria-hidden="true"
		>
			<span class="note-emoji-slot__glyph">
				<span v-if="hasEmoji" class="note-emoji-slot__emoji">{{ emoji }}</span>
				<span v-else class="note-emoji-slot__book"></span>
			</span>
		</span>
	`
	};

	exports.EmojiCatalog = EmojiCatalog;
	exports.EmojiPicker = EmojiPicker;
	exports.EmojiSearchAdapter = EmojiSearchAdapter;
	exports.EmojiSlot = EmojiSlot;
	exports.getVisibleCatalog = getVisibleCatalog;

})(this.BX.Note.Ui = this.BX.Note.Ui || {}, BX, BX.Main, BX.Vue3, BX.Note.Ui, BX.UI.IconSet, BX.Vue3.Components);
//# sourceMappingURL=emoji-picker.bundle.js.map
