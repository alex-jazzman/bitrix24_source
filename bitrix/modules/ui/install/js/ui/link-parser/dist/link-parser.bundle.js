/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
(function (exports, main_core, ui_textParser) {
	'use strict';

	const MAILTO = 'mailto:';
	class HrefBuilder {
		#defaultProtocol;
		constructor(defaultProtocol) {
			this.#defaultProtocol = defaultProtocol;
		}
		bare(value) {
			return `${this.#defaultProtocol}://${value}`;
		}
		protocolRelative(value) {
			return `${this.#defaultProtocol}:${value}`;
		}
		email(value) {
			const at = value.indexOf('@');
			const localPart = value.slice(0, at).replaceAll(/[#%?]/g, char => encodeURIComponent(char));
			return `${MAILTO}${localPart}${value.slice(at)}`;
		}
	}

	const CLOSING_TO_OPENING = new Map([[0x29, 0x28],
	[0x5D, 0x5B],
	[0x7D, 0x7B],
	[0xFF09, 0xFF08],
	[0xFF3D, 0xFF3B],
	[0xFF5D, 0xFF5B],
	[0x3009, 0x3008],
	[0x300B, 0x300A],
	[0x300D, 0x300C],
	[0x300F, 0x300E],
	[0x3011, 0x3010],
	[0x3015, 0x3014],
	[0x3017, 0x3016],
	[0x3019, 0x3018],
	[0x301B, 0x301A]
	]);
	const OPENING = new Set(CLOSING_TO_OPENING.values());
	class BracketBalance {
		#opened = new Map();
		static isOpening(ch) {
			return OPENING.has(ch);
		}
		static isClosing(ch) {
			return CLOSING_TO_OPENING.has(ch);
		}
		reset() {
			this.#opened.clear();
		}
		open(ch) {
			if (OPENING.has(ch)) {
				this.#opened.set(ch, (this.#opened.get(ch) ?? 0) + 1);
			}
		}
		canClose(ch) {
			const opening = CLOSING_TO_OPENING.get(ch);
			return opening !== undefined && (this.#opened.get(opening) ?? 0) > 0;
		}
		tryClose(ch) {
			const opening = CLOSING_TO_OPENING.get(ch);
			const count = opening === undefined ? 0 : this.#opened.get(opening) ?? 0;
			if (count === 0) {
				return false;
			}
			this.#opened.set(opening, count - 1);
			return true;
		}
	}

	const CODE_POINT_CACHE_LIMIT = 4096;
	class CodePointCheck {
		#check;
		#results = new Map();
		static pattern(pattern) {
			return new CodePointCheck(ch => pattern.test(String.fromCodePoint(ch)));
		}
		constructor(check) {
			this.#check = check;
		}
		test(ch) {
			let result = this.#results.get(ch);
			if (result === undefined) {
				result = this.#check(ch);
				if (this.#results.size >= CODE_POINT_CACHE_LIMIT) {
					this.#results.clear();
				}
				this.#results.set(ch, result);
			}
			return result;
		}
	}

	const SYMMETRIC_QUOTES = toCodePoints('"\'`');
	const OPENING_QUOTES = toCodePoints('«„“');
	const CLOSING_QUOTES = new Map([[0xBB, 0xAB],
	[0x201D, 0x201C],
	[0x201C, 0x201E]
	]);
	const QUOTES = new Set([...SYMMETRIC_QUOTES, ...OPENING_QUOTES, ...CLOSING_QUOTES.keys()]);
	const ANGLE_BRACKETS = toCodePoints('<>');
	const SEMI_COLON = 0x3B;
	const SYMBOLS = toCodePoints('!#$%&\'*+/=?^`{|}~');
	const PUNCTUATION = toCodePoints('.,;:!?');
	const SUB_DELIMITERS = toCodePoints('!$&\'()*+,;=');
	const PATH_EXTRA = toCodePoints(':@/[]{}|');
	const MARKUP = toCodePoints('*|#~_-');
	const PERCENT = 0x25;
	const COLON$4 = 0x3A;
	const HYPHEN$1 = 0x2D;
	const UNDERSCORE = 0x5F;
	const DOT$3 = 0x2E;
	const TILDE = 0x7E;
	const ASTERISK$2 = 0x2A;
	const HASH$2 = 0x23;
	const TEXT_VARIATION_SELECTOR = 0xFE0E;
	const VARIATION_SELECTOR = 0xFE0F;
	const COMBINING_KEYCAP = 0x20E3;
	const REGIONAL_INDICATOR_FIRST = 0x1F1E6;
	const REGIONAL_INDICATOR_LAST = 0x1F1FF;
	const TAG_FIRST = 0xE0020;
	const TAG_LAST = 0xE007F;
	const WHITESPACE = CodePointCheck.pattern(/\s/u);
	const UNICODE_LETTER = CodePointCheck.pattern(/^(?!\p{Extended_Pictographic})[\p{L}\p{M}\p{Nd}]$/u);
	const EMOJI_PATTERN = /[\p{Extended_Pictographic}\p{Emoji_Modifier}]/u;
	const INVISIBLE = CodePointCheck.pattern(/[\p{Cc}\p{Cf}\p{Co}\p{Cs}]/u);
	const ZWNJ = 0x200C;
	const ZWJ = 0x200D;
	const SOFT_HYPHEN = 0xAD;
	const UNICODE_PUNCTUATION = CodePointCheck.pattern(/\p{P}/u);
	const UNICODE_DELIMITER_PATTERN = /[\p{Ps}\p{Pe}\p{Pi}\p{Pf}]/u;
	const RIGHT_SINGLE_QUOTE = 0x2019;
	const QUOTATION_MARK = CodePointCheck.pattern(/[\p{Pi}\p{Pf}\u201A\u201E]/u);
	const INVISIBLE_MARKS = new Set([0x061C, 0x200B, 0x200E, 0x200F, 0x202A, 0x202B, 0x202C, 0x202D, 0x202E, 0x2060, 0x2066, 0x2067, 0x2068, 0x2069, 0xFEFF]);
	const SENTENCE_PUNCTUATION = CodePointCheck.pattern(/[\u2014\u3000-\u303F\uFE10-\uFE1F\uFE30-\uFE6F\uFF00-\uFFEF]/u);
	const BRACKET = CodePointCheck.pattern(/[\p{Ps}\p{Pe}]/u);
	const WAVE_DASH = 0x301C;
	const THAI_FIRST = 0x0E00;
	const SPACELESS_SCRIPT = CodePointCheck.pattern(/[\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Hangul}\p{scx=Thai}\p{scx=Lao}\p{scx=Khmer}\p{scx=Myanmar}]/u);
	const UNICODE_SYMBOL = CodePointCheck.pattern(/[\p{S}\p{Emoji_Component}\p{Extended_Pictographic}]/u);
	const NON_ASCII_LINK_DELIMITER = new CodePointCheck(isLinkDelimiter);
	const EMOJI_END = new CodePointCheck(isEmojiEnd);
	class CharClass {
		static isBound(ch) {
			if (ch === undefined || Number.isNaN(ch)) {
				return true;
			}
			if (ch < 0x80) {
				return ch === 0x20 || ch >= 0x09 && ch <= 0x0D;
			}
			return WHITESPACE.test(ch);
		}
		static isLinkDelimiter(ch) {
			if (ch < 0x80) {
				return ASCII_LINK_DELIMITERS[ch] === 1;
			}
			return ch >= 0x80 ? NON_ASCII_LINK_DELIMITER.test(ch) : isLinkDelimiter(ch);
		}
		static isQuote(ch) {
			return QUOTES.has(ch);
		}
		static isSymmetricQuote(ch) {
			return SYMMETRIC_QUOTES.has(ch);
		}
		static isQuotationMark(ch) {
			if (CharClass.isSymmetricQuote(ch)) {
				return true;
			}
			return ch >= 0x80 && QUOTATION_MARK.test(ch);
		}
		static isOpeningQuote(ch) {
			return OPENING_QUOTES.has(ch);
		}
		static openingQuoteOf(ch) {
			return CLOSING_QUOTES.get(ch);
		}
		static isHostLabel(ch) {
			return CharClass.isAsciiAlphaNumeric(ch) || ch === HYPHEN$1 || ch === UNDERSCORE;
		}
		static isDigit(ch) {
			return ch !== undefined && ch >= 0x30 && ch <= 0x39;
		}
		static isAsciiAlphaNumeric(ch) {
			return ch !== undefined && (ch >= 0x30 && ch <= 0x39 || ch >= 0x41 && ch <= 0x5A || ch >= 0x61 && ch <= 0x7A);
		}
		static isWordChar(ch) {
			return CharClass.isAsciiAlphaNumeric(ch) || CharClass.isUnicodeLetter(ch);
		}
		static isUnicodeLetter(ch) {
			return ch >= 0x80 && !isEmojiMark(ch) && UNICODE_LETTER.test(ch);
		}
		static isSymbol(ch) {
			return SYMBOLS.has(ch);
		}
		static isMarkup(ch) {
			return MARKUP.has(ch);
		}
		static isUnreserved(ch) {
			return CharClass.isAsciiAlphaNumeric(ch) || ch === HYPHEN$1 || ch === DOT$3 || ch === UNDERSCORE || ch === TILDE;
		}
		static isPunct(ch) {
			return PUNCTUATION.has(ch);
		}
		static isUnicodePunct(ch) {
			return ch >= 0x80 && UNICODE_PUNCTUATION.test(ch);
		}
		static isUnicodeSymbol(ch) {
			return ch >= 0x80 && UNICODE_SYMBOL.test(ch);
		}
		static isVisibleNonAscii(ch) {
			if (ch === undefined || ch < 0x80 || Number.isNaN(ch) || CharClass.isBound(ch) || CharClass.isQuote(ch)) {
				return false;
			}
			return CharClass.isWordJoiner(ch) || ch >= TAG_FIRST && ch <= TAG_LAST || !INVISIBLE.test(ch);
		}
		static isSpacelessScript(ch) {
			return ch >= THAI_FIRST && SPACELESS_SCRIPT.test(ch);
		}
		static isWordJoiner(ch) {
			return ch === ZWNJ || ch === ZWJ || ch === SOFT_HYPHEN;
		}
		static isUserInfo(ch) {
			return CharClass.isUnreserved(ch) || ch === PERCENT || ch === COLON$4 || SUB_DELIMITERS.has(ch);
		}
		static isPathChar(ch) {
			return CharClass.isUserInfo(ch) || PATH_EXTRA.has(ch) || CharClass.isVisibleNonAscii(ch) && !CharClass.isSentencePunct(ch);
		}
		static isSentencePunct(ch) {
			if (!CharClass.isUnicodePunct(ch)) {
				return false;
			}
			return ch !== WAVE_DASH && SENTENCE_PUNCTUATION.test(ch) && !BRACKET.test(ch);
		}
		static lastCodePoint(text) {
			if (text.length === 0) {
				return undefined;
			}
			const last = text.codePointAt(text.length - 1);
			if (last >= 0xDC00 && last <= 0xDFFF && text.length > 1) {
				return text.codePointAt(text.length - 2);
			}
			return last;
		}
		static endsWithEmoji(text) {
			const last = CharClass.lastCodePoint(text);
			return last !== undefined && isEmojiEnd(last);
		}
		static isEmojiEnd(ch) {
			return ch >= 0x80 && EMOJI_END.test(ch);
		}
		static keycapLength(text, pos) {
			const base = text.codePointAt(pos);
			if (!isKeycapBase(base)) {
				return 0;
			}
			let next = pos + 1;
			if (text.codePointAt(next) === VARIATION_SELECTOR) {
				next += 1;
			}
			return text.codePointAt(next) === COMBINING_KEYCAP ? next + 1 - pos : 0;
		}
	}
	const ASCII_LINK_DELIMITERS = new Uint8Array(0x80).map((_, ch) => isLinkDelimiter(ch) ? 1 : 0);
	function isLinkDelimiter(ch) {
		if (CharClass.isBound(ch) || CharClass.isQuote(ch) || ch === SEMI_COLON || ANGLE_BRACKETS.has(ch) || BracketBalance.isOpening(ch) || BracketBalance.isClosing(ch)) {
			return true;
		}
		if (ch < 0x80 || ch === RIGHT_SINGLE_QUOTE) {
			return false;
		}
		return INVISIBLE_MARKS.has(ch) || UNICODE_DELIMITER_PATTERN.test(String.fromCodePoint(ch)) || CharClass.isSentencePunct(ch);
	}
	function isEmojiEnd(last) {
		if (last >= REGIONAL_INDICATOR_FIRST && last <= REGIONAL_INDICATOR_LAST) {
			return true;
		}
		if (isEmojiMark(last) || last >= TAG_FIRST && last <= TAG_LAST) {
			return true;
		}
		return last >= 0x80 && EMOJI_PATTERN.test(String.fromCodePoint(last));
	}
	function toCodePoints(chars) {
		return new Set([...chars].map(char => char.codePointAt(0)));
	}
	function isEmojiMark(ch) {
		return ch === VARIATION_SELECTOR || ch === TEXT_VARIATION_SELECTOR || ch === COMBINING_KEYCAP;
	}
	function isKeycapBase(ch) {
		return ch === HASH$2 || ch === ASTERISK$2 || CharClass.isDigit(ch);
	}

	const MAX_LABEL_LENGTH = 63;
	const MAX_DOMAIN_LENGTH = 253;
	const MAX_LOCAL_PART_LENGTH = 64;
	const LABEL_EDGE_PATTERN = /^[_-]|[_-]$/;
	const LABEL_JOINERS = new Set([0xAD, 0xB7, 0x200C, 0x200D, 0x30FB]);
	const TRAILING_JOINERS_PATTERN = /[_-]+$/;
	const CLASSIC_TLD_PATTERN = /^(?:com|net|org)$/i;
	const NON_ASCII_PATTERN$2 = /[\u0080-\uFFFF]/;
	class HostFragment {
		value;
		start;
		end;
		#labels = null;
		constructor(value, start) {
			this.value = value;
			this.start = start;
			this.end = start + value.length;
		}
		get labels() {
			this.#labels ??= this.value === '' ? [] : this.value.split('.');
			return this.#labels;
		}
		get lastLabel() {
			return this.value.slice(this.value.lastIndexOf('.') + 1);
		}
		get labelOverflow() {
			return this.labels.some(label => [...label].length > MAX_LABEL_LENGTH);
		}
		get endBeforeTrailingMarks() {
			return this.start + this.value.replace(TRAILING_JOINERS_PATTERN, '').length;
		}
		isDomain(tlds) {
			return this.value.includes('.') && this.value.length <= MAX_DOMAIN_LENGTH && tlds.has(this.lastLabel) && !this.labelOverflow && this.labels.every(label => label !== '' && !LABEL_EDGE_PATTERN.test(label)) && ![...this.value].some(char => CharClass.isSymbol(char.codePointAt(0)));
		}
		domainPart(tlds) {
			if (this.value.length > MAX_DOMAIN_LENGTH || !this.value.includes('.')) {
				return null;
			}
			const {
				labels
			} = this;
			if (this.isDomain(tlds) && !endsWithGluedWord(labels)) {
				return this;
			}
			const lastLabels = [];
			let labelStart = 0;
			for (let i = 0; i < labels.length; i++) {
				const next = labels[i + 1];
				const isLast = next === undefined;
				if (i > 0 && (isLast ? !endsWithGluedWord(labels) : startsWord(next) && isLowerCase(labels[i]))) {
					lastLabels.unshift({
						start: labelStart,
						label: labels[i]
					});
				}
				labelStart += labels[i].length + 1;
			}
			for (const {
				start,
				label
			} of lastLabels) {
				const domain = cutGluedWord(label).filter(length => tlds.has(label.slice(0, length))).map(length => this.#prefix(start + length)).find(candidate => candidate.isDomain(tlds));
				if (domain !== undefined) {
					return domain;
				}
			}
			return null;
		}
		isEmailLocalPart() {
			return this.value !== '' && [...this.value].length <= MAX_LOCAL_PART_LENGTH;
		}
		#prefix(length) {
			return new HostFragment(this.value.slice(0, length), this.start);
		}
	}
	function startsWord(label) {
		const first = label.codePointAt(0);
		return first >= 0x80 || first >= 0x41 && first <= 0x5A;
	}
	function isLowerCase(label) {
		return label === label.toLowerCase();
	}
	function endsWithGluedWord(labels) {
		if (labels.length < 3) {
			return false;
		}
		const last = labels[labels.length - 1];
		const isCapitalized = last.length > 1 && startsWord(last) && isLowerCase(last.slice(1));
		return isCapitalized && last !== last.toLowerCase() && isLowerCase(labels[labels.length - 2]);
	}
	function joinerIndex(label) {
		for (let i = 1; i < label.length; i++) {
			if (LABEL_JOINERS.has(label.codePointAt(i))) {
				return i;
			}
		}
		return -1;
	}
	function cutGluedWord(label) {
		const lengths = [label.length];
		const trimmed = label.replace(TRAILING_JOINERS_PATTERN, '');
		if (trimmed !== label) {
			lengths.push(trimmed.length);
		}
		const joiner = joinerIndex(label);
		if (joiner > 0) {
			lengths.push(joiner);
		}
		const hyphen = label.indexOf('-');
		const isGluedWord = NON_ASCII_PATTERN$2.test(label.slice(hyphen + 1)) || CLASSIC_TLD_PATTERN.test(label.slice(0, hyphen));
		if (hyphen > 0 && isGluedWord) {
			lengths.push(hyphen);
		}
		return lengths;
	}

	const DOT$2 = 0x2E;
	const SLASH$2 = 0x2F;
	const HASH$1 = 0x23;
	const ASTERISK$1 = 0x2A;
	const MIDDLE_DOT = 0xB7;
	const KATAKANA_MIDDLE_DOT = 0x30FB;
	const KEYCAP_LOOKAHEAD = 3;
	const HOST_POLICY = {
		symbols: false,
		unicode: true,
		maxLength: Infinity
	};
	const DOMAIN_POLICY = {
		symbols: false,
		unicode: true,
		maxLength: MAX_DOMAIN_LENGTH + 1
	};
	const LOCAL_PART_POLICY = {
		symbols: true,
		unicode: true,
		maxLength: Infinity
	};
	class HostReader {
		read(cursor, policy) {
			const start = cursor.getCurrentPosition();
			let labelLength = 0;
			let spaceless = false;
			while (cursor.hasNext() && cursor.getCurrentPosition() - start < policy.maxLength) {
				if (this.#atLabelChar(cursor, policy)) {
					const chSpaceless = CharClass.isSpacelessScript(cursor.peek());
					if (labelLength > 0 && chSpaceless !== spaceless) {
						break;
					}
					spaceless = chSpaceless;
					cursor.moveNext();
					labelLength++;
				} else if (labelLength > 0 && cursor.peek() === DOT$2 && this.#tryConsumeSeparator(cursor, policy)) {
					labelLength = 0;
				} else if (labelLength > 0 && isLabelJoiner(cursor.peek()) && this.#tryConsumeSeparator(cursor, policy)) {
					labelLength++;
				} else {
					break;
				}
			}
			return new HostFragment(cursor.slice(start), start);
		}
		readDomain(cursor, tlds) {
			const domain = this.read(cursor, DOMAIN_POLICY).domainPart(tlds);
			if (domain !== null) {
				cursor.restore(domain.end);
			}
			return domain;
		}
		#tryConsumeSeparator(cursor, policy) {
			const mark = cursor.mark();
			cursor.moveNext();
			if (this.#atLabelChar(cursor, policy)) {
				return true;
			}
			cursor.restore(mark);
			return false;
		}
		#atLabelChar(cursor, policy) {
			const ch = cursor.peek();
			const allowed = CharClass.isHostLabel(ch) || policy.unicode && CharClass.isUnicodeLetter(ch)
			|| policy.symbols && CharClass.isSymbol(ch) && ch !== SLASH$2;
			if (!allowed) {
				return false;
			}
			if (!CharClass.isDigit(ch) && ch !== HASH$1 && ch !== ASTERISK$1) {
				return true;
			}
			const position = cursor.getCurrentPosition();
			return CharClass.keycapLength(cursor.slice(position, position + KEYCAP_LOOKAHEAD), 0) === 0;
		}
	}
	function isLabelJoiner(ch) {
		return CharClass.isWordJoiner(ch) || ch === MIDDLE_DOT || ch === KATAKANA_MIDDLE_DOT;
	}

	const TLD_LIST = 'aaa aarp abb abbott abbvie abc able abogado abudhabi ac academy accenture accountant accountants aco actor ad ads adult ae aeg aero aetna af afl africa ag agakhan agency ai aig airbus airforce airtel akdn al alibaba alipay allfinanz allstate ally alsace alstom am amazon americanexpress americanfamily amex amfam amica amsterdam analytics android anquan anz ao aol apartments app apple aq aquarelle ar arab aramco archi army arpa art arte as asda asia associates at athleta attorney au auction audi audible audio auspost author auto autos aw aws ax axa az azure ba baby baidu banamex band bank bar barcelona barclaycard barclays barefoot bargains baseball basketball bauhaus bayern bb bbc bbt bbva bcg bcn bd be beats beauty beer berlin best bestbuy bet bf bg bh bharti bi bible bid bike bing bingo bio biz bj black blackfriday blockbuster blog bloomberg blue bm bms bmw bn bnpparibas bo boats boehringer bofa bom bond boo book booking bosch bostik boston bot boutique box br bradesco bridgestone broadway broker brother brussels bs bt build builders business buy buzz bv bw by bz bzh ca cab cafe cal call calvinklein cam camera camp canon capetown capital capitalone car caravan cards care career careers cars casa case cash casino cat catering catholic cba cbn cbre cc cd center ceo cern cf cfa cfd cg ch chanel channel charity chase chat cheap chintai christmas chrome church ci cipriani circle cisco citadel citi citic city ck cl claims cleaning click clinic clinique clothing cloud club clubmed cm cn co coach codes coffee college cologne com commbank community company compare computer comsec condos construction consulting contact contractors cooking cool coop corsica country coupon coupons courses cpa cr credit creditcard creditunion cricket crown crs cruise cruises cu cuisinella cv cw cx cy cymru cyou cz dad dance data date dating datsun day dclk dds de deal dealer deals degree delivery dell deloitte delta democrat dental dentist desi design dev dhl diamonds diet digital direct directory discount discover dish diy dj dk dm dnp do docs doctor dog domains dot download drive dtv dubai dupont durban dvag dvr dz earth eat ec eco edeka edu education ee eg email emerck energy engineer engineering enterprises epson equipment er ericsson erni es esq estate et eu eurovision eus events exchange expert exposed express extraspace fage fail fairwinds faith family fan fans farm farmers fashion fast fedex feedback ferrari ferrero fi fidelity fido film final finance financial fire firestone firmdale fish fishing fit fitness fj fk flickr flights flir florist flowers fly fm fo foo food football ford forex forsale forum foundation fox fr free fresenius frl frogans frontier ftr fujitsu fun fund furniture futbol fyi ga gal gallery gallo gallup game games gap garden gay gb gbiz gd gdn ge gea gent genting george gf gg ggee gh gi gift gifts gives giving gl glass gle global globo gm gmail gmbh gmo gmx gn godaddy gold goldpoint golf goodyear goog google gop got gov gp gq gr grainger graphics gratis green gripe grocery group gs gt gu gucci guge guide guitars guru gw gy hair hamburg hangout haus hbo hdfc hdfcbank health healthcare help helsinki here hermes hiphop hisamitsu hitachi hiv hk hkt hm hn hockey holdings holiday homedepot homegoods homes homesense honda horse hospital host hosting hot hotels hotmail house how hr hsbc ht hu hughes hyatt hyundai ibm icbc ice icu id ie ieee ifm ikano il im imamat imdb immo immobilien in inc industries infiniti info ing ink institute insurance insure int international intuit investments io ipiranga iq ir irish is ismaili ist istanbul it itau itv jaguar java jcb je jeep jetzt jewelry jio jll jm jmp jnj jo jobs joburg jot joy jp jpmorgan jprs juegos kaufen kddi ke kerryhotels kerryproperties kfh kg kh ki kia kids kim kindle kitchen kiwi km kn koeln komatsu kosher kp kpmg kpn kr krd kred kuokgroup kw ky kyoto kz la lacaixa lamborghini lamer land landrover lanxess lasalle lat latino latrobe law lawyer lb lc lds lease leclerc lefrak legal lego lexus lgbt li lidl life lifeinsurance lifestyle lighting like lilly limited limo lincoln link live living lk llc llp loan loans locker locus lol london lotte lotto love lpl lplfinancial lr ls lt ltd ltda lu lundbeck luxe luxury lv ly ma madrid maif maison makeup man management mango map market marketing markets marriott marshalls mattel mba mc mckinsey md me med media meet melbourne meme memorial men menu merck merckmsd mg mh miami microsoft mil mini mint mit mitsubishi mk ml mlb mls mm mma mn mo mobi mobile moda moe moi mom monash money monster mormon mortgage moscow moto motorcycles mov movie mp mq mr ms msd mt mtn mtr mu museum music mv mw mx my mz na nab nagoya name navy nba nc ne nec net netbank netflix network neustar new news next nextdirect nexus nf nfl ng ngo nhk ni nico nike nikon ninja nissan nissay nl no nokia norton now nowruz nowtv np nr nra nrw ntt nu nyc nz obi observer office okinawa olayan olayangroup ollo om omega one ong onl online ooo open oracle orange org organic origins osaka otsuka ott ovh pa page panasonic paris pars partners parts party pay pccw pe pet pf pfizer pg ph pharmacy phd philips phone photo photography photos physio pics pictet pictures pid pin ping pink pioneer pizza pk pl place play playstation plumbing plus pm pn pnc pohl poker politie porn post pr praxi press prime pro prod productions prof progressive promo properties property protection pru prudential ps pt pub pw pwc py qa qpon quebec quest racing radio re read realestate realtor realty recipes red redumbrella rehab reise reisen reit reliance ren rent rentals repair report republican rest restaurant review reviews rexroth rich richardli ricoh ril rio rip ro rocks rodeo rogers room rs rsvp ru rugby ruhr run rw rwe ryukyu sa saarland safe safety sakura sale salon samsclub samsung sandvik sandvikcoromant sanofi sap sarl sas save saxo sb sbi sbs sc scb schaeffler schmidt scholarships school schule schwarz science scot sd se search seat secure security seek select sener services seven sew sex sexy sfr sg sh shangrila sharp shell shia shiksha shoes shop shopping shouji show si silk sina singles site sj sk ski skin sky skype sl sling sm smart smile sn sncf so soccer social softbank software sohu solar solutions song sony soy spa space sport spot sr srl ss st stada staples star statebank statefarm stc stcgroup stockholm storage store stream studio study style su sucks supplies supply support surf surgery suzuki sv swatch swiss sx sy sydney systems sz tab taipei talk taobao target tatamotors tatar tattoo tax taxi tc tci td tdk team tech technology tel temasek tennis teva tf tg th thd theater theatre tiaa tickets tienda tips tires tirol tj tjmaxx tjx tk tkmaxx tl tm tmall tn to today tokyo tools top toray toshiba total tours town toyota toys tr trade trading training travel travelers travelersinsurance trust trv tt tube tui tunes tushu tv tvs tw tz ua ubank ubs ug uk unicom university uno uol ups us uy uz va vacations vana vanguard vc ve vegas ventures verisign versicherung vet vg vi viajes video vig viking villas vin vip virgin visa vision viva vivo vlaanderen vn vodka volvo vote voting voto voyage vu wales walmart walter wang wanggou watch watches weather weatherchannel web webcam weber website wed wedding weibo weir wf whoswho wien wiki williamhill win windows wine winners wme woodside work works world wow ws wtc wtf xbox xerox xihuan xin xn--11b4c3d xn--1ck2e1b xn--1qqw23a xn--2scrj9c xn--30rr7y xn--3bst00m xn--3ds443g xn--3e0b707e xn--3hcrj9c xn--3pxu8k xn--42c2d9a xn--45br5cyl xn--45brj9c xn--45q11c xn--4dbrk0ce xn--4gbrim xn--54b7fta0cc xn--55qw42g xn--55qx5d xn--5su34j936bgsg xn--5tzm5g xn--6frz82g xn--6qq986b3xl xn--80adxhks xn--80ao21a xn--80aqecdr1a xn--80asehdb xn--80aswg xn--8y0a063a xn--90a3ac xn--90ae xn--90ais xn--9dbq2a xn--9et52u xn--9krt00a xn--b4w605ferd xn--bck1b9a5dre4c xn--c1avg xn--c2br7g xn--cck2b3b xn--cckwcxetd xn--cg4bki xn--clchc0ea0b2g2a9gcd xn--czr694b xn--czrs0t xn--czru2d xn--d1acj3b xn--d1alf xn--e1a4c xn--eckvdtc9d xn--efvy88h xn--fct429k xn--fhbei xn--fiq228c5hs xn--fiq64b xn--fiqs8s xn--fiqz9s xn--fjq720a xn--flw351e xn--fpcrj9c3d xn--fzc2c9e2c xn--fzys8d69uvgm xn--g2xx48c xn--gckr3f0f xn--gecrj9c xn--gk3at1e xn--h2breg3eve xn--h2brj9c xn--h2brj9c8c xn--hxt814e xn--i1b6b1a6a2e xn--imr513n xn--io0a7i xn--j1aef xn--j1amh xn--j6w193g xn--jlq480n2rg xn--jvr189m xn--kcrx77d1x4a xn--kprw13d xn--kpry57d xn--kput3i xn--l1acc xn--lgbbat1ad8j xn--mgb9awbf xn--mgba3a3ejt xn--mgba3a4f16a xn--mgba7c0bbn0a xn--mgbaam7a8h xn--mgbab2bd xn--mgbah1a3hjkrd xn--mgbai9azgqp6j xn--mgbayh7gpa xn--mgbbh1a xn--mgbbh1a71e xn--mgbc0a9azcg xn--mgbca7dzdo xn--mgbcpq6gpa1a xn--mgberp4a5d4ar xn--mgbgu82a xn--mgbi4ecexp xn--mgbpl2fh xn--mgbt3dhd xn--mgbtx2b xn--mgbx4cd0ab xn--mix891f xn--mk1bu44c xn--mxtq1m xn--ngbc5azd xn--ngbe9e0a xn--ngbrx xn--node xn--nqv7f xn--nqv7fs00ema xn--nyqy26a xn--o3cw4h xn--ogbpf8fl xn--otu796d xn--p1acf xn--p1ai xn--pgbs0dh xn--pssy2u xn--q7ce6a xn--q9jyb4c xn--qcka1pmc xn--qxa6a xn--qxam xn--rhqv96g xn--rovu88b xn--rvc1e0am3e xn--s9brj9c xn--ses554g xn--t60b56a xn--tckwe xn--tiq49xqyj xn--unup4y xn--vermgensberater-ctb xn--vermgensberatung-pwb xn--vhquv xn--vuq861b xn--w4r85el8fhu5dnra xn--w4rs40l xn--wgbh1c xn--wgbl6a xn--xhq521b xn--xkc2al3hye2a xn--xkc2dl3a5ee0h xn--y9a3aq xn--yfro4i67o xn--ygbi2ammx xn--zfr164b xxx xyz yachts yahoo yamaxun yandex ye yodobashi yoga yokohama you youtube yt yun za zappos zara zero zip zm zone zuerich zw कॉम セール 佛山 ಭಾರತ 慈善 集团 在线 한국 ଭାରତ 点看 คอม ভাৰত ভারত 八卦 ישראל موقع বাংলা 公益 公司 香格里拉 网站 移动 我爱你 москва қаз католик онлайн сайт 联通 срб бг бел קום 时尚 微博 淡马锡 ファッション орг नेट ストア アマゾン 삼성 சிங்கப்பூர் 商标 商店 商城 дети мкд ею ポイント 新闻 家電 كوم 中文网 中信 中国 中國 娱乐 谷歌 భారత్ ලංකා 電訊盈科 购物 クラウド ભારત 通販 भारतम् भारत भारोत 网店 संगठन 餐厅 网络 ком укр 香港 亚马逊 食品 飞利浦 台湾 台灣 手机 мон الجزائر عمان ارامكو ایران العليان امارات بازار موريتانيا پاکستان الاردن بارت بھارت المغرب ابوظبي البحرين السعودية ڀارت كاثوليك سودان همراه عراق مليسيا 澳門 닷컴 政府 شبكة بيتك عرب გე 机构 组织机构 健康 ไทย سورية 招聘 рус рф تونس 大拿 ລາວ みんな グーグル ευ ελ 世界 書籍 ഭാരതം ਭਾਰਤ 网址 닷넷 コム 天主教 游戏 vermögensberater vermögensberatung 企业 信息 嘉里大酒店 嘉里 مصر قطر 广东 இலங்கை இந்தியா հայ 新加坡 فلسطين 政务';

	const NON_ASCII_PATTERN$1 = /[\u0080-\uFFFF]/;
	class TldRegistry {
		static #default = null;
		#tlds;
		static default() {
			TldRegistry.#default ??= new TldRegistry(TLD_LIST.split(' '));
			return TldRegistry.#default;
		}
		constructor(tlds) {
			this.#tlds = new Set(tlds.map(tld => tld.toLowerCase()));
		}
		has(label) {
			const lowerCase = label.toLowerCase();
			if (NON_ASCII_PATTERN$1.test(label) && label !== lowerCase && label !== label.toUpperCase()) {
				return false;
			}
			return this.#tlds.has(lowerCase);
		}
	}

	function linkToken(cursor, start, type, toHref = value => value) {
		const value = cursor.slice(start);
		return {
			type,
			value,
			href: toHref(value),
			start,
			end: cursor.getCurrentPosition()
		};
	}

	const COLON$3 = 0x3A;
	const SLASH$1 = 0x2F;
	const QUESTION$2 = 0x3F;
	const HASH = 0x23;
	const TRAILING_MARKUP = new Set([0x7C, 0x2A, 0x5F, 0x7E]);
	const ASTERISK = 0x2A;
	const KEYCAP_LENGTH = 3;
	const APOSTROPHE$1 = 0x27;
	class UrlTailReader {
		#end = 0;
		readAll(cursor) {
			this.#run(cursor, () => {
				this.#port(cursor);
				this.#path(cursor);
				this.#query(cursor);
				this.#anchor(cursor);
			});
		}
		readQuery(cursor) {
			this.#run(cursor, () => this.#query(cursor));
		}
		#run(cursor, read) {
			this.#end = cursor.getCurrentPosition();
			cursor.brackets.reset();
			read();
			cursor.restore(this.#end);
		}
		#port(cursor) {
			if (cursor.peek() !== COLON$3) {
				return;
			}
			const mark = cursor.mark();
			cursor.moveNext();
			const hasDigits = cursor.consumeWhile(CharClass.isDigit);
			const ch = cursor.peek();
			if (!hasDigits || CharClass.isHostLabel(ch) || CharClass.isUnicodeLetter(ch)) {
				cursor.restore(mark);
				return;
			}
			this.#end = cursor.getCurrentPosition();
		}
		#path(cursor) {
			if (cursor.peek() !== SLASH$1) {
				return;
			}
			cursor.moveNext();
			this.#end = cursor.getCurrentPosition();
			this.#readChars(cursor, CharClass.isPathChar);
		}
		#query(cursor) {
			if (cursor.peek() !== QUESTION$2) {
				return;
			}
			cursor.moveNext();
			this.#readChars(cursor, isQueryChar);
		}
		#anchor(cursor) {
			if (cursor.peek() !== HASH) {
				return;
			}
			cursor.moveNext();
			this.#readChars(cursor, isAnchorChar);
		}
		#readChars(cursor, match) {
			while (cursor.hasNext()) {
				const ch = cursor.peek();
				if (ch >= 0x61 && ch <= 0x7A || ch >= 0x41 && ch <= 0x5A) {
					cursor.moveNext();
					this.#end = cursor.getCurrentPosition();
					continue;
				}
				if (CharClass.isBound(ch) || this.#closesQuote(cursor, ch) || !match(ch) || this.#closesOuterBracket(cursor, ch)) {
					return;
				}
				const keycap = startsKeycap(cursor, ch);
				cursor.moveNext();
				if (!keycap && this.#confirmsEnd(cursor, ch)) {
					this.#end = cursor.getCurrentPosition();
				}
			}
		}
		#closesQuote(cursor, ch) {
			if (!cursor.hasOpenQuote(ch)) {
				return false;
			}
			return ch !== APOSTROPHE$1 || cursor.isApostropheBeforeMatch() && !CharClass.isWordChar(cursor.peekNext());
		}
		#closesOuterBracket(cursor, ch) {
			return ch >= 0x80 && BracketBalance.isClosing(ch) && !cursor.brackets.canClose(ch);
		}
		#confirmsEnd(cursor, ch) {
			if (BracketBalance.isClosing(ch)) {
				return cursor.brackets.tryClose(ch);
			}
			if (BracketBalance.isOpening(ch)) {
				cursor.brackets.open(ch);
				return false;
			}
			return !CharClass.isPunct(ch) && !CharClass.isUnicodePunct(ch) && !CharClass.isQuote(ch) && !CharClass.isUnicodeSymbol(ch) && !CharClass.isWordJoiner(ch) && !TRAILING_MARKUP.has(ch);
		}
	}
	function startsKeycap(cursor, ch) {
		if (!CharClass.isDigit(ch) && ch !== HASH && ch !== ASTERISK) {
			return false;
		}
		const position = cursor.getCurrentPosition();
		return CharClass.keycapLength(cursor.slice(position, position + KEYCAP_LENGTH), 0) > 0;
	}
	function isQueryChar(ch) {
		return CharClass.isPathChar(ch) || ch === QUESTION$2;
	}
	function isAnchorChar(ch) {
		return isQueryChar(ch) || ch === HASH;
	}

	const AT_CODE$1 = 0x40;
	class EmailReader {
		#hrefs;
		#tlds;
		#hostReader = new HostReader();
		#tailReader = new UrlTailReader();
		#lastDomains = new WeakMap();
		constructor(hrefs, tlds = TldRegistry.default()) {
			this.#hrefs = hrefs;
			this.#tlds = tlds;
		}
		read(cursor, start) {
			if (!this.readAddress(cursor)) {
				return null;
			}
			this.#tailReader.readQuery(cursor);
			return linkToken(cursor, start, 'email', value => this.#hrefs.email(value));
		}
		readAddress(cursor) {
			const localPart = this.#hostReader.read(cursor, LOCAL_PART_POLICY);
			if (!localPart.isEmailLocalPart() || !cursor.consume(AT_CODE$1)) {
				return false;
			}
			return this.#readDomain(cursor) && cursor.peek() !== AT_CODE$1;
		}
		hasNoDomainAfter(cursor, at) {
			const lastDomain = this.#lastDomains.get(cursor);
			return lastDomain !== undefined && lastDomain.start === at + 1 && lastDomain.end === -1;
		}
		#readDomain(cursor) {
			const start = cursor.getCurrentPosition();
			let lastDomain = this.#lastDomains.get(cursor);
			if (lastDomain === undefined || lastDomain.start !== start) {
				const domain = this.#hostReader.readDomain(cursor, this.#tlds);
				lastDomain = {
					start,
					end: domain === null ? -1 : domain.end
				};
				this.#lastDomains.set(cursor, lastDomain);
			}
			const {
				end
			} = lastDomain;
			if (end === -1) {
				return false;
			}
			cursor.restore(end);
			return true;
		}
	}

	const SCHEME_GLUE = new Set([...'/@+_~%=&'].map(char => char.codePointAt(0)));
	const COLON$2 = 0x3A;
	const APOSTROPHE = 0x27;
	const LINE_FEED = 0x0A;
	const CARRIAGE_RETURN = 0x0D;
	const SCHEME_NAME_PATTERN = /^[a-z][\d+.a-z-]*$/;
	const EMOJI_LOOKBEHIND = 2;
	const SURROGATE_FIRST = 0xD800;
	const SURROGATE_LAST = 0xDFFF;
	const DOT$1 = 0x2E;
	const AT = 0x40;
	const WORD_STOP_SYMBOLS = new Set([...'"(),:;<>[\\]'].map(char => char.codePointAt(0)));
	const WORD_STOPS = new Uint8Array(0x80).map((_, ch) => {
		return ch <= 0x20 || ch === 0x7F || WORD_STOP_SYMBOLS.has(ch) ? 1 : 0;
	});
	const WORD_HAS_DOT = 1;
	const WORD_HAS_AT = 2;
	class ScanCursor {
		brackets = new BracketBalance();
		#text;
		#parser;
		#openQuotes = new Set();
		#afterBoundaryMarkup = false;
		#linkEnd = 0;
		#matchStart = -1;
		#apostropheEnd = -1;
		#atSearch = {
			from: Infinity,
			found: -1
		};
		#wordFrom = Infinity;
		#wordStop = -1;
		#wordLastDot = -1;
		#wordLastAt = -1;
		constructor(text) {
			this.#text = text;
			this.#parser = new ui_textParser.TextParser(text);
		}
		getCurrentPosition() {
			return this.#parser.getCurrentPosition();
		}
		hasNext() {
			return this.#parser.hasNext();
		}
		peek() {
			return this.#parser.peek();
		}
		peekPrevious() {
			const unit = this.#parser.peekPrevious();
			const position = this.getCurrentPosition();
			if (unit !== undefined && unit >= 0xDC00 && unit <= 0xDFFF && position >= 2) {
				const pair = this.#text.codePointAt(position - 2);
				return pair > 0xFFFF ? pair : unit;
			}
			return unit;
		}
		peekNext() {
			const ch = this.peek();
			return ch === undefined ? undefined : this.#text.codePointAt(this.getCurrentPosition() + (ch > 0xFFFF ? 2 : 1));
		}
		moveNext() {
			return this.#parser.moveNext();
		}
		consume(match) {
			return this.#parser.consume(match);
		}
		consumeWhile(match) {
			return this.#parser.consumeWhile(match);
		}
		consumeTree(tree) {
			return this.#parser.consumeTree(tree);
		}
		slice(from, to = this.getCurrentPosition()) {
			return this.#text.slice(from, to);
		}
		indexOfAt(from) {
			const {
				from: searchedFrom,
				found
			} = this.#atSearch;
			if (searchedFrom <= from && (found === -1 || found >= from)) {
				return found;
			}
			const next = this.#text.indexOf('@', from);
			this.#atSearch = {
				from,
				found: next
			};
			return next;
		}
		wordFlags(from) {
			if (from < this.#wordFrom || from > this.#wordStop) {
				const text = this.#text;
				let lastDot = -1;
				let lastAt = -1;
				let stop = from;
				for (; stop < text.length; stop++) {
					const ch = text.codePointAt(stop);
					if (ch < 0x80 && WORD_STOPS[ch] === 1) {
						break;
					}
					if (ch === DOT$1) {
						lastDot = stop;
					} else if (ch === AT) {
						lastAt = stop;
					}
				}
				this.#wordFrom = from;
				this.#wordStop = stop;
				this.#wordLastDot = lastDot;
				this.#wordLastAt = lastAt;
			}
			return (this.#wordLastDot >= from ? WORD_HAS_DOT : 0) | (this.#wordLastAt >= from ? WORD_HAS_AT : 0);
		}
		startMatch() {
			this.#matchStart = this.getCurrentPosition();
			return this.#matchStart;
		}
		isApostropheBeforeMatch() {
			return this.#apostropheEnd === this.#matchStart;
		}
		mark() {
			return this.getCurrentPosition();
		}
		restore(mark) {
			this.#parser.setPosition(mark);
		}
		atWordBoundary() {
			const position = this.getCurrentPosition();
			if (position === 0) {
				return true;
			}
			if (position === this.#linkEnd) {
				return false;
			}
			return this.#isAfterDelimiter(position);
		}
		atSchemeBoundary() {
			if (this.getCurrentPosition() === this.#linkEnd) {
				return false;
			}
			const previous = this.peekPrevious();
			if (CharClass.isAsciiAlphaNumeric(previous) || CharClass.isUnicodeLetter(previous) || SCHEME_GLUE.has(previous)) {
				return false;
			}
			if (previous !== COLON$2) {
				return true;
			}
			const position = this.getCurrentPosition();
			return this.slice(position, position + 2) !== '//' && !this.#followsSchemeName(position - 1);
		}
		consumeText() {
			const position = this.getCurrentPosition();
			const ch = this.peek();
			if (CharClass.isQuote(ch)) {
				this.#trackQuote(ch);
			} else if (ch === LINE_FEED || ch === CARRIAGE_RETURN) {
				this.#openQuotes.clear();
			}
			this.#afterBoundaryMarkup = CharClass.isMarkup(ch) && (position === 0 || this.#isAfterDelimiter(position));
			this.#parser.moveNext();
		}
		hasOpenQuote(ch) {
			if (ch === undefined) {
				return false;
			}
			if (CharClass.isSymmetricQuote(ch)) {
				return this.#openQuotes.has(ch);
			}
			const opener = CharClass.openingQuoteOf(ch);
			return opener !== undefined && this.#openQuotes.has(opener);
		}
		absorb() {
			this.#afterBoundaryMarkup = false;
		}
		endLink() {
			this.#afterBoundaryMarkup = false;
			this.#linkEnd = this.getCurrentPosition();
		}
		#isAfterDelimiter(position) {
			const previous = this.peekPrevious();
			if (CharClass.isAsciiAlphaNumeric(previous)) {
				return false;
			}
			if (CharClass.isQuotationMark(previous)) {
				return !CharClass.isWordChar(CharClass.lastCodePoint(this.slice(Math.max(0, position - 3), position - 1)));
			}
			if (CharClass.isLinkDelimiter(previous) || this.#afterBoundaryMarkup) {
				return true;
			}
			if (CharClass.isSpacelessScript(previous) && !CharClass.isSpacelessScript(this.peek())) {
				return true;
			}
			if (previous >= SURROGATE_FIRST && previous <= SURROGATE_LAST) {
				return CharClass.endsWithEmoji(this.slice(Math.max(0, position - EMOJI_LOOKBEHIND), position));
			}
			return CharClass.isEmojiEnd(previous);
		}
		#followsSchemeName(end) {
			let start = end;
			while (start > 0 && isSchemeNameChar(this.#text.codePointAt(start - 1))) {
				start--;
			}
			return SCHEME_NAME_PATTERN.test(this.slice(start, end).replace(/^[\d+.-]+/, ''));
		}
		#trackQuote(ch) {
			if (CharClass.isSymmetricQuote(ch)) {
				if (this.#openQuotes.has(ch)) {
					this.#openQuotes.delete(ch);
				} else if (!CharClass.isWordChar(this.peekPrevious())) {
					this.#openQuotes.add(ch);
					this.#apostropheEnd = ch === APOSTROPHE ? this.getCurrentPosition() + 1 : this.#apostropheEnd;
				}
				return;
			}
			const opener = CharClass.openingQuoteOf(ch);
			if (opener !== undefined && this.#openQuotes.has(opener)) {
				this.#openQuotes.delete(opener);
			} else if (CharClass.isOpeningQuote(ch)) {
				this.#openQuotes.add(ch);
			}
		}
	}
	function isSchemeNameChar(ch) {
		return CharClass.isAsciiAlphaNumeric(ch) || ch === 0x2B || ch === 0x2D || ch === 0x2E;
	}

	const NONE = Object.freeze({
		kind: 'none'
	});
	const ABSORBED = Object.freeze({
		kind: 'absorbed'
	});

	const SLASH = 0x2F;
	const COLON$1 = 0x3A;
	const QUESTION$1 = 0x3F;
	const NON_ASCII_PATTERN = /[\u0080-\uFFFF]/;
	const LAST_SCHEME_START_PATTERN = /(?<=[.-])[^.-]+$/;
	const HOSTNAME_ONLY_EXCLUDED_TLDS = new Set(['zip', 'py', 'deal', 'java', 'mov', 'md', 'pid']);
	const LOCAL_PART_WINDOW = 64 * 2 + 1;
	class BareLinkMatcher {
		#hrefs;
		#tlds;
		#hostReader = new HostReader();
		#tailReader = new UrlTailReader();
		#emailReader;
		constructor(hrefs, tlds = TldRegistry.default()) {
			this.#hrefs = hrefs;
			this.#tlds = tlds;
			this.#emailReader = new EmailReader(hrefs, tlds);
		}
		match(cursor) {
			if (CharClass.isMarkup(cursor.peek())) {
				return NONE;
			}
			const start = cursor.getCurrentPosition();
			const word = cursor.wordFlags(start);
			if ((word & WORD_HAS_DOT) === 0) {
				return this.#absorb(cursor, this.#hostReader.read(cursor, DOMAIN_POLICY));
			}
			if ((word & WORD_HAS_AT) !== 0) {
				const email = this.#matchEmail(cursor, start);
				if (email !== null) {
					return email;
				}
				cursor.restore(start);
			}
			return this.#matchAddress(cursor, start);
		}
		#matchEmail(cursor, start) {
			if (!this.#mayStartEmail(cursor, start)) {
				return null;
			}
			cursor.consumeWhile(ch => ch === SLASH || ch === QUESTION$1);
			const emailStart = cursor.getCurrentPosition();
			const host = this.#hostReader.read(cursor, DOMAIN_POLICY);
			if (cursor.peek() === SLASH && this.#isDomain(host)) {
				return null;
			}
			cursor.restore(emailStart);
			const token = this.#emailReader.read(cursor, emailStart);
			return token === null ? null : {
				kind: 'link',
				token
			};
		}
		#matchAddress(cursor, start) {
			const host = this.#hostReader.read(cursor, DOMAIN_POLICY);
			const domain = host.domainPart(this.#tlds);
			if (domain === null) {
				return this.#absorb(cursor, host);
			}
			cursor.restore(domain.end);
			this.#tailReader.readAll(cursor);
			if (cursor.getCurrentPosition() === domain.end && HOSTNAME_ONLY_EXCLUDED_TLDS.has(domain.lastLabel.toLowerCase())) {
				return this.#absorb(cursor, domain);
			}
			const linkStart = start + gluedWordsLength(domain);
			return {
				kind: 'link',
				token: linkToken(cursor, linkStart, 'url', value => this.#hrefs.bare(value))
			};
		}
		#absorb(cursor, host) {
			if (host.value === '') {
				return NONE;
			}
			const schemeStart = cursor.peek() === COLON$1 ? host.value.search(LAST_SCHEME_START_PATTERN) : -1;
			if (schemeStart > 0) {
				cursor.restore(host.start + schemeStart);
			}
			return ABSORBED;
		}
		#mayStartEmail(cursor, start) {
			const ch = cursor.peek();
			const at = cursor.indexOfAt(start);
			const hasAt = at !== -1 && at - start < LOCAL_PART_WINDOW;
			return hasAt && !CharClass.isLinkDelimiter(ch) && !this.#emailReader.hasNoDomainAfter(cursor, at);
		}
		#isDomain(fragment) {
			return fragment.isDomain(this.#tlds);
		}
	}
	function gluedWordsLength(domain) {
		const {
			labels
		} = domain;
		const firstAscii = labels.findIndex(label => !NON_ASCII_PATTERN.test(label));
		const rest = labels.slice(firstAscii);
		if (firstAscii <= 0 || rest.length < 2 || rest.some(label => NON_ASCII_PATTERN.test(label))) {
			return 0;
		}
		return labels.slice(0, firstAscii).reduce((length, label) => length + label.length + 1, 0);
	}

	class SchemeMatcher {
		#schemes;
		constructor(schemes) {
			this.#schemes = schemes;
		}
		match(cursor) {
			const start = cursor.getCurrentPosition();
			if (!cursor.consumeTree(this.#schemes.tree())) {
				return NONE;
			}
			const handler = this.#schemes.handlerFor(cursor.slice(start));
			return handler === null ? NONE : handler.read(cursor, start);
		}
	}

	const AT_CODE = 0x40;
	const COLON = 0x3A;
	const DOT = 0x2E;
	const OPEN_BRACKET = 0x5B;
	const CLOSE_BRACKET = 0x5D;
	const HYPHEN = 0x2D;
	const COMPRESSION = '::';
	const IPV6_GROUPS = 8;
	const IPV6_GROUP_LENGTH = 4;
	const IPV4_OCTETS = 4;
	const IPV4_OCTET_MAX = 255;
	const IPV4_OCTET = /^(?:0|[1-9]\d{0,2})$/;
	const AUTHORITY_END = new Set([0x2F, 0x3F, 0x23]);
	class HierarchicalHandler {
		#hostReader = new HostReader();
		#tailReader = new UrlTailReader();
		read(cursor, start) {
			this.#skipUserInfo(cursor);
			let host = null;
			if (cursor.peek() === OPEN_BRACKET) {
				if (!readIpv6Literal(cursor)) {
					return NONE;
				}
			} else {
				host = this.#hostReader.read(cursor, HOST_POLICY);
				if (host.labelOverflow || !hasLetterOrDigit(host.value)) {
					return NONE;
				}
			}
			this.#tailReader.readAll(cursor);
			if (host !== null && cursor.getCurrentPosition() === host.end) {
				cursor.restore(host.endBeforeTrailingMarks);
			}
			return {
				kind: 'link',
				token: linkToken(cursor, start, 'url')
			};
		}
		#skipUserInfo(cursor) {
			const start = cursor.mark();
			let hostStart = start;
			while (isAuthorityChar(cursor.peek())) {
				if (cursor.moveNext() === AT_CODE && cursor.getCurrentPosition() > start + 1) {
					hostStart = cursor.getCurrentPosition();
				}
			}
			const next = cursor.peek();
			const hostEnds = AUTHORITY_END.has(next) || next === OPEN_BRACKET && cursor.getCurrentPosition() === hostStart;
			if (hostStart > start && hostEnds) {
				cursor.restore(hostStart);
				return;
			}
			cursor.restore(start);
			let userInfoEnd = start;
			while ((cursor.consumeWhile(isUserInfoChar) || userInfoEnd > start) && cursor.consume(AT_CODE)) {
				if (userInfoEnd === start || isHostStart(cursor.peek())) {
					userInfoEnd = cursor.getCurrentPosition();
				}
			}
			cursor.restore(userInfoEnd);
		}
	}
	function isUserInfoChar(ch) {
		return CharClass.isUserInfo(ch) && !CharClass.isLinkDelimiter(ch);
	}
	function isHostStart(ch) {
		return CharClass.isAsciiAlphaNumeric(ch) || CharClass.isUnicodeLetter(ch) || ch === OPEN_BRACKET;
	}
	function isAuthorityChar(ch) {
		return CharClass.isUserInfo(ch) || ch === AT_CODE || CharClass.isUnicodeLetter(ch);
	}
	function readIpv6Literal(cursor) {
		cursor.moveNext();
		const contentStart = cursor.getCurrentPosition();
		while (isIpv6Char(cursor.peek())) {
			cursor.moveNext();
		}
		if (!isIpv6Address(cursor.slice(contentStart)) || !cursor.consume(CLOSE_BRACKET)) {
			return false;
		}
		const ch = cursor.peek();
		return !CharClass.isAsciiAlphaNumeric(ch) && ch !== HYPHEN && !CharClass.isUnicodeLetter(ch);
	}
	function isIpv6Address(address) {
		const gap = address.indexOf(COMPRESSION);
		if (gap === -1) {
			return countGroups(address, true) === IPV6_GROUPS;
		}
		if (address.includes(COMPRESSION, gap + 1)) {
			return false;
		}
		const head = countGroups(address.slice(0, gap), false);
		const tail = countGroups(address.slice(gap + COMPRESSION.length), true);
		return head >= 0 && tail >= 0 && head + tail < IPV6_GROUPS;
	}
	function countGroups(part, ipv4Tail) {
		if (part === '') {
			return 0;
		}
		const groups = part.split(':');
		const last = groups.length - 1;
		const hasIpv4 = ipv4Tail && isIpv4Address(groups[last]);
		const hexGroups = hasIpv4 ? groups.slice(0, last) : groups;
		const valid = hexGroups.every(group => {
			return group.length > 0 && group.length <= IPV6_GROUP_LENGTH && !group.includes('.');
		});
		return valid ? groups.length + (hasIpv4 ? 1 : 0) : -1;
	}
	function isIpv4Address(address) {
		const octets = address.split('.');
		return octets.length === IPV4_OCTETS && octets.every(octet => {
			return IPV4_OCTET.test(octet) && Number(octet) <= IPV4_OCTET_MAX;
		});
	}
	function isIpv6Char(ch) {
		return ch === COLON || ch === DOT || isHexDigit(ch);
	}
	function isHexDigit(ch) {
		return CharClass.isDigit(ch) || ch !== undefined && (ch >= 0x41 && ch <= 0x46 || ch >= 0x61 && ch <= 0x66);
	}
	function hasLetterOrDigit(host) {
		for (let i = 0; i < host.length; i++) {
			const ch = host.codePointAt(i);
			if (CharClass.isAsciiAlphaNumeric(ch) || CharClass.isUnicodeLetter(ch)) {
				return true;
			}
		}
		return false;
	}

	class MagnetHandler {
		#tailReader = new UrlTailReader();
		read(cursor, start) {
			const queryStart = cursor.getCurrentPosition();
			this.#tailReader.readQuery(cursor);
			if (cursor.getCurrentPosition() === queryStart) {
				return NONE;
			}
			return {
				kind: 'link',
				token: linkToken(cursor, start, 'url')
			};
		}
	}

	const COMMA = 0x2C;
	const QUESTION = 0x3F;
	const TO_FIELD_PATTERN = /[&?]to=([^#&]*)/i;
	class MailtoHandler {
		#emailReader;
		#tailReader = new UrlTailReader();
		constructor(hrefs, tlds = TldRegistry.default()) {
			this.#emailReader = new EmailReader(hrefs, tlds);
		}
		read(cursor, start) {
			if (cursor.peek() === QUESTION) {
				const queryStart = cursor.getCurrentPosition();
				this.#tailReader.readQuery(cursor);
				return this.#hasRecipient(cursor.slice(queryStart)) ? {
					kind: 'link',
					token: linkToken(cursor, start, 'email')
				} : ABSORBED;
			}
			if (!this.#emailReader.readAddress(cursor)) {
				return NONE;
			}
			this.#readMoreAddresses(cursor);
			this.#tailReader.readQuery(cursor);
			return {
				kind: 'link',
				token: linkToken(cursor, start, 'email')
			};
		}
		#hasRecipient(query) {
			const to = TO_FIELD_PATTERN.exec(query)?.[1];
			if (to === undefined) {
				return false;
			}
			let recipient = to;
			try {
				recipient = decodeURIComponent(recipient);
			} catch {
				return false;
			}
			const cursor = new ScanCursor(recipient);
			return this.#emailReader.readAddress(cursor) && (!cursor.hasNext() || cursor.peek() === COMMA);
		}
		#readMoreAddresses(cursor) {
			while (cursor.peek() === COMMA) {
				const mark = cursor.mark();
				cursor.moveNext();
				if (!this.#emailReader.readAddress(cursor)) {
					cursor.restore(mark);
					return;
				}
			}
		}
	}

	const MIN_PHONE_DIGITS = 3;
	const IDENTIFIER_EXTRA = new Set([...'._,:+@-'].map(char => char.codePointAt(0)));
	class MessengerHandler {
		#tailReader = new UrlTailReader();
		read(cursor, start) {
			if (!this.#readIdentifier(cursor)) {
				return NONE;
			}
			this.#tailReader.readQuery(cursor);
			return {
				kind: 'link',
				token: linkToken(cursor, start, 'url')
			};
		}
		#readIdentifier(cursor) {
			let end = cursor.getCurrentPosition();
			let hasLetter = false;
			let digits = 0;
			while (isIdentifierChar(cursor.peek())) {
				const ch = cursor.moveNext();
				if (!CharClass.isPunct(ch)) {
					end = cursor.getCurrentPosition();
				}
				hasLetter = hasLetter || CharClass.isAsciiAlphaNumeric(ch) && !CharClass.isDigit(ch);
				digits += CharClass.isDigit(ch) ? 1 : 0;
			}
			cursor.restore(end);
			return hasLetter || digits >= MIN_PHONE_DIGITS;
		}
	}
	function isIdentifierChar(ch) {
		return CharClass.isAsciiAlphaNumeric(ch) || IDENTIFIER_EXTRA.has(ch);
	}

	const PLUS = 0x2B;
	const OPENING_BRACKET = 0x28;
	const CLOSING_BRACKET = 0x29;
	const SEPARATORS = new Set([0x2D, 0x2E]);
	const MIN_DIGITS = 3;
	class PhoneHandler {
		read(cursor, start) {
			cursor.consume(PLUS);
			const ch = cursor.peek();
			if (!CharClass.isDigit(ch) && ch !== OPENING_BRACKET) {
				return NONE;
			}
			if (this.#readNumber(cursor) < MIN_DIGITS) {
				return NONE;
			}
			return {
				kind: 'link',
				token: linkToken(cursor, start, 'url')
			};
		}
		#readNumber(cursor) {
			let end = cursor.getCurrentPosition();
			let digits = 0;
			let openBrackets = 0;
			while (cursor.hasNext()) {
				const ch = cursor.peek();
				if (ch === CLOSING_BRACKET) {
					if (openBrackets === 0) {
						break;
					}
					openBrackets--;
				} else if (ch === OPENING_BRACKET) {
					openBrackets++;
				} else if (!CharClass.isDigit(ch) && !SEPARATORS.has(ch)) {
					break;
				}
				cursor.moveNext();
				if (CharClass.isDigit(ch)) {
					digits++;
				}
				if (CharClass.isDigit(ch) || ch === CLOSING_BRACKET) {
					end = cursor.getCurrentPosition();
				}
			}
			cursor.restore(end);
			return digits;
		}
	}

	class ProtocolRelativeHandler {
		#hrefs;
		#tlds;
		#hostReader = new HostReader();
		#tailReader = new UrlTailReader();
		constructor(hrefs, tlds = TldRegistry.default()) {
			this.#hrefs = hrefs;
			this.#tlds = tlds;
		}
		read(cursor, start) {
			if (this.#hostReader.readDomain(cursor, this.#tlds) === null) {
				return NONE;
			}
			this.#tailReader.readAll(cursor);
			return {
				kind: 'link',
				token: linkToken(cursor, start, 'url', value => this.#hrefs.protocolRelative(value))
			};
		}
	}

	const KNOWN_SCHEMES = {
		'http://': true,
		'https://': true,
		'ftp://': true,
		'//': true,
		'bitrix24://': true,
		'mailto:': true,
		'magnet:': true,
		'skype:': true,
		'callto:': true,
		'tel:': true
	};
	const SCHEME_NAMES = Object.keys(KNOWN_SCHEMES);
	class SchemeSet {
		#handlers = new Map();
		#tree = new ui_textParser.TokenTree({
			ignoreCase: true
		});
		constructor(handlers, enabled = [...SCHEME_NAMES]) {
			const allowed = new Set(enabled);
			SCHEME_NAMES.forEach(scheme => {
				if (!allowed.has(scheme)) {
					return;
				}
				this.#tree.addToken(scheme);
				const handler = handlers.get(scheme);
				if (handler) {
					this.#handlers.set(scheme, handler);
				}
			});
		}
		tree() {
			return this.#tree;
		}
		handlerFor(scheme) {
			return this.#handlers.get(scheme.toLowerCase()) ?? null;
		}
	}

	function createDefaultHandlers(hrefs) {
		const hierarchical = new HierarchicalHandler();
		const messenger = new MessengerHandler();
		const handlers = {
			'http://': hierarchical,
			'https://': hierarchical,
			'ftp://': hierarchical,
			'bitrix24://': hierarchical,
			'//': new ProtocolRelativeHandler(hrefs),
			'mailto:': new MailtoHandler(hrefs),
			'magnet:': new MagnetHandler(),
			'skype:': messenger,
			'callto:': messenger,
			'tel:': new PhoneHandler()
		};
		return new Map(SCHEME_NAMES.map(scheme => [scheme, handlers[scheme]]));
	}

	class TokenCollector {
		#text;
		#tokens = [];
		#position = 0;
		constructor(text) {
			this.#text = text;
		}
		addLink(token) {
			this.#addText(token.start);
			this.#tokens.push(token);
			this.#position = token.end;
		}
		finish() {
			this.#addText(this.#text.length);
			return this.#tokens;
		}
		#addText(end) {
			if (end <= this.#position) {
				return;
			}
			this.#tokens.push({
				type: 'text',
				value: this.#text.slice(this.#position, end),
				start: this.#position,
				end
			});
			this.#position = end;
		}
	}

	class LinkParser {
		#matchers;
		#schemeMatchers;
		constructor(options = {}) {
			const {
				protocols,
				defaultProtocol
			} = main_core.Type.isPlainObject(options) ? options : {};
			const hrefs = new HrefBuilder(defaultProtocol === 'http' ? 'http' : 'https');
			const schemes = new SchemeSet(createDefaultHandlers(hrefs), main_core.Type.isArray(protocols) ? protocols : undefined);
			const schemeMatcher = new SchemeMatcher(schemes);
			this.#matchers = [schemeMatcher, new BareLinkMatcher(hrefs)];
			this.#schemeMatchers = [schemeMatcher];
		}
		parse(text) {
			if (!main_core.Type.isStringFilled(text)) {
				return [];
			}
			const cursor = new ScanCursor(text);
			const collector = new TokenCollector(text);
			while (cursor.hasNext()) {
				const matchers = this.#matchersAt(cursor);
				if (matchers === null || !this.#matchAt(cursor, collector, matchers)) {
					cursor.consumeText();
				}
			}
			return collector.finish();
		}
		#matchersAt(cursor) {
			if (cursor.atWordBoundary()) {
				return this.#matchers;
			}
			return cursor.atSchemeBoundary() ? this.#schemeMatchers : null;
		}
		#matchAt(cursor, collector, matchers) {
			const start = cursor.startMatch();
			for (const matcher of matchers) {
				const outcome = matcher.match(cursor);
				const moved = cursor.getCurrentPosition() > start;
				if (outcome.kind === 'link' && moved) {
					collector.addLink(outcome.token);
					cursor.endLink();
					return true;
				}
				if (outcome.kind === 'absorbed' && moved) {
					cursor.absorb();
					return true;
				}
				cursor.restore(start);
			}
			return false;
		}
	}

	exports.LinkParser = LinkParser;

})(this.BX.UI.LinkParser = this.BX.UI.LinkParser || {}, BX, BX.UI.TextParser);
//# sourceMappingURL=link-parser.bundle.js.map
