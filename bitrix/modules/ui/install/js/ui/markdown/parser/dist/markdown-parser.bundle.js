/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
this.BX.UI.Markdown = this.BX.UI.Markdown || {};
(function (exports, main_core) {
	'use strict';

	const defaultLimits = {
		maxSourceLength: 1_000_000,
		maxNodes: 50000,
		maxDepth: 64
	};
	class LimitExceeded extends Error {
		code;
		limit;
		actual;
		constructor(code, limit, actual) {
			super(code);
			this.code = code;
			this.limit = limit;
			this.actual = actual;
		}
	}
	function mergeLimits(defaults, input = {}) {
		if (!main_core.Type.isPlainObject(input)) {
			throw new TypeError('limits must be an object');
		}
		const result = {
			...defaults
		};
		for (const key of Object.keys(defaults)) {
			const value = main_core.Type.isUndefined(input[key]) ? defaults[key] : input[key];
			if (!main_core.Type.isNumber(value) || !Number.isFinite(value)) {
				throw new TypeError(`${String(key)} must be a number`);
			}
			if (!main_core.Type.isInteger(value) || value < 1 || value > defaults[key]) {
				throw new RangeError(`${String(key)} is outside the allowed range`);
			}
			result[key] = value;
		}
		return result;
	}
	function readLimits(input = {}) {
		return mergeLimits(defaultLimits, input);
	}

	class NodeFactory {
		#limits;
		#count = 0;
		constructor(limits) {
			this.#limits = limits;
		}
		checkDepth(depth) {
			if (depth > this.#limits.maxDepth) {
				throw new LimitExceeded('depth', this.#limits.maxDepth, depth);
			}
		}
		#reserve() {
			if (this.#count === this.#limits.maxNodes) {
				throw new LimitExceeded('node-count', this.#limits.maxNodes, this.#count + 1);
			}
			this.#count++;
		}
		create(node, depth) {
			this.checkDepth(depth);
			this.#reserve();
			return node;
		}
		definition(node) {
			this.#reserve();
			return node;
		}
	}

	const namedEntities = {
		AElig: '\u00C6',
		AMP: '&',
		Aacute: '\u00C1',
		Abreve: '\u0102',
		Acirc: '\u00C2',
		Acy: '\u0410',
		Afr: '\uD835\uDD04',
		Agrave: '\u00C0',
		Alpha: '\u0391',
		Amacr: '\u0100',
		And: '\u2A53',
		Aogon: '\u0104',
		Aopf: '\uD835\uDD38',
		ApplyFunction: '\u2061',
		Aring: '\u00C5',
		Ascr: '\uD835\uDC9C',
		Assign: '\u2254',
		Atilde: '\u00C3',
		Auml: '\u00C4',
		Backslash: '\u2216',
		Barv: '\u2AE7',
		Barwed: '\u2306',
		Bcy: '\u0411',
		Because: '\u2235',
		Bernoullis: '\u212C',
		Beta: '\u0392',
		Bfr: '\uD835\uDD05',
		Bopf: '\uD835\uDD39',
		Breve: '\u02D8',
		Bscr: '\u212C',
		Bumpeq: '\u224E',
		CHcy: '\u0427',
		COPY: '\u00A9',
		Cacute: '\u0106',
		Cap: '\u22D2',
		CapitalDifferentialD: '\u2145',
		Cayleys: '\u212D',
		Ccaron: '\u010C',
		Ccedil: '\u00C7',
		Ccirc: '\u0108',
		Cconint: '\u2230',
		Cdot: '\u010A',
		Cedilla: '\u00B8',
		CenterDot: '\u00B7',
		Cfr: '\u212D',
		Chi: '\u03A7',
		CircleDot: '\u2299',
		CircleMinus: '\u2296',
		CirclePlus: '\u2295',
		CircleTimes: '\u2297',
		ClockwiseContourIntegral: '\u2232',
		CloseCurlyDoubleQuote: '\u201D',
		CloseCurlyQuote: '\u2019',
		Colon: '\u2237',
		Colone: '\u2A74',
		Congruent: '\u2261',
		Conint: '\u222F',
		ContourIntegral: '\u222E',
		Copf: '\u2102',
		Coproduct: '\u2210',
		CounterClockwiseContourIntegral: '\u2233',
		Cross: '\u2A2F',
		Cscr: '\uD835\uDC9E',
		Cup: '\u22D3',
		CupCap: '\u224D',
		DD: '\u2145',
		DDotrahd: '\u2911',
		DJcy: '\u0402',
		DScy: '\u0405',
		DZcy: '\u040F',
		Dagger: '\u2021',
		Darr: '\u21A1',
		Dashv: '\u2AE4',
		Dcaron: '\u010E',
		Dcy: '\u0414',
		Del: '\u2207',
		Delta: '\u0394',
		Dfr: '\uD835\uDD07',
		DiacriticalAcute: '\u00B4',
		DiacriticalDot: '\u02D9',
		DiacriticalDoubleAcute: '\u02DD',
		DiacriticalGrave: '`',
		DiacriticalTilde: '\u02DC',
		Diamond: '\u22C4',
		DifferentialD: '\u2146',
		Dopf: '\uD835\uDD3B',
		Dot: '\u00A8',
		DotDot: '\u20DC',
		DotEqual: '\u2250',
		DoubleContourIntegral: '\u222F',
		DoubleDot: '\u00A8',
		DoubleDownArrow: '\u21D3',
		DoubleLeftArrow: '\u21D0',
		DoubleLeftRightArrow: '\u21D4',
		DoubleLeftTee: '\u2AE4',
		DoubleLongLeftArrow: '\u27F8',
		DoubleLongLeftRightArrow: '\u27FA',
		DoubleLongRightArrow: '\u27F9',
		DoubleRightArrow: '\u21D2',
		DoubleRightTee: '\u22A8',
		DoubleUpArrow: '\u21D1',
		DoubleUpDownArrow: '\u21D5',
		DoubleVerticalBar: '\u2225',
		DownArrow: '\u2193',
		DownArrowBar: '\u2913',
		DownArrowUpArrow: '\u21F5',
		DownBreve: '\u0311',
		DownLeftRightVector: '\u2950',
		DownLeftTeeVector: '\u295E',
		DownLeftVector: '\u21BD',
		DownLeftVectorBar: '\u2956',
		DownRightTeeVector: '\u295F',
		DownRightVector: '\u21C1',
		DownRightVectorBar: '\u2957',
		DownTee: '\u22A4',
		DownTeeArrow: '\u21A7',
		Downarrow: '\u21D3',
		Dscr: '\uD835\uDC9F',
		Dstrok: '\u0110',
		ENG: '\u014A',
		ETH: '\u00D0',
		Eacute: '\u00C9',
		Ecaron: '\u011A',
		Ecirc: '\u00CA',
		Ecy: '\u042D',
		Edot: '\u0116',
		Efr: '\uD835\uDD08',
		Egrave: '\u00C8',
		Element: '\u2208',
		Emacr: '\u0112',
		EmptySmallSquare: '\u25FB',
		EmptyVerySmallSquare: '\u25AB',
		Eogon: '\u0118',
		Eopf: '\uD835\uDD3C',
		Epsilon: '\u0395',
		Equal: '\u2A75',
		EqualTilde: '\u2242',
		Equilibrium: '\u21CC',
		Escr: '\u2130',
		Esim: '\u2A73',
		Eta: '\u0397',
		Euml: '\u00CB',
		Exists: '\u2203',
		ExponentialE: '\u2147',
		Fcy: '\u0424',
		Ffr: '\uD835\uDD09',
		FilledSmallSquare: '\u25FC',
		FilledVerySmallSquare: '\u25AA',
		Fopf: '\uD835\uDD3D',
		ForAll: '\u2200',
		Fouriertrf: '\u2131',
		Fscr: '\u2131',
		GJcy: '\u0403',
		GT: '>',
		Gamma: '\u0393',
		Gammad: '\u03DC',
		Gbreve: '\u011E',
		Gcedil: '\u0122',
		Gcirc: '\u011C',
		Gcy: '\u0413',
		Gdot: '\u0120',
		Gfr: '\uD835\uDD0A',
		Gg: '\u22D9',
		Gopf: '\uD835\uDD3E',
		GreaterEqual: '\u2265',
		GreaterEqualLess: '\u22DB',
		GreaterFullEqual: '\u2267',
		GreaterGreater: '\u2AA2',
		GreaterLess: '\u2277',
		GreaterSlantEqual: '\u2A7E',
		GreaterTilde: '\u2273',
		Gscr: '\uD835\uDCA2',
		Gt: '\u226B',
		HARDcy: '\u042A',
		Hacek: '\u02C7',
		Hat: '^',
		Hcirc: '\u0124',
		Hfr: '\u210C',
		HilbertSpace: '\u210B',
		Hopf: '\u210D',
		HorizontalLine: '\u2500',
		Hscr: '\u210B',
		Hstrok: '\u0126',
		HumpDownHump: '\u224E',
		HumpEqual: '\u224F',
		IEcy: '\u0415',
		IJlig: '\u0132',
		IOcy: '\u0401',
		Iacute: '\u00CD',
		Icirc: '\u00CE',
		Icy: '\u0418',
		Idot: '\u0130',
		Ifr: '\u2111',
		Igrave: '\u00CC',
		Im: '\u2111',
		Imacr: '\u012A',
		ImaginaryI: '\u2148',
		Implies: '\u21D2',
		Int: '\u222C',
		Integral: '\u222B',
		Intersection: '\u22C2',
		InvisibleComma: '\u2063',
		InvisibleTimes: '\u2062',
		Iogon: '\u012E',
		Iopf: '\uD835\uDD40',
		Iota: '\u0399',
		Iscr: '\u2110',
		Itilde: '\u0128',
		Iukcy: '\u0406',
		Iuml: '\u00CF',
		Jcirc: '\u0134',
		Jcy: '\u0419',
		Jfr: '\uD835\uDD0D',
		Jopf: '\uD835\uDD41',
		Jscr: '\uD835\uDCA5',
		Jsercy: '\u0408',
		Jukcy: '\u0404',
		KHcy: '\u0425',
		KJcy: '\u040C',
		Kappa: '\u039A',
		Kcedil: '\u0136',
		Kcy: '\u041A',
		Kfr: '\uD835\uDD0E',
		Kopf: '\uD835\uDD42',
		Kscr: '\uD835\uDCA6',
		LJcy: '\u0409',
		LT: '<',
		Lacute: '\u0139',
		Lambda: '\u039B',
		Lang: '\u27EA',
		Laplacetrf: '\u2112',
		Larr: '\u219E',
		Lcaron: '\u013D',
		Lcedil: '\u013B',
		Lcy: '\u041B',
		LeftAngleBracket: '\u27E8',
		LeftArrow: '\u2190',
		LeftArrowBar: '\u21E4',
		LeftArrowRightArrow: '\u21C6',
		LeftCeiling: '\u2308',
		LeftDoubleBracket: '\u27E6',
		LeftDownTeeVector: '\u2961',
		LeftDownVector: '\u21C3',
		LeftDownVectorBar: '\u2959',
		LeftFloor: '\u230A',
		LeftRightArrow: '\u2194',
		LeftRightVector: '\u294E',
		LeftTee: '\u22A3',
		LeftTeeArrow: '\u21A4',
		LeftTeeVector: '\u295A',
		LeftTriangle: '\u22B2',
		LeftTriangleBar: '\u29CF',
		LeftTriangleEqual: '\u22B4',
		LeftUpDownVector: '\u2951',
		LeftUpTeeVector: '\u2960',
		LeftUpVector: '\u21BF',
		LeftUpVectorBar: '\u2958',
		LeftVector: '\u21BC',
		LeftVectorBar: '\u2952',
		Leftarrow: '\u21D0',
		Leftrightarrow: '\u21D4',
		LessEqualGreater: '\u22DA',
		LessFullEqual: '\u2266',
		LessGreater: '\u2276',
		LessLess: '\u2AA1',
		LessSlantEqual: '\u2A7D',
		LessTilde: '\u2272',
		Lfr: '\uD835\uDD0F',
		Ll: '\u22D8',
		Lleftarrow: '\u21DA',
		Lmidot: '\u013F',
		LongLeftArrow: '\u27F5',
		LongLeftRightArrow: '\u27F7',
		LongRightArrow: '\u27F6',
		Longleftarrow: '\u27F8',
		Longleftrightarrow: '\u27FA',
		Longrightarrow: '\u27F9',
		Lopf: '\uD835\uDD43',
		LowerLeftArrow: '\u2199',
		LowerRightArrow: '\u2198',
		Lscr: '\u2112',
		Lsh: '\u21B0',
		Lstrok: '\u0141',
		Lt: '\u226A',
		Map: '\u2905',
		Mcy: '\u041C',
		MediumSpace: '\u205F',
		Mellintrf: '\u2133',
		Mfr: '\uD835\uDD10',
		MinusPlus: '\u2213',
		Mopf: '\uD835\uDD44',
		Mscr: '\u2133',
		Mu: '\u039C',
		NJcy: '\u040A',
		Nacute: '\u0143',
		Ncaron: '\u0147',
		Ncedil: '\u0145',
		Ncy: '\u041D',
		NegativeMediumSpace: '\u200B',
		NegativeThickSpace: '\u200B',
		NegativeThinSpace: '\u200B',
		NegativeVeryThinSpace: '\u200B',
		NestedGreaterGreater: '\u226B',
		NestedLessLess: '\u226A',
		NewLine: '\n',
		Nfr: '\uD835\uDD11',
		NoBreak: '\u2060',
		NonBreakingSpace: '\u00A0',
		Nopf: '\u2115',
		Not: '\u2AEC',
		NotCongruent: '\u2262',
		NotCupCap: '\u226D',
		NotDoubleVerticalBar: '\u2226',
		NotElement: '\u2209',
		NotEqual: '\u2260',
		NotEqualTilde: '\u2242\u0338',
		NotExists: '\u2204',
		NotGreater: '\u226F',
		NotGreaterEqual: '\u2271',
		NotGreaterFullEqual: '\u2267\u0338',
		NotGreaterGreater: '\u226B\u0338',
		NotGreaterLess: '\u2279',
		NotGreaterSlantEqual: '\u2A7E\u0338',
		NotGreaterTilde: '\u2275',
		NotHumpDownHump: '\u224E\u0338',
		NotHumpEqual: '\u224F\u0338',
		NotLeftTriangle: '\u22EA',
		NotLeftTriangleBar: '\u29CF\u0338',
		NotLeftTriangleEqual: '\u22EC',
		NotLess: '\u226E',
		NotLessEqual: '\u2270',
		NotLessGreater: '\u2278',
		NotLessLess: '\u226A\u0338',
		NotLessSlantEqual: '\u2A7D\u0338',
		NotLessTilde: '\u2274',
		NotNestedGreaterGreater: '\u2AA2\u0338',
		NotNestedLessLess: '\u2AA1\u0338',
		NotPrecedes: '\u2280',
		NotPrecedesEqual: '\u2AAF\u0338',
		NotPrecedesSlantEqual: '\u22E0',
		NotReverseElement: '\u220C',
		NotRightTriangle: '\u22EB',
		NotRightTriangleBar: '\u29D0\u0338',
		NotRightTriangleEqual: '\u22ED',
		NotSquareSubset: '\u228F\u0338',
		NotSquareSubsetEqual: '\u22E2',
		NotSquareSuperset: '\u2290\u0338',
		NotSquareSupersetEqual: '\u22E3',
		NotSubset: '\u2282\u20D2',
		NotSubsetEqual: '\u2288',
		NotSucceeds: '\u2281',
		NotSucceedsEqual: '\u2AB0\u0338',
		NotSucceedsSlantEqual: '\u22E1',
		NotSucceedsTilde: '\u227F\u0338',
		NotSuperset: '\u2283\u20D2',
		NotSupersetEqual: '\u2289',
		NotTilde: '\u2241',
		NotTildeEqual: '\u2244',
		NotTildeFullEqual: '\u2247',
		NotTildeTilde: '\u2249',
		NotVerticalBar: '\u2224',
		Nscr: '\uD835\uDCA9',
		Ntilde: '\u00D1',
		Nu: '\u039D',
		OElig: '\u0152',
		Oacute: '\u00D3',
		Ocirc: '\u00D4',
		Ocy: '\u041E',
		Odblac: '\u0150',
		Ofr: '\uD835\uDD12',
		Ograve: '\u00D2',
		Omacr: '\u014C',
		Omega: '\u03A9',
		Omicron: '\u039F',
		Oopf: '\uD835\uDD46',
		OpenCurlyDoubleQuote: '\u201C',
		OpenCurlyQuote: '\u2018',
		Or: '\u2A54',
		Oscr: '\uD835\uDCAA',
		Oslash: '\u00D8',
		Otilde: '\u00D5',
		Otimes: '\u2A37',
		Ouml: '\u00D6',
		OverBar: '\u203E',
		OverBrace: '\u23DE',
		OverBracket: '\u23B4',
		OverParenthesis: '\u23DC',
		PartialD: '\u2202',
		Pcy: '\u041F',
		Pfr: '\uD835\uDD13',
		Phi: '\u03A6',
		Pi: '\u03A0',
		PlusMinus: '\u00B1',
		Poincareplane: '\u210C',
		Popf: '\u2119',
		Pr: '\u2ABB',
		Precedes: '\u227A',
		PrecedesEqual: '\u2AAF',
		PrecedesSlantEqual: '\u227C',
		PrecedesTilde: '\u227E',
		Prime: '\u2033',
		Product: '\u220F',
		Proportion: '\u2237',
		Proportional: '\u221D',
		Pscr: '\uD835\uDCAB',
		Psi: '\u03A8',
		QUOT: '"',
		Qfr: '\uD835\uDD14',
		Qopf: '\u211A',
		Qscr: '\uD835\uDCAC',
		RBarr: '\u2910',
		REG: '\u00AE',
		Racute: '\u0154',
		Rang: '\u27EB',
		Rarr: '\u21A0',
		Rarrtl: '\u2916',
		Rcaron: '\u0158',
		Rcedil: '\u0156',
		Rcy: '\u0420',
		Re: '\u211C',
		ReverseElement: '\u220B',
		ReverseEquilibrium: '\u21CB',
		ReverseUpEquilibrium: '\u296F',
		Rfr: '\u211C',
		Rho: '\u03A1',
		RightAngleBracket: '\u27E9',
		RightArrow: '\u2192',
		RightArrowBar: '\u21E5',
		RightArrowLeftArrow: '\u21C4',
		RightCeiling: '\u2309',
		RightDoubleBracket: '\u27E7',
		RightDownTeeVector: '\u295D',
		RightDownVector: '\u21C2',
		RightDownVectorBar: '\u2955',
		RightFloor: '\u230B',
		RightTee: '\u22A2',
		RightTeeArrow: '\u21A6',
		RightTeeVector: '\u295B',
		RightTriangle: '\u22B3',
		RightTriangleBar: '\u29D0',
		RightTriangleEqual: '\u22B5',
		RightUpDownVector: '\u294F',
		RightUpTeeVector: '\u295C',
		RightUpVector: '\u21BE',
		RightUpVectorBar: '\u2954',
		RightVector: '\u21C0',
		RightVectorBar: '\u2953',
		Rightarrow: '\u21D2',
		Ropf: '\u211D',
		RoundImplies: '\u2970',
		Rrightarrow: '\u21DB',
		Rscr: '\u211B',
		Rsh: '\u21B1',
		RuleDelayed: '\u29F4',
		SHCHcy: '\u0429',
		SHcy: '\u0428',
		SOFTcy: '\u042C',
		Sacute: '\u015A',
		Sc: '\u2ABC',
		Scaron: '\u0160',
		Scedil: '\u015E',
		Scirc: '\u015C',
		Scy: '\u0421',
		Sfr: '\uD835\uDD16',
		ShortDownArrow: '\u2193',
		ShortLeftArrow: '\u2190',
		ShortRightArrow: '\u2192',
		ShortUpArrow: '\u2191',
		Sigma: '\u03A3',
		SmallCircle: '\u2218',
		Sopf: '\uD835\uDD4A',
		Sqrt: '\u221A',
		Square: '\u25A1',
		SquareIntersection: '\u2293',
		SquareSubset: '\u228F',
		SquareSubsetEqual: '\u2291',
		SquareSuperset: '\u2290',
		SquareSupersetEqual: '\u2292',
		SquareUnion: '\u2294',
		Sscr: '\uD835\uDCAE',
		Star: '\u22C6',
		Sub: '\u22D0',
		Subset: '\u22D0',
		SubsetEqual: '\u2286',
		Succeeds: '\u227B',
		SucceedsEqual: '\u2AB0',
		SucceedsSlantEqual: '\u227D',
		SucceedsTilde: '\u227F',
		SuchThat: '\u220B',
		Sum: '\u2211',
		Sup: '\u22D1',
		Superset: '\u2283',
		SupersetEqual: '\u2287',
		Supset: '\u22D1',
		THORN: '\u00DE',
		TRADE: '\u2122',
		TSHcy: '\u040B',
		TScy: '\u0426',
		Tab: '\t',
		Tau: '\u03A4',
		Tcaron: '\u0164',
		Tcedil: '\u0162',
		Tcy: '\u0422',
		Tfr: '\uD835\uDD17',
		Therefore: '\u2234',
		Theta: '\u0398',
		ThickSpace: '\u205F\u200A',
		ThinSpace: '\u2009',
		Tilde: '\u223C',
		TildeEqual: '\u2243',
		TildeFullEqual: '\u2245',
		TildeTilde: '\u2248',
		Topf: '\uD835\uDD4B',
		TripleDot: '\u20DB',
		Tscr: '\uD835\uDCAF',
		Tstrok: '\u0166',
		Uacute: '\u00DA',
		Uarr: '\u219F',
		Uarrocir: '\u2949',
		Ubrcy: '\u040E',
		Ubreve: '\u016C',
		Ucirc: '\u00DB',
		Ucy: '\u0423',
		Udblac: '\u0170',
		Ufr: '\uD835\uDD18',
		Ugrave: '\u00D9',
		Umacr: '\u016A',
		UnderBar: '_',
		UnderBrace: '\u23DF',
		UnderBracket: '\u23B5',
		UnderParenthesis: '\u23DD',
		Union: '\u22C3',
		UnionPlus: '\u228E',
		Uogon: '\u0172',
		Uopf: '\uD835\uDD4C',
		UpArrow: '\u2191',
		UpArrowBar: '\u2912',
		UpArrowDownArrow: '\u21C5',
		UpDownArrow: '\u2195',
		UpEquilibrium: '\u296E',
		UpTee: '\u22A5',
		UpTeeArrow: '\u21A5',
		Uparrow: '\u21D1',
		Updownarrow: '\u21D5',
		UpperLeftArrow: '\u2196',
		UpperRightArrow: '\u2197',
		Upsi: '\u03D2',
		Upsilon: '\u03A5',
		Uring: '\u016E',
		Uscr: '\uD835\uDCB0',
		Utilde: '\u0168',
		Uuml: '\u00DC',
		VDash: '\u22AB',
		Vbar: '\u2AEB',
		Vcy: '\u0412',
		Vdash: '\u22A9',
		Vdashl: '\u2AE6',
		Vee: '\u22C1',
		Verbar: '\u2016',
		Vert: '\u2016',
		VerticalBar: '\u2223',
		VerticalLine: '|',
		VerticalSeparator: '\u2758',
		VerticalTilde: '\u2240',
		VeryThinSpace: '\u200A',
		Vfr: '\uD835\uDD19',
		Vopf: '\uD835\uDD4D',
		Vscr: '\uD835\uDCB1',
		Vvdash: '\u22AA',
		Wcirc: '\u0174',
		Wedge: '\u22C0',
		Wfr: '\uD835\uDD1A',
		Wopf: '\uD835\uDD4E',
		Wscr: '\uD835\uDCB2',
		Xfr: '\uD835\uDD1B',
		Xi: '\u039E',
		Xopf: '\uD835\uDD4F',
		Xscr: '\uD835\uDCB3',
		YAcy: '\u042F',
		YIcy: '\u0407',
		YUcy: '\u042E',
		Yacute: '\u00DD',
		Ycirc: '\u0176',
		Ycy: '\u042B',
		Yfr: '\uD835\uDD1C',
		Yopf: '\uD835\uDD50',
		Yscr: '\uD835\uDCB4',
		Yuml: '\u0178',
		ZHcy: '\u0416',
		Zacute: '\u0179',
		Zcaron: '\u017D',
		Zcy: '\u0417',
		Zdot: '\u017B',
		ZeroWidthSpace: '\u200B',
		Zeta: '\u0396',
		Zfr: '\u2128',
		Zopf: '\u2124',
		Zscr: '\uD835\uDCB5',
		aacute: '\u00E1',
		abreve: '\u0103',
		ac: '\u223E',
		acE: '\u223E\u0333',
		acd: '\u223F',
		acirc: '\u00E2',
		acute: '\u00B4',
		acy: '\u0430',
		aelig: '\u00E6',
		af: '\u2061',
		afr: '\uD835\uDD1E',
		agrave: '\u00E0',
		alefsym: '\u2135',
		aleph: '\u2135',
		alpha: '\u03B1',
		amacr: '\u0101',
		amalg: '\u2A3F',
		amp: '&',
		and: '\u2227',
		andand: '\u2A55',
		andd: '\u2A5C',
		andslope: '\u2A58',
		andv: '\u2A5A',
		ang: '\u2220',
		ange: '\u29A4',
		angle: '\u2220',
		angmsd: '\u2221',
		angmsdaa: '\u29A8',
		angmsdab: '\u29A9',
		angmsdac: '\u29AA',
		angmsdad: '\u29AB',
		angmsdae: '\u29AC',
		angmsdaf: '\u29AD',
		angmsdag: '\u29AE',
		angmsdah: '\u29AF',
		angrt: '\u221F',
		angrtvb: '\u22BE',
		angrtvbd: '\u299D',
		angsph: '\u2222',
		angst: '\u00C5',
		angzarr: '\u237C',
		aogon: '\u0105',
		aopf: '\uD835\uDD52',
		ap: '\u2248',
		apE: '\u2A70',
		apacir: '\u2A6F',
		ape: '\u224A',
		apid: '\u224B',
		apos: "'",
		approx: '\u2248',
		approxeq: '\u224A',
		aring: '\u00E5',
		ascr: '\uD835\uDCB6',
		ast: '*',
		asymp: '\u2248',
		asympeq: '\u224D',
		atilde: '\u00E3',
		auml: '\u00E4',
		awconint: '\u2233',
		awint: '\u2A11',
		bNot: '\u2AED',
		backcong: '\u224C',
		backepsilon: '\u03F6',
		backprime: '\u2035',
		backsim: '\u223D',
		backsimeq: '\u22CD',
		barvee: '\u22BD',
		barwed: '\u2305',
		barwedge: '\u2305',
		bbrk: '\u23B5',
		bbrktbrk: '\u23B6',
		bcong: '\u224C',
		bcy: '\u0431',
		bdquo: '\u201E',
		becaus: '\u2235',
		because: '\u2235',
		bemptyv: '\u29B0',
		bepsi: '\u03F6',
		bernou: '\u212C',
		beta: '\u03B2',
		beth: '\u2136',
		between: '\u226C',
		bfr: '\uD835\uDD1F',
		bigcap: '\u22C2',
		bigcirc: '\u25EF',
		bigcup: '\u22C3',
		bigodot: '\u2A00',
		bigoplus: '\u2A01',
		bigotimes: '\u2A02',
		bigsqcup: '\u2A06',
		bigstar: '\u2605',
		bigtriangledown: '\u25BD',
		bigtriangleup: '\u25B3',
		biguplus: '\u2A04',
		bigvee: '\u22C1',
		bigwedge: '\u22C0',
		bkarow: '\u290D',
		blacklozenge: '\u29EB',
		blacksquare: '\u25AA',
		blacktriangle: '\u25B4',
		blacktriangledown: '\u25BE',
		blacktriangleleft: '\u25C2',
		blacktriangleright: '\u25B8',
		blank: '\u2423',
		blk12: '\u2592',
		blk14: '\u2591',
		blk34: '\u2593',
		block: '\u2588',
		bne: '=\u20E5',
		bnequiv: '\u2261\u20E5',
		bnot: '\u2310',
		bopf: '\uD835\uDD53',
		bot: '\u22A5',
		bottom: '\u22A5',
		bowtie: '\u22C8',
		boxDL: '\u2557',
		boxDR: '\u2554',
		boxDl: '\u2556',
		boxDr: '\u2553',
		boxH: '\u2550',
		boxHD: '\u2566',
		boxHU: '\u2569',
		boxHd: '\u2564',
		boxHu: '\u2567',
		boxUL: '\u255D',
		boxUR: '\u255A',
		boxUl: '\u255C',
		boxUr: '\u2559',
		boxV: '\u2551',
		boxVH: '\u256C',
		boxVL: '\u2563',
		boxVR: '\u2560',
		boxVh: '\u256B',
		boxVl: '\u2562',
		boxVr: '\u255F',
		boxbox: '\u29C9',
		boxdL: '\u2555',
		boxdR: '\u2552',
		boxdl: '\u2510',
		boxdr: '\u250C',
		boxh: '\u2500',
		boxhD: '\u2565',
		boxhU: '\u2568',
		boxhd: '\u252C',
		boxhu: '\u2534',
		boxminus: '\u229F',
		boxplus: '\u229E',
		boxtimes: '\u22A0',
		boxuL: '\u255B',
		boxuR: '\u2558',
		boxul: '\u2518',
		boxur: '\u2514',
		boxv: '\u2502',
		boxvH: '\u256A',
		boxvL: '\u2561',
		boxvR: '\u255E',
		boxvh: '\u253C',
		boxvl: '\u2524',
		boxvr: '\u251C',
		bprime: '\u2035',
		breve: '\u02D8',
		brvbar: '\u00A6',
		bscr: '\uD835\uDCB7',
		bsemi: '\u204F',
		bsim: '\u223D',
		bsime: '\u22CD',
		bsol: '\\',
		bsolb: '\u29C5',
		bsolhsub: '\u27C8',
		bull: '\u2022',
		bullet: '\u2022',
		bump: '\u224E',
		bumpE: '\u2AAE',
		bumpe: '\u224F',
		bumpeq: '\u224F',
		cacute: '\u0107',
		cap: '\u2229',
		capand: '\u2A44',
		capbrcup: '\u2A49',
		capcap: '\u2A4B',
		capcup: '\u2A47',
		capdot: '\u2A40',
		caps: '\u2229\uFE00',
		caret: '\u2041',
		caron: '\u02C7',
		ccaps: '\u2A4D',
		ccaron: '\u010D',
		ccedil: '\u00E7',
		ccirc: '\u0109',
		ccups: '\u2A4C',
		ccupssm: '\u2A50',
		cdot: '\u010B',
		cedil: '\u00B8',
		cemptyv: '\u29B2',
		cent: '\u00A2',
		centerdot: '\u00B7',
		cfr: '\uD835\uDD20',
		chcy: '\u0447',
		check: '\u2713',
		checkmark: '\u2713',
		chi: '\u03C7',
		cir: '\u25CB',
		cirE: '\u29C3',
		circ: '\u02C6',
		circeq: '\u2257',
		circlearrowleft: '\u21BA',
		circlearrowright: '\u21BB',
		circledR: '\u00AE',
		circledS: '\u24C8',
		circledast: '\u229B',
		circledcirc: '\u229A',
		circleddash: '\u229D',
		cire: '\u2257',
		cirfnint: '\u2A10',
		cirmid: '\u2AEF',
		cirscir: '\u29C2',
		clubs: '\u2663',
		clubsuit: '\u2663',
		colon: ':',
		colone: '\u2254',
		coloneq: '\u2254',
		comma: ',',
		commat: '@',
		comp: '\u2201',
		compfn: '\u2218',
		complement: '\u2201',
		complexes: '\u2102',
		cong: '\u2245',
		congdot: '\u2A6D',
		conint: '\u222E',
		copf: '\uD835\uDD54',
		coprod: '\u2210',
		copy: '\u00A9',
		copysr: '\u2117',
		crarr: '\u21B5',
		cross: '\u2717',
		cscr: '\uD835\uDCB8',
		csub: '\u2ACF',
		csube: '\u2AD1',
		csup: '\u2AD0',
		csupe: '\u2AD2',
		ctdot: '\u22EF',
		cudarrl: '\u2938',
		cudarrr: '\u2935',
		cuepr: '\u22DE',
		cuesc: '\u22DF',
		cularr: '\u21B6',
		cularrp: '\u293D',
		cup: '\u222A',
		cupbrcap: '\u2A48',
		cupcap: '\u2A46',
		cupcup: '\u2A4A',
		cupdot: '\u228D',
		cupor: '\u2A45',
		cups: '\u222A\uFE00',
		curarr: '\u21B7',
		curarrm: '\u293C',
		curlyeqprec: '\u22DE',
		curlyeqsucc: '\u22DF',
		curlyvee: '\u22CE',
		curlywedge: '\u22CF',
		curren: '\u00A4',
		curvearrowleft: '\u21B6',
		curvearrowright: '\u21B7',
		cuvee: '\u22CE',
		cuwed: '\u22CF',
		cwconint: '\u2232',
		cwint: '\u2231',
		cylcty: '\u232D',
		dArr: '\u21D3',
		dHar: '\u2965',
		dagger: '\u2020',
		daleth: '\u2138',
		darr: '\u2193',
		dash: '\u2010',
		dashv: '\u22A3',
		dbkarow: '\u290F',
		dblac: '\u02DD',
		dcaron: '\u010F',
		dcy: '\u0434',
		dd: '\u2146',
		ddagger: '\u2021',
		ddarr: '\u21CA',
		ddotseq: '\u2A77',
		deg: '\u00B0',
		delta: '\u03B4',
		demptyv: '\u29B1',
		dfisht: '\u297F',
		dfr: '\uD835\uDD21',
		dharl: '\u21C3',
		dharr: '\u21C2',
		diam: '\u22C4',
		diamond: '\u22C4',
		diamondsuit: '\u2666',
		diams: '\u2666',
		die: '\u00A8',
		digamma: '\u03DD',
		disin: '\u22F2',
		div: '\u00F7',
		divide: '\u00F7',
		divideontimes: '\u22C7',
		divonx: '\u22C7',
		djcy: '\u0452',
		dlcorn: '\u231E',
		dlcrop: '\u230D',
		dollar: '$',
		dopf: '\uD835\uDD55',
		dot: '\u02D9',
		doteq: '\u2250',
		doteqdot: '\u2251',
		dotminus: '\u2238',
		dotplus: '\u2214',
		dotsquare: '\u22A1',
		doublebarwedge: '\u2306',
		downarrow: '\u2193',
		downdownarrows: '\u21CA',
		downharpoonleft: '\u21C3',
		downharpoonright: '\u21C2',
		drbkarow: '\u2910',
		drcorn: '\u231F',
		drcrop: '\u230C',
		dscr: '\uD835\uDCB9',
		dscy: '\u0455',
		dsol: '\u29F6',
		dstrok: '\u0111',
		dtdot: '\u22F1',
		dtri: '\u25BF',
		dtrif: '\u25BE',
		duarr: '\u21F5',
		duhar: '\u296F',
		dwangle: '\u29A6',
		dzcy: '\u045F',
		dzigrarr: '\u27FF',
		eDDot: '\u2A77',
		eDot: '\u2251',
		eacute: '\u00E9',
		easter: '\u2A6E',
		ecaron: '\u011B',
		ecir: '\u2256',
		ecirc: '\u00EA',
		ecolon: '\u2255',
		ecy: '\u044D',
		edot: '\u0117',
		ee: '\u2147',
		efDot: '\u2252',
		efr: '\uD835\uDD22',
		eg: '\u2A9A',
		egrave: '\u00E8',
		egs: '\u2A96',
		egsdot: '\u2A98',
		el: '\u2A99',
		elinters: '\u23E7',
		ell: '\u2113',
		els: '\u2A95',
		elsdot: '\u2A97',
		emacr: '\u0113',
		empty: '\u2205',
		emptyset: '\u2205',
		emptyv: '\u2205',
		emsp13: '\u2004',
		emsp14: '\u2005',
		emsp: '\u2003',
		eng: '\u014B',
		ensp: '\u2002',
		eogon: '\u0119',
		eopf: '\uD835\uDD56',
		epar: '\u22D5',
		eparsl: '\u29E3',
		eplus: '\u2A71',
		epsi: '\u03B5',
		epsilon: '\u03B5',
		epsiv: '\u03F5',
		eqcirc: '\u2256',
		eqcolon: '\u2255',
		eqsim: '\u2242',
		eqslantgtr: '\u2A96',
		eqslantless: '\u2A95',
		equals: '=',
		equest: '\u225F',
		equiv: '\u2261',
		equivDD: '\u2A78',
		eqvparsl: '\u29E5',
		erDot: '\u2253',
		erarr: '\u2971',
		escr: '\u212F',
		esdot: '\u2250',
		esim: '\u2242',
		eta: '\u03B7',
		eth: '\u00F0',
		euml: '\u00EB',
		euro: '\u20AC',
		excl: '!',
		exist: '\u2203',
		expectation: '\u2130',
		exponentiale: '\u2147',
		fallingdotseq: '\u2252',
		fcy: '\u0444',
		female: '\u2640',
		ffilig: '\uFB03',
		fflig: '\uFB00',
		ffllig: '\uFB04',
		ffr: '\uD835\uDD23',
		filig: '\uFB01',
		fjlig: 'fj',
		flat: '\u266D',
		fllig: '\uFB02',
		fltns: '\u25B1',
		fnof: '\u0192',
		fopf: '\uD835\uDD57',
		forall: '\u2200',
		fork: '\u22D4',
		forkv: '\u2AD9',
		fpartint: '\u2A0D',
		frac12: '\u00BD',
		frac13: '\u2153',
		frac14: '\u00BC',
		frac15: '\u2155',
		frac16: '\u2159',
		frac18: '\u215B',
		frac23: '\u2154',
		frac25: '\u2156',
		frac34: '\u00BE',
		frac35: '\u2157',
		frac38: '\u215C',
		frac45: '\u2158',
		frac56: '\u215A',
		frac58: '\u215D',
		frac78: '\u215E',
		frasl: '\u2044',
		frown: '\u2322',
		fscr: '\uD835\uDCBB',
		gE: '\u2267',
		gEl: '\u2A8C',
		gacute: '\u01F5',
		gamma: '\u03B3',
		gammad: '\u03DD',
		gap: '\u2A86',
		gbreve: '\u011F',
		gcirc: '\u011D',
		gcy: '\u0433',
		gdot: '\u0121',
		ge: '\u2265',
		gel: '\u22DB',
		geq: '\u2265',
		geqq: '\u2267',
		geqslant: '\u2A7E',
		ges: '\u2A7E',
		gescc: '\u2AA9',
		gesdot: '\u2A80',
		gesdoto: '\u2A82',
		gesdotol: '\u2A84',
		gesl: '\u22DB\uFE00',
		gesles: '\u2A94',
		gfr: '\uD835\uDD24',
		gg: '\u226B',
		ggg: '\u22D9',
		gimel: '\u2137',
		gjcy: '\u0453',
		gl: '\u2277',
		glE: '\u2A92',
		gla: '\u2AA5',
		glj: '\u2AA4',
		gnE: '\u2269',
		gnap: '\u2A8A',
		gnapprox: '\u2A8A',
		gne: '\u2A88',
		gneq: '\u2A88',
		gneqq: '\u2269',
		gnsim: '\u22E7',
		gopf: '\uD835\uDD58',
		grave: '`',
		gscr: '\u210A',
		gsim: '\u2273',
		gsime: '\u2A8E',
		gsiml: '\u2A90',
		gt: '>',
		gtcc: '\u2AA7',
		gtcir: '\u2A7A',
		gtdot: '\u22D7',
		gtlPar: '\u2995',
		gtquest: '\u2A7C',
		gtrapprox: '\u2A86',
		gtrarr: '\u2978',
		gtrdot: '\u22D7',
		gtreqless: '\u22DB',
		gtreqqless: '\u2A8C',
		gtrless: '\u2277',
		gtrsim: '\u2273',
		gvertneqq: '\u2269\uFE00',
		gvnE: '\u2269\uFE00',
		hArr: '\u21D4',
		hairsp: '\u200A',
		half: '\u00BD',
		hamilt: '\u210B',
		hardcy: '\u044A',
		harr: '\u2194',
		harrcir: '\u2948',
		harrw: '\u21AD',
		hbar: '\u210F',
		hcirc: '\u0125',
		hearts: '\u2665',
		heartsuit: '\u2665',
		hellip: '\u2026',
		hercon: '\u22B9',
		hfr: '\uD835\uDD25',
		hksearow: '\u2925',
		hkswarow: '\u2926',
		hoarr: '\u21FF',
		homtht: '\u223B',
		hookleftarrow: '\u21A9',
		hookrightarrow: '\u21AA',
		hopf: '\uD835\uDD59',
		horbar: '\u2015',
		hscr: '\uD835\uDCBD',
		hslash: '\u210F',
		hstrok: '\u0127',
		hybull: '\u2043',
		hyphen: '\u2010',
		iacute: '\u00ED',
		ic: '\u2063',
		icirc: '\u00EE',
		icy: '\u0438',
		iecy: '\u0435',
		iexcl: '\u00A1',
		iff: '\u21D4',
		ifr: '\uD835\uDD26',
		igrave: '\u00EC',
		ii: '\u2148',
		iiiint: '\u2A0C',
		iiint: '\u222D',
		iinfin: '\u29DC',
		iiota: '\u2129',
		ijlig: '\u0133',
		imacr: '\u012B',
		image: '\u2111',
		imagline: '\u2110',
		imagpart: '\u2111',
		imath: '\u0131',
		imof: '\u22B7',
		imped: '\u01B5',
		in: '\u2208',
		incare: '\u2105',
		infin: '\u221E',
		infintie: '\u29DD',
		inodot: '\u0131',
		int: '\u222B',
		intcal: '\u22BA',
		integers: '\u2124',
		intercal: '\u22BA',
		intlarhk: '\u2A17',
		intprod: '\u2A3C',
		iocy: '\u0451',
		iogon: '\u012F',
		iopf: '\uD835\uDD5A',
		iota: '\u03B9',
		iprod: '\u2A3C',
		iquest: '\u00BF',
		iscr: '\uD835\uDCBE',
		isin: '\u2208',
		isinE: '\u22F9',
		isindot: '\u22F5',
		isins: '\u22F4',
		isinsv: '\u22F3',
		isinv: '\u2208',
		it: '\u2062',
		itilde: '\u0129',
		iukcy: '\u0456',
		iuml: '\u00EF',
		jcirc: '\u0135',
		jcy: '\u0439',
		jfr: '\uD835\uDD27',
		jmath: '\u0237',
		jopf: '\uD835\uDD5B',
		jscr: '\uD835\uDCBF',
		jsercy: '\u0458',
		jukcy: '\u0454',
		kappa: '\u03BA',
		kappav: '\u03F0',
		kcedil: '\u0137',
		kcy: '\u043A',
		kfr: '\uD835\uDD28',
		kgreen: '\u0138',
		khcy: '\u0445',
		kjcy: '\u045C',
		kopf: '\uD835\uDD5C',
		kscr: '\uD835\uDCC0',
		lAarr: '\u21DA',
		lArr: '\u21D0',
		lAtail: '\u291B',
		lBarr: '\u290E',
		lE: '\u2266',
		lEg: '\u2A8B',
		lHar: '\u2962',
		lacute: '\u013A',
		laemptyv: '\u29B4',
		lagran: '\u2112',
		lambda: '\u03BB',
		lang: '\u27E8',
		langd: '\u2991',
		langle: '\u27E8',
		lap: '\u2A85',
		laquo: '\u00AB',
		larr: '\u2190',
		larrb: '\u21E4',
		larrbfs: '\u291F',
		larrfs: '\u291D',
		larrhk: '\u21A9',
		larrlp: '\u21AB',
		larrpl: '\u2939',
		larrsim: '\u2973',
		larrtl: '\u21A2',
		lat: '\u2AAB',
		latail: '\u2919',
		late: '\u2AAD',
		lates: '\u2AAD\uFE00',
		lbarr: '\u290C',
		lbbrk: '\u2772',
		lbrace: '{',
		lbrack: '[',
		lbrke: '\u298B',
		lbrksld: '\u298F',
		lbrkslu: '\u298D',
		lcaron: '\u013E',
		lcedil: '\u013C',
		lceil: '\u2308',
		lcub: '{',
		lcy: '\u043B',
		ldca: '\u2936',
		ldquo: '\u201C',
		ldquor: '\u201E',
		ldrdhar: '\u2967',
		ldrushar: '\u294B',
		ldsh: '\u21B2',
		le: '\u2264',
		leftarrow: '\u2190',
		leftarrowtail: '\u21A2',
		leftharpoondown: '\u21BD',
		leftharpoonup: '\u21BC',
		leftleftarrows: '\u21C7',
		leftrightarrow: '\u2194',
		leftrightarrows: '\u21C6',
		leftrightharpoons: '\u21CB',
		leftrightsquigarrow: '\u21AD',
		leftthreetimes: '\u22CB',
		leg: '\u22DA',
		leq: '\u2264',
		leqq: '\u2266',
		leqslant: '\u2A7D',
		les: '\u2A7D',
		lescc: '\u2AA8',
		lesdot: '\u2A7F',
		lesdoto: '\u2A81',
		lesdotor: '\u2A83',
		lesg: '\u22DA\uFE00',
		lesges: '\u2A93',
		lessapprox: '\u2A85',
		lessdot: '\u22D6',
		lesseqgtr: '\u22DA',
		lesseqqgtr: '\u2A8B',
		lessgtr: '\u2276',
		lesssim: '\u2272',
		lfisht: '\u297C',
		lfloor: '\u230A',
		lfr: '\uD835\uDD29',
		lg: '\u2276',
		lgE: '\u2A91',
		lhard: '\u21BD',
		lharu: '\u21BC',
		lharul: '\u296A',
		lhblk: '\u2584',
		ljcy: '\u0459',
		ll: '\u226A',
		llarr: '\u21C7',
		llcorner: '\u231E',
		llhard: '\u296B',
		lltri: '\u25FA',
		lmidot: '\u0140',
		lmoust: '\u23B0',
		lmoustache: '\u23B0',
		lnE: '\u2268',
		lnap: '\u2A89',
		lnapprox: '\u2A89',
		lne: '\u2A87',
		lneq: '\u2A87',
		lneqq: '\u2268',
		lnsim: '\u22E6',
		loang: '\u27EC',
		loarr: '\u21FD',
		lobrk: '\u27E6',
		longleftarrow: '\u27F5',
		longleftrightarrow: '\u27F7',
		longmapsto: '\u27FC',
		longrightarrow: '\u27F6',
		looparrowleft: '\u21AB',
		looparrowright: '\u21AC',
		lopar: '\u2985',
		lopf: '\uD835\uDD5D',
		loplus: '\u2A2D',
		lotimes: '\u2A34',
		lowast: '\u2217',
		lowbar: '_',
		loz: '\u25CA',
		lozenge: '\u25CA',
		lozf: '\u29EB',
		lpar: '(',
		lparlt: '\u2993',
		lrarr: '\u21C6',
		lrcorner: '\u231F',
		lrhar: '\u21CB',
		lrhard: '\u296D',
		lrm: '\u200E',
		lrtri: '\u22BF',
		lsaquo: '\u2039',
		lscr: '\uD835\uDCC1',
		lsh: '\u21B0',
		lsim: '\u2272',
		lsime: '\u2A8D',
		lsimg: '\u2A8F',
		lsqb: '[',
		lsquo: '\u2018',
		lsquor: '\u201A',
		lstrok: '\u0142',
		lt: '<',
		ltcc: '\u2AA6',
		ltcir: '\u2A79',
		ltdot: '\u22D6',
		lthree: '\u22CB',
		ltimes: '\u22C9',
		ltlarr: '\u2976',
		ltquest: '\u2A7B',
		ltrPar: '\u2996',
		ltri: '\u25C3',
		ltrie: '\u22B4',
		ltrif: '\u25C2',
		lurdshar: '\u294A',
		luruhar: '\u2966',
		lvertneqq: '\u2268\uFE00',
		lvnE: '\u2268\uFE00',
		mDDot: '\u223A',
		macr: '\u00AF',
		male: '\u2642',
		malt: '\u2720',
		maltese: '\u2720',
		map: '\u21A6',
		mapsto: '\u21A6',
		mapstodown: '\u21A7',
		mapstoleft: '\u21A4',
		mapstoup: '\u21A5',
		marker: '\u25AE',
		mcomma: '\u2A29',
		mcy: '\u043C',
		mdash: '\u2014',
		measuredangle: '\u2221',
		mfr: '\uD835\uDD2A',
		mho: '\u2127',
		micro: '\u00B5',
		mid: '\u2223',
		midast: '*',
		midcir: '\u2AF0',
		middot: '\u00B7',
		minus: '\u2212',
		minusb: '\u229F',
		minusd: '\u2238',
		minusdu: '\u2A2A',
		mlcp: '\u2ADB',
		mldr: '\u2026',
		mnplus: '\u2213',
		models: '\u22A7',
		mopf: '\uD835\uDD5E',
		mp: '\u2213',
		mscr: '\uD835\uDCC2',
		mstpos: '\u223E',
		mu: '\u03BC',
		multimap: '\u22B8',
		mumap: '\u22B8',
		nGg: '\u22D9\u0338',
		nGt: '\u226B\u20D2',
		nGtv: '\u226B\u0338',
		nLeftarrow: '\u21CD',
		nLeftrightarrow: '\u21CE',
		nLl: '\u22D8\u0338',
		nLt: '\u226A\u20D2',
		nLtv: '\u226A\u0338',
		nRightarrow: '\u21CF',
		nVDash: '\u22AF',
		nVdash: '\u22AE',
		nabla: '\u2207',
		nacute: '\u0144',
		nang: '\u2220\u20D2',
		nap: '\u2249',
		napE: '\u2A70\u0338',
		napid: '\u224B\u0338',
		napos: '\u0149',
		napprox: '\u2249',
		natur: '\u266E',
		natural: '\u266E',
		naturals: '\u2115',
		nbsp: '\u00A0',
		nbump: '\u224E\u0338',
		nbumpe: '\u224F\u0338',
		ncap: '\u2A43',
		ncaron: '\u0148',
		ncedil: '\u0146',
		ncong: '\u2247',
		ncongdot: '\u2A6D\u0338',
		ncup: '\u2A42',
		ncy: '\u043D',
		ndash: '\u2013',
		ne: '\u2260',
		neArr: '\u21D7',
		nearhk: '\u2924',
		nearr: '\u2197',
		nearrow: '\u2197',
		nedot: '\u2250\u0338',
		nequiv: '\u2262',
		nesear: '\u2928',
		nesim: '\u2242\u0338',
		nexist: '\u2204',
		nexists: '\u2204',
		nfr: '\uD835\uDD2B',
		ngE: '\u2267\u0338',
		nge: '\u2271',
		ngeq: '\u2271',
		ngeqq: '\u2267\u0338',
		ngeqslant: '\u2A7E\u0338',
		nges: '\u2A7E\u0338',
		ngsim: '\u2275',
		ngt: '\u226F',
		ngtr: '\u226F',
		nhArr: '\u21CE',
		nharr: '\u21AE',
		nhpar: '\u2AF2',
		ni: '\u220B',
		nis: '\u22FC',
		nisd: '\u22FA',
		niv: '\u220B',
		njcy: '\u045A',
		nlArr: '\u21CD',
		nlE: '\u2266\u0338',
		nlarr: '\u219A',
		nldr: '\u2025',
		nle: '\u2270',
		nleftarrow: '\u219A',
		nleftrightarrow: '\u21AE',
		nleq: '\u2270',
		nleqq: '\u2266\u0338',
		nleqslant: '\u2A7D\u0338',
		nles: '\u2A7D\u0338',
		nless: '\u226E',
		nlsim: '\u2274',
		nlt: '\u226E',
		nltri: '\u22EA',
		nltrie: '\u22EC',
		nmid: '\u2224',
		nopf: '\uD835\uDD5F',
		not: '\u00AC',
		notin: '\u2209',
		notinE: '\u22F9\u0338',
		notindot: '\u22F5\u0338',
		notinva: '\u2209',
		notinvb: '\u22F7',
		notinvc: '\u22F6',
		notni: '\u220C',
		notniva: '\u220C',
		notnivb: '\u22FE',
		notnivc: '\u22FD',
		npar: '\u2226',
		nparallel: '\u2226',
		nparsl: '\u2AFD\u20E5',
		npart: '\u2202\u0338',
		npolint: '\u2A14',
		npr: '\u2280',
		nprcue: '\u22E0',
		npre: '\u2AAF\u0338',
		nprec: '\u2280',
		npreceq: '\u2AAF\u0338',
		nrArr: '\u21CF',
		nrarr: '\u219B',
		nrarrc: '\u2933\u0338',
		nrarrw: '\u219D\u0338',
		nrightarrow: '\u219B',
		nrtri: '\u22EB',
		nrtrie: '\u22ED',
		nsc: '\u2281',
		nsccue: '\u22E1',
		nsce: '\u2AB0\u0338',
		nscr: '\uD835\uDCC3',
		nshortmid: '\u2224',
		nshortparallel: '\u2226',
		nsim: '\u2241',
		nsime: '\u2244',
		nsimeq: '\u2244',
		nsmid: '\u2224',
		nspar: '\u2226',
		nsqsube: '\u22E2',
		nsqsupe: '\u22E3',
		nsub: '\u2284',
		nsubE: '\u2AC5\u0338',
		nsube: '\u2288',
		nsubset: '\u2282\u20D2',
		nsubseteq: '\u2288',
		nsubseteqq: '\u2AC5\u0338',
		nsucc: '\u2281',
		nsucceq: '\u2AB0\u0338',
		nsup: '\u2285',
		nsupE: '\u2AC6\u0338',
		nsupe: '\u2289',
		nsupset: '\u2283\u20D2',
		nsupseteq: '\u2289',
		nsupseteqq: '\u2AC6\u0338',
		ntgl: '\u2279',
		ntilde: '\u00F1',
		ntlg: '\u2278',
		ntriangleleft: '\u22EA',
		ntrianglelefteq: '\u22EC',
		ntriangleright: '\u22EB',
		ntrianglerighteq: '\u22ED',
		nu: '\u03BD',
		num: '#',
		numero: '\u2116',
		numsp: '\u2007',
		nvDash: '\u22AD',
		nvHarr: '\u2904',
		nvap: '\u224D\u20D2',
		nvdash: '\u22AC',
		nvge: '\u2265\u20D2',
		nvgt: '>\u20D2',
		nvinfin: '\u29DE',
		nvlArr: '\u2902',
		nvle: '\u2264\u20D2',
		nvlt: '<\u20D2',
		nvltrie: '\u22B4\u20D2',
		nvrArr: '\u2903',
		nvrtrie: '\u22B5\u20D2',
		nvsim: '\u223C\u20D2',
		nwArr: '\u21D6',
		nwarhk: '\u2923',
		nwarr: '\u2196',
		nwarrow: '\u2196',
		nwnear: '\u2927',
		oS: '\u24C8',
		oacute: '\u00F3',
		oast: '\u229B',
		ocir: '\u229A',
		ocirc: '\u00F4',
		ocy: '\u043E',
		odash: '\u229D',
		odblac: '\u0151',
		odiv: '\u2A38',
		odot: '\u2299',
		odsold: '\u29BC',
		oelig: '\u0153',
		ofcir: '\u29BF',
		ofr: '\uD835\uDD2C',
		ogon: '\u02DB',
		ograve: '\u00F2',
		ogt: '\u29C1',
		ohbar: '\u29B5',
		ohm: '\u03A9',
		oint: '\u222E',
		olarr: '\u21BA',
		olcir: '\u29BE',
		olcross: '\u29BB',
		oline: '\u203E',
		olt: '\u29C0',
		omacr: '\u014D',
		omega: '\u03C9',
		omicron: '\u03BF',
		omid: '\u29B6',
		ominus: '\u2296',
		oopf: '\uD835\uDD60',
		opar: '\u29B7',
		operp: '\u29B9',
		oplus: '\u2295',
		or: '\u2228',
		orarr: '\u21BB',
		ord: '\u2A5D',
		order: '\u2134',
		orderof: '\u2134',
		ordf: '\u00AA',
		ordm: '\u00BA',
		origof: '\u22B6',
		oror: '\u2A56',
		orslope: '\u2A57',
		orv: '\u2A5B',
		oscr: '\u2134',
		oslash: '\u00F8',
		osol: '\u2298',
		otilde: '\u00F5',
		otimes: '\u2297',
		otimesas: '\u2A36',
		ouml: '\u00F6',
		ovbar: '\u233D',
		par: '\u2225',
		para: '\u00B6',
		parallel: '\u2225',
		parsim: '\u2AF3',
		parsl: '\u2AFD',
		part: '\u2202',
		pcy: '\u043F',
		percnt: '%',
		period: '.',
		permil: '\u2030',
		perp: '\u22A5',
		pertenk: '\u2031',
		pfr: '\uD835\uDD2D',
		phi: '\u03C6',
		phiv: '\u03D5',
		phmmat: '\u2133',
		phone: '\u260E',
		pi: '\u03C0',
		pitchfork: '\u22D4',
		piv: '\u03D6',
		planck: '\u210F',
		planckh: '\u210E',
		plankv: '\u210F',
		plus: '+',
		plusacir: '\u2A23',
		plusb: '\u229E',
		pluscir: '\u2A22',
		plusdo: '\u2214',
		plusdu: '\u2A25',
		pluse: '\u2A72',
		plusmn: '\u00B1',
		plussim: '\u2A26',
		plustwo: '\u2A27',
		pm: '\u00B1',
		pointint: '\u2A15',
		popf: '\uD835\uDD61',
		pound: '\u00A3',
		pr: '\u227A',
		prE: '\u2AB3',
		prap: '\u2AB7',
		prcue: '\u227C',
		pre: '\u2AAF',
		prec: '\u227A',
		precapprox: '\u2AB7',
		preccurlyeq: '\u227C',
		preceq: '\u2AAF',
		precnapprox: '\u2AB9',
		precneqq: '\u2AB5',
		precnsim: '\u22E8',
		precsim: '\u227E',
		prime: '\u2032',
		primes: '\u2119',
		prnE: '\u2AB5',
		prnap: '\u2AB9',
		prnsim: '\u22E8',
		prod: '\u220F',
		profalar: '\u232E',
		profline: '\u2312',
		profsurf: '\u2313',
		prop: '\u221D',
		propto: '\u221D',
		prsim: '\u227E',
		prurel: '\u22B0',
		pscr: '\uD835\uDCC5',
		psi: '\u03C8',
		puncsp: '\u2008',
		qfr: '\uD835\uDD2E',
		qint: '\u2A0C',
		qopf: '\uD835\uDD62',
		qprime: '\u2057',
		qscr: '\uD835\uDCC6',
		quaternions: '\u210D',
		quatint: '\u2A16',
		quest: '?',
		questeq: '\u225F',
		quot: '"',
		rAarr: '\u21DB',
		rArr: '\u21D2',
		rAtail: '\u291C',
		rBarr: '\u290F',
		rHar: '\u2964',
		race: '\u223D\u0331',
		racute: '\u0155',
		radic: '\u221A',
		raemptyv: '\u29B3',
		rang: '\u27E9',
		rangd: '\u2992',
		range: '\u29A5',
		rangle: '\u27E9',
		raquo: '\u00BB',
		rarr: '\u2192',
		rarrap: '\u2975',
		rarrb: '\u21E5',
		rarrbfs: '\u2920',
		rarrc: '\u2933',
		rarrfs: '\u291E',
		rarrhk: '\u21AA',
		rarrlp: '\u21AC',
		rarrpl: '\u2945',
		rarrsim: '\u2974',
		rarrtl: '\u21A3',
		rarrw: '\u219D',
		ratail: '\u291A',
		ratio: '\u2236',
		rationals: '\u211A',
		rbarr: '\u290D',
		rbbrk: '\u2773',
		rbrace: '}',
		rbrack: ']',
		rbrke: '\u298C',
		rbrksld: '\u298E',
		rbrkslu: '\u2990',
		rcaron: '\u0159',
		rcedil: '\u0157',
		rceil: '\u2309',
		rcub: '}',
		rcy: '\u0440',
		rdca: '\u2937',
		rdldhar: '\u2969',
		rdquo: '\u201D',
		rdquor: '\u201D',
		rdsh: '\u21B3',
		real: '\u211C',
		realine: '\u211B',
		realpart: '\u211C',
		reals: '\u211D',
		rect: '\u25AD',
		reg: '\u00AE',
		rfisht: '\u297D',
		rfloor: '\u230B',
		rfr: '\uD835\uDD2F',
		rhard: '\u21C1',
		rharu: '\u21C0',
		rharul: '\u296C',
		rho: '\u03C1',
		rhov: '\u03F1',
		rightarrow: '\u2192',
		rightarrowtail: '\u21A3',
		rightharpoondown: '\u21C1',
		rightharpoonup: '\u21C0',
		rightleftarrows: '\u21C4',
		rightleftharpoons: '\u21CC',
		rightrightarrows: '\u21C9',
		rightsquigarrow: '\u219D',
		rightthreetimes: '\u22CC',
		ring: '\u02DA',
		risingdotseq: '\u2253',
		rlarr: '\u21C4',
		rlhar: '\u21CC',
		rlm: '\u200F',
		rmoust: '\u23B1',
		rmoustache: '\u23B1',
		rnmid: '\u2AEE',
		roang: '\u27ED',
		roarr: '\u21FE',
		robrk: '\u27E7',
		ropar: '\u2986',
		ropf: '\uD835\uDD63',
		roplus: '\u2A2E',
		rotimes: '\u2A35',
		rpar: ')',
		rpargt: '\u2994',
		rppolint: '\u2A12',
		rrarr: '\u21C9',
		rsaquo: '\u203A',
		rscr: '\uD835\uDCC7',
		rsh: '\u21B1',
		rsqb: ']',
		rsquo: '\u2019',
		rsquor: '\u2019',
		rthree: '\u22CC',
		rtimes: '\u22CA',
		rtri: '\u25B9',
		rtrie: '\u22B5',
		rtrif: '\u25B8',
		rtriltri: '\u29CE',
		ruluhar: '\u2968',
		rx: '\u211E',
		sacute: '\u015B',
		sbquo: '\u201A',
		sc: '\u227B',
		scE: '\u2AB4',
		scap: '\u2AB8',
		scaron: '\u0161',
		sccue: '\u227D',
		sce: '\u2AB0',
		scedil: '\u015F',
		scirc: '\u015D',
		scnE: '\u2AB6',
		scnap: '\u2ABA',
		scnsim: '\u22E9',
		scpolint: '\u2A13',
		scsim: '\u227F',
		scy: '\u0441',
		sdot: '\u22C5',
		sdotb: '\u22A1',
		sdote: '\u2A66',
		seArr: '\u21D8',
		searhk: '\u2925',
		searr: '\u2198',
		searrow: '\u2198',
		sect: '\u00A7',
		semi: ';',
		seswar: '\u2929',
		setminus: '\u2216',
		setmn: '\u2216',
		sext: '\u2736',
		sfr: '\uD835\uDD30',
		sfrown: '\u2322',
		sharp: '\u266F',
		shchcy: '\u0449',
		shcy: '\u0448',
		shortmid: '\u2223',
		shortparallel: '\u2225',
		shy: '\u00AD',
		sigma: '\u03C3',
		sigmaf: '\u03C2',
		sigmav: '\u03C2',
		sim: '\u223C',
		simdot: '\u2A6A',
		sime: '\u2243',
		simeq: '\u2243',
		simg: '\u2A9E',
		simgE: '\u2AA0',
		siml: '\u2A9D',
		simlE: '\u2A9F',
		simne: '\u2246',
		simplus: '\u2A24',
		simrarr: '\u2972',
		slarr: '\u2190',
		smallsetminus: '\u2216',
		smashp: '\u2A33',
		smeparsl: '\u29E4',
		smid: '\u2223',
		smile: '\u2323',
		smt: '\u2AAA',
		smte: '\u2AAC',
		smtes: '\u2AAC\uFE00',
		softcy: '\u044C',
		sol: '/',
		solb: '\u29C4',
		solbar: '\u233F',
		sopf: '\uD835\uDD64',
		spades: '\u2660',
		spadesuit: '\u2660',
		spar: '\u2225',
		sqcap: '\u2293',
		sqcaps: '\u2293\uFE00',
		sqcup: '\u2294',
		sqcups: '\u2294\uFE00',
		sqsub: '\u228F',
		sqsube: '\u2291',
		sqsubset: '\u228F',
		sqsubseteq: '\u2291',
		sqsup: '\u2290',
		sqsupe: '\u2292',
		sqsupset: '\u2290',
		sqsupseteq: '\u2292',
		squ: '\u25A1',
		square: '\u25A1',
		squarf: '\u25AA',
		squf: '\u25AA',
		srarr: '\u2192',
		sscr: '\uD835\uDCC8',
		ssetmn: '\u2216',
		ssmile: '\u2323',
		sstarf: '\u22C6',
		star: '\u2606',
		starf: '\u2605',
		straightepsilon: '\u03F5',
		straightphi: '\u03D5',
		strns: '\u00AF',
		sub: '\u2282',
		subE: '\u2AC5',
		subdot: '\u2ABD',
		sube: '\u2286',
		subedot: '\u2AC3',
		submult: '\u2AC1',
		subnE: '\u2ACB',
		subne: '\u228A',
		subplus: '\u2ABF',
		subrarr: '\u2979',
		subset: '\u2282',
		subseteq: '\u2286',
		subseteqq: '\u2AC5',
		subsetneq: '\u228A',
		subsetneqq: '\u2ACB',
		subsim: '\u2AC7',
		subsub: '\u2AD5',
		subsup: '\u2AD3',
		succ: '\u227B',
		succapprox: '\u2AB8',
		succcurlyeq: '\u227D',
		succeq: '\u2AB0',
		succnapprox: '\u2ABA',
		succneqq: '\u2AB6',
		succnsim: '\u22E9',
		succsim: '\u227F',
		sum: '\u2211',
		sung: '\u266A',
		sup1: '\u00B9',
		sup2: '\u00B2',
		sup3: '\u00B3',
		sup: '\u2283',
		supE: '\u2AC6',
		supdot: '\u2ABE',
		supdsub: '\u2AD8',
		supe: '\u2287',
		supedot: '\u2AC4',
		suphsol: '\u27C9',
		suphsub: '\u2AD7',
		suplarr: '\u297B',
		supmult: '\u2AC2',
		supnE: '\u2ACC',
		supne: '\u228B',
		supplus: '\u2AC0',
		supset: '\u2283',
		supseteq: '\u2287',
		supseteqq: '\u2AC6',
		supsetneq: '\u228B',
		supsetneqq: '\u2ACC',
		supsim: '\u2AC8',
		supsub: '\u2AD4',
		supsup: '\u2AD6',
		swArr: '\u21D9',
		swarhk: '\u2926',
		swarr: '\u2199',
		swarrow: '\u2199',
		swnwar: '\u292A',
		szlig: '\u00DF',
		target: '\u2316',
		tau: '\u03C4',
		tbrk: '\u23B4',
		tcaron: '\u0165',
		tcedil: '\u0163',
		tcy: '\u0442',
		tdot: '\u20DB',
		telrec: '\u2315',
		tfr: '\uD835\uDD31',
		there4: '\u2234',
		therefore: '\u2234',
		theta: '\u03B8',
		thetasym: '\u03D1',
		thetav: '\u03D1',
		thickapprox: '\u2248',
		thicksim: '\u223C',
		thinsp: '\u2009',
		thkap: '\u2248',
		thksim: '\u223C',
		thorn: '\u00FE',
		tilde: '\u02DC',
		times: '\u00D7',
		timesb: '\u22A0',
		timesbar: '\u2A31',
		timesd: '\u2A30',
		tint: '\u222D',
		toea: '\u2928',
		top: '\u22A4',
		topbot: '\u2336',
		topcir: '\u2AF1',
		topf: '\uD835\uDD65',
		topfork: '\u2ADA',
		tosa: '\u2929',
		tprime: '\u2034',
		trade: '\u2122',
		triangle: '\u25B5',
		triangledown: '\u25BF',
		triangleleft: '\u25C3',
		trianglelefteq: '\u22B4',
		triangleq: '\u225C',
		triangleright: '\u25B9',
		trianglerighteq: '\u22B5',
		tridot: '\u25EC',
		trie: '\u225C',
		triminus: '\u2A3A',
		triplus: '\u2A39',
		trisb: '\u29CD',
		tritime: '\u2A3B',
		trpezium: '\u23E2',
		tscr: '\uD835\uDCC9',
		tscy: '\u0446',
		tshcy: '\u045B',
		tstrok: '\u0167',
		twixt: '\u226C',
		twoheadleftarrow: '\u219E',
		twoheadrightarrow: '\u21A0',
		uArr: '\u21D1',
		uHar: '\u2963',
		uacute: '\u00FA',
		uarr: '\u2191',
		ubrcy: '\u045E',
		ubreve: '\u016D',
		ucirc: '\u00FB',
		ucy: '\u0443',
		udarr: '\u21C5',
		udblac: '\u0171',
		udhar: '\u296E',
		ufisht: '\u297E',
		ufr: '\uD835\uDD32',
		ugrave: '\u00F9',
		uharl: '\u21BF',
		uharr: '\u21BE',
		uhblk: '\u2580',
		ulcorn: '\u231C',
		ulcorner: '\u231C',
		ulcrop: '\u230F',
		ultri: '\u25F8',
		umacr: '\u016B',
		uml: '\u00A8',
		uogon: '\u0173',
		uopf: '\uD835\uDD66',
		uparrow: '\u2191',
		updownarrow: '\u2195',
		upharpoonleft: '\u21BF',
		upharpoonright: '\u21BE',
		uplus: '\u228E',
		upsi: '\u03C5',
		upsih: '\u03D2',
		upsilon: '\u03C5',
		upuparrows: '\u21C8',
		urcorn: '\u231D',
		urcorner: '\u231D',
		urcrop: '\u230E',
		uring: '\u016F',
		urtri: '\u25F9',
		uscr: '\uD835\uDCCA',
		utdot: '\u22F0',
		utilde: '\u0169',
		utri: '\u25B5',
		utrif: '\u25B4',
		uuarr: '\u21C8',
		uuml: '\u00FC',
		uwangle: '\u29A7',
		vArr: '\u21D5',
		vBar: '\u2AE8',
		vBarv: '\u2AE9',
		vDash: '\u22A8',
		vangrt: '\u299C',
		varepsilon: '\u03F5',
		varkappa: '\u03F0',
		varnothing: '\u2205',
		varphi: '\u03D5',
		varpi: '\u03D6',
		varpropto: '\u221D',
		varr: '\u2195',
		varrho: '\u03F1',
		varsigma: '\u03C2',
		varsubsetneq: '\u228A\uFE00',
		varsubsetneqq: '\u2ACB\uFE00',
		varsupsetneq: '\u228B\uFE00',
		varsupsetneqq: '\u2ACC\uFE00',
		vartheta: '\u03D1',
		vartriangleleft: '\u22B2',
		vartriangleright: '\u22B3',
		vcy: '\u0432',
		vdash: '\u22A2',
		vee: '\u2228',
		veebar: '\u22BB',
		veeeq: '\u225A',
		vellip: '\u22EE',
		verbar: '|',
		vert: '|',
		vfr: '\uD835\uDD33',
		vltri: '\u22B2',
		vnsub: '\u2282\u20D2',
		vnsup: '\u2283\u20D2',
		vopf: '\uD835\uDD67',
		vprop: '\u221D',
		vrtri: '\u22B3',
		vscr: '\uD835\uDCCB',
		vsubnE: '\u2ACB\uFE00',
		vsubne: '\u228A\uFE00',
		vsupnE: '\u2ACC\uFE00',
		vsupne: '\u228B\uFE00',
		vzigzag: '\u299A',
		wcirc: '\u0175',
		wedbar: '\u2A5F',
		wedge: '\u2227',
		wedgeq: '\u2259',
		weierp: '\u2118',
		wfr: '\uD835\uDD34',
		wopf: '\uD835\uDD68',
		wp: '\u2118',
		wr: '\u2240',
		wreath: '\u2240',
		wscr: '\uD835\uDCCC',
		xcap: '\u22C2',
		xcirc: '\u25EF',
		xcup: '\u22C3',
		xdtri: '\u25BD',
		xfr: '\uD835\uDD35',
		xhArr: '\u27FA',
		xharr: '\u27F7',
		xi: '\u03BE',
		xlArr: '\u27F8',
		xlarr: '\u27F5',
		xmap: '\u27FC',
		xnis: '\u22FB',
		xodot: '\u2A00',
		xopf: '\uD835\uDD69',
		xoplus: '\u2A01',
		xotime: '\u2A02',
		xrArr: '\u27F9',
		xrarr: '\u27F6',
		xscr: '\uD835\uDCCD',
		xsqcup: '\u2A06',
		xuplus: '\u2A04',
		xutri: '\u25B3',
		xvee: '\u22C1',
		xwedge: '\u22C0',
		yacute: '\u00FD',
		yacy: '\u044F',
		ycirc: '\u0177',
		ycy: '\u044B',
		yen: '\u00A5',
		yfr: '\uD835\uDD36',
		yicy: '\u0457',
		yopf: '\uD835\uDD6A',
		yscr: '\uD835\uDCCE',
		yucy: '\u044E',
		yuml: '\u00FF',
		zacute: '\u017A',
		zcaron: '\u017E',
		zcy: '\u0437',
		zdot: '\u017C',
		zeetrf: '\u2128',
		zeta: '\u03B6',
		zfr: '\uD835\uDD37',
		zhcy: '\u0436',
		zigrarr: '\u21DD',
		zopf: '\uD835\uDD6B',
		zscr: '\uD835\uDCCF',
		zwj: '\u200D',
		zwnj: '\u200C'
	};

	const unicodeCaseFolding = {
		181: '\u03BC',
		223: 'ss',
		329: '\u02BCn',
		383: 's',
		496: 'j\u030C',
		837: '\u03B9',
		912: '\u03B9\u0308\u0301',
		944: '\u03C5\u0308\u0301',
		962: '\u03C3',
		976: '\u03B2',
		977: '\u03B8',
		981: '\u03C6',
		982: '\u03C0',
		1008: '\u03BA',
		1009: '\u03C1',
		1013: '\u03B5',
		1415: '\u0565\u0582',
		5024: '\u13A0',
		5025: '\u13A1',
		5026: '\u13A2',
		5027: '\u13A3',
		5028: '\u13A4',
		5029: '\u13A5',
		5030: '\u13A6',
		5031: '\u13A7',
		5032: '\u13A8',
		5033: '\u13A9',
		5034: '\u13AA',
		5035: '\u13AB',
		5036: '\u13AC',
		5037: '\u13AD',
		5038: '\u13AE',
		5039: '\u13AF',
		5040: '\u13B0',
		5041: '\u13B1',
		5042: '\u13B2',
		5043: '\u13B3',
		5044: '\u13B4',
		5045: '\u13B5',
		5046: '\u13B6',
		5047: '\u13B7',
		5048: '\u13B8',
		5049: '\u13B9',
		5050: '\u13BA',
		5051: '\u13BB',
		5052: '\u13BC',
		5053: '\u13BD',
		5054: '\u13BE',
		5055: '\u13BF',
		5056: '\u13C0',
		5057: '\u13C1',
		5058: '\u13C2',
		5059: '\u13C3',
		5060: '\u13C4',
		5061: '\u13C5',
		5062: '\u13C6',
		5063: '\u13C7',
		5064: '\u13C8',
		5065: '\u13C9',
		5066: '\u13CA',
		5067: '\u13CB',
		5068: '\u13CC',
		5069: '\u13CD',
		5070: '\u13CE',
		5071: '\u13CF',
		5072: '\u13D0',
		5073: '\u13D1',
		5074: '\u13D2',
		5075: '\u13D3',
		5076: '\u13D4',
		5077: '\u13D5',
		5078: '\u13D6',
		5079: '\u13D7',
		5080: '\u13D8',
		5081: '\u13D9',
		5082: '\u13DA',
		5083: '\u13DB',
		5084: '\u13DC',
		5085: '\u13DD',
		5086: '\u13DE',
		5087: '\u13DF',
		5088: '\u13E0',
		5089: '\u13E1',
		5090: '\u13E2',
		5091: '\u13E3',
		5092: '\u13E4',
		5093: '\u13E5',
		5094: '\u13E6',
		5095: '\u13E7',
		5096: '\u13E8',
		5097: '\u13E9',
		5098: '\u13EA',
		5099: '\u13EB',
		5100: '\u13EC',
		5101: '\u13ED',
		5102: '\u13EE',
		5103: '\u13EF',
		5104: '\u13F0',
		5105: '\u13F1',
		5106: '\u13F2',
		5107: '\u13F3',
		5108: '\u13F4',
		5109: '\u13F5',
		5112: '\u13F0',
		5113: '\u13F1',
		5114: '\u13F2',
		5115: '\u13F3',
		5116: '\u13F4',
		5117: '\u13F5',
		7296: '\u0432',
		7297: '\u0434',
		7298: '\u043E',
		7299: '\u0441',
		7300: '\u0442',
		7301: '\u0442',
		7302: '\u044A',
		7303: '\u0463',
		7304: '\uA64B',
		7830: 'h\u0331',
		7831: 't\u0308',
		7832: 'w\u030A',
		7833: 'y\u030A',
		7834: 'a\u02BE',
		7835: '\u1E61',
		7838: 'ss',
		8016: '\u03C5\u0313',
		8018: '\u03C5\u0313\u0300',
		8020: '\u03C5\u0313\u0301',
		8022: '\u03C5\u0313\u0342',
		8064: '\u1F00\u03B9',
		8065: '\u1F01\u03B9',
		8066: '\u1F02\u03B9',
		8067: '\u1F03\u03B9',
		8068: '\u1F04\u03B9',
		8069: '\u1F05\u03B9',
		8070: '\u1F06\u03B9',
		8071: '\u1F07\u03B9',
		8072: '\u1F00\u03B9',
		8073: '\u1F01\u03B9',
		8074: '\u1F02\u03B9',
		8075: '\u1F03\u03B9',
		8076: '\u1F04\u03B9',
		8077: '\u1F05\u03B9',
		8078: '\u1F06\u03B9',
		8079: '\u1F07\u03B9',
		8080: '\u1F20\u03B9',
		8081: '\u1F21\u03B9',
		8082: '\u1F22\u03B9',
		8083: '\u1F23\u03B9',
		8084: '\u1F24\u03B9',
		8085: '\u1F25\u03B9',
		8086: '\u1F26\u03B9',
		8087: '\u1F27\u03B9',
		8088: '\u1F20\u03B9',
		8089: '\u1F21\u03B9',
		8090: '\u1F22\u03B9',
		8091: '\u1F23\u03B9',
		8092: '\u1F24\u03B9',
		8093: '\u1F25\u03B9',
		8094: '\u1F26\u03B9',
		8095: '\u1F27\u03B9',
		8096: '\u1F60\u03B9',
		8097: '\u1F61\u03B9',
		8098: '\u1F62\u03B9',
		8099: '\u1F63\u03B9',
		8100: '\u1F64\u03B9',
		8101: '\u1F65\u03B9',
		8102: '\u1F66\u03B9',
		8103: '\u1F67\u03B9',
		8104: '\u1F60\u03B9',
		8105: '\u1F61\u03B9',
		8106: '\u1F62\u03B9',
		8107: '\u1F63\u03B9',
		8108: '\u1F64\u03B9',
		8109: '\u1F65\u03B9',
		8110: '\u1F66\u03B9',
		8111: '\u1F67\u03B9',
		8114: '\u1F70\u03B9',
		8115: '\u03B1\u03B9',
		8116: '\u03AC\u03B9',
		8118: '\u03B1\u0342',
		8119: '\u03B1\u0342\u03B9',
		8124: '\u03B1\u03B9',
		8126: '\u03B9',
		8130: '\u1F74\u03B9',
		8131: '\u03B7\u03B9',
		8132: '\u03AE\u03B9',
		8134: '\u03B7\u0342',
		8135: '\u03B7\u0342\u03B9',
		8140: '\u03B7\u03B9',
		8146: '\u03B9\u0308\u0300',
		8147: '\u03B9\u0308\u0301',
		8150: '\u03B9\u0342',
		8151: '\u03B9\u0308\u0342',
		8162: '\u03C5\u0308\u0300',
		8163: '\u03C5\u0308\u0301',
		8164: '\u03C1\u0313',
		8166: '\u03C5\u0342',
		8167: '\u03C5\u0308\u0342',
		8178: '\u1F7C\u03B9',
		8179: '\u03C9\u03B9',
		8180: '\u03CE\u03B9',
		8182: '\u03C9\u0342',
		8183: '\u03C9\u0342\u03B9',
		8188: '\u03C9\u03B9',
		43888: '\u13A0',
		43889: '\u13A1',
		43890: '\u13A2',
		43891: '\u13A3',
		43892: '\u13A4',
		43893: '\u13A5',
		43894: '\u13A6',
		43895: '\u13A7',
		43896: '\u13A8',
		43897: '\u13A9',
		43898: '\u13AA',
		43899: '\u13AB',
		43900: '\u13AC',
		43901: '\u13AD',
		43902: '\u13AE',
		43903: '\u13AF',
		43904: '\u13B0',
		43905: '\u13B1',
		43906: '\u13B2',
		43907: '\u13B3',
		43908: '\u13B4',
		43909: '\u13B5',
		43910: '\u13B6',
		43911: '\u13B7',
		43912: '\u13B8',
		43913: '\u13B9',
		43914: '\u13BA',
		43915: '\u13BB',
		43916: '\u13BC',
		43917: '\u13BD',
		43918: '\u13BE',
		43919: '\u13BF',
		43920: '\u13C0',
		43921: '\u13C1',
		43922: '\u13C2',
		43923: '\u13C3',
		43924: '\u13C4',
		43925: '\u13C5',
		43926: '\u13C6',
		43927: '\u13C7',
		43928: '\u13C8',
		43929: '\u13C9',
		43930: '\u13CA',
		43931: '\u13CB',
		43932: '\u13CC',
		43933: '\u13CD',
		43934: '\u13CE',
		43935: '\u13CF',
		43936: '\u13D0',
		43937: '\u13D1',
		43938: '\u13D2',
		43939: '\u13D3',
		43940: '\u13D4',
		43941: '\u13D5',
		43942: '\u13D6',
		43943: '\u13D7',
		43944: '\u13D8',
		43945: '\u13D9',
		43946: '\u13DA',
		43947: '\u13DB',
		43948: '\u13DC',
		43949: '\u13DD',
		43950: '\u13DE',
		43951: '\u13DF',
		43952: '\u13E0',
		43953: '\u13E1',
		43954: '\u13E2',
		43955: '\u13E3',
		43956: '\u13E4',
		43957: '\u13E5',
		43958: '\u13E6',
		43959: '\u13E7',
		43960: '\u13E8',
		43961: '\u13E9',
		43962: '\u13EA',
		43963: '\u13EB',
		43964: '\u13EC',
		43965: '\u13ED',
		43966: '\u13EE',
		43967: '\u13EF',
		64256: 'ff',
		64257: 'fi',
		64258: 'fl',
		64259: 'ffi',
		64260: 'ffl',
		64261: 'st',
		64262: 'st',
		64275: '\u0574\u0576',
		64276: '\u0574\u0565',
		64277: '\u0574\u056B',
		64278: '\u057E\u0576',
		64279: '\u0574\u056D'
	};

	const asciiPunctuation = /^[!"#$%&'()*+,./:;<=>?@[\\\]^_`{|}~-]$/;
	function decodeEntity(value) {
		if (value[1] !== '#') {
			const name = value.slice(1, -1);
			return Object.hasOwn(namedEntities, name) ? namedEntities[name] : value;
		}
		const hexadecimal = value[2]?.toLowerCase() === 'x';
		const number = Number.parseInt(value.slice(hexadecimal ? 3 : 2, -1), hexadecimal ? 16 : 10);
		return number === 0 || number > 0x10FFFF || number >= 0xD800 && number <= 0xDFFF ? '\uFFFD' : String.fromCodePoint(number);
	}
	const backslashEscape = /\\[!"#$%&'()*+,./:;<=>?@[\\\]^_`{|}~-]/;
	const characterEntity = /&(?:#[Xx][\dA-Fa-f]{1,6}|#\d{1,7}|[A-Za-z][\dA-Za-z]{1,31});/;
	const escapeOrEntity = new RegExp(`${backslashEscape.source}|${characterEntity.source}`, 'g');
	const everyEntity = new RegExp(characterEntity.source, 'g');
	function decodeString(value) {
		return value.replaceAll(escapeOrEntity, match => {
			return match[0] === '\\' ? match.slice(1) : decodeEntity(match);
		});
	}
	function decodeEntities(value) {
		return value.replaceAll(everyEntity, match => decodeEntity(match));
	}
	function exceedsLabelLength(label) {
		return label.length > 999 && [...label].length > 999;
	}
	function normalizeReference(label) {
		return Array.from(label.replaceAll(/[\p{Zs}\t\n\r\f]+/gu, ' ').replaceAll(/^ | $/g, ''), character => {
			return unicodeCaseFolding[character.codePointAt(0) ?? 0] ?? character.toLowerCase();
		}).join('');
	}
	const maxDestinationNesting = 32;
	function isEscapedPunctuation(text, cursor) {
		return text[cursor] === '\\' && asciiPunctuation.test(text[cursor + 1] ?? '');
	}
	function isDestinationBoundary(character, nesting) {
		const code = character.codePointAt(0) ?? 0;
		return code <= 32 || code === 127 || character === ')' && nesting === 0;
	}
	function scanDestination(text, start) {
		if (text[start] === '<') {
			return scanAngleDestination(text, start);
		}
		let cursor = start;
		let nesting = 0;
		while (cursor < text.length) {
			const character = text[cursor];
			if (isEscapedPunctuation(text, cursor)) {
				cursor += 2;
				continue;
			}
			if (isDestinationBoundary(character, nesting)) {
				break;
			}
			if (character === '(') {
				nesting++;
				if (nesting > maxDestinationNesting) {
					return null;
				}
			}
			if (character === ')') {
				nesting--;
			}
			cursor++;
		}
		return nesting === 0 && cursor > start ? {
			value: decodeString(text.slice(start, cursor)),
			end: cursor
		} : null;
	}
	function scanAngleDestination(text, start) {
		let cursor = start + 1;
		while (cursor < text.length) {
			if (text[cursor] === '>') {
				return {
					value: decodeString(text.slice(start + 1, cursor)),
					end: cursor + 1
				};
			}
			if (text[cursor] === '<' || text[cursor] === '\n') {
				return null;
			}
			cursor += text[cursor] === '\\' && asciiPunctuation.test(text[cursor + 1] ?? '') ? 2 : 1;
		}
		return null;
	}
	function scanTitle(text, start) {
		const opening = text[start];
		if (opening !== '"' && opening !== "'" && opening !== '(') {
			return null;
		}
		const closing = opening === '(' ? ')' : opening;
		const blankLine = /[\t ]*\n/y;
		let cursor = start + 1;
		while (cursor < text.length) {
			if (text[cursor] === closing) {
				return {
					value: decodeString(text.slice(start + 1, cursor)),
					end: cursor + 1
				};
			}
			if (opening === '(' && text[cursor] === '(') {
				return null;
			}
			blankLine.lastIndex = cursor + 1;
			if (text[cursor] === '\n' && blankLine.test(text)) {
				return null;
			}
			cursor += isEscapedPunctuation(text, cursor) ? 2 : 1;
		}
		return null;
	}

	class SourceText {
		text;
		#segments;
		#emptyOffset;
		#continuousWithinLines;
		constructor(segments, emptyOffset = 0) {
			const indexed = [];
			const parts = [];
			let offset = 0;
			let continuous = true;
			for (const segment of segments) {
				if (segment.text.length === 0) {
					continue;
				}
				const previous = indexed[indexed.length - 1];
				if (continuous && previous !== undefined && !previous.text.endsWith('\n') && !segment.text.startsWith('\n')) {
					continuous = (previous.end ?? previous.start + previous.text.length) === segment.start;
				}
				indexed.push({
					...segment,
					offset
				});
				parts.push(segment.text);
				offset += segment.text.length;
			}
			this.#emptyOffset = segments[0]?.start ?? emptyOffset;
			this.#segments = indexed;
			this.text = parts.join('');
			this.#continuousWithinLines = continuous;
		}
		get segments() {
			return this.#segments;
		}
		get continuousWithinLines() {
			return this.#continuousWithinLines;
		}
		#find(offset, end) {
			let left = 0;
			let right = this.#segments.length - 1;
			while (left < right) {
				const middle = Math.ceil((left + right) / 2);
				const before = this.#segments[middle].offset;
				if (before < offset || !end && before === offset) {
					left = middle;
				} else {
					right = middle - 1;
				}
			}
			return left;
		}
		#position(offset, end) {
			if (this.#segments.length === 0) {
				return this.#emptyOffset;
			}
			const segment = this.#segments[this.#find(offset, end)];
			const local = Math.min(Math.max(offset - segment.offset, 0), segment.text.length);
			if (local === segment.text.length) {
				return segment.end ?? segment.start + local;
			}
			const originalLength = (segment.end ?? segment.start + segment.text.length) - segment.start;
			return segment.start + Math.min(local, originalLength);
		}
		range(start, end) {
			const sourceStart = this.#position(start, false);
			return {
				start: sourceStart,
				end: start === end ? sourceStart : this.#position(end, true)
			};
		}
		rangeStart(start) {
			return this.#position(start, false);
		}
		rangeEnd(start, end) {
			return start === end ? this.#position(start, false) : this.#position(end, true);
		}
		slice(start, end = this.text.length) {
			if (start <= 0 && end >= this.text.length) {
				return this;
			}
			const result = [];
			if (start < end && this.#segments.length > 0) {
				for (let i = this.#find(start, false); i < this.#segments.length; i++) {
					const segment = this.#segments[i];
					if (segment.offset >= end) {
						break;
					}
					const from = Math.max(start, segment.offset);
					const to = Math.min(end, segment.offset + segment.text.length);
					result.push({
						text: segment.text.slice(from - segment.offset, to - segment.offset),
						start: this.#position(from, false),
						end: this.#position(to, true)
					});
				}
			}
			return new SourceText(result, this.#position(start, false));
		}
	}

	function readLines(source) {
		const lines = [];
		let start = 0;
		while (start < source.length) {
			let end = start;
			while (end < source.length && source[end] !== '\n' && source[end] !== '\r') {
				end++;
			}
			let newlineEnd = end;
			if (source[newlineEnd] === '\r') {
				newlineEnd++;
			}
			if (source[newlineEnd] === '\n') {
				newlineEnd++;
			}
			lines.push({
				source: new SourceText([{
					text: source.slice(start, end).replaceAll('\0', '\uFFFD'),
					start
				}]),
				column: 0,
				start,
				end,
				newlineEnd
			});
			start = newlineEnd;
		}
		return lines;
	}
	function indentation(text, base = 0) {
		let column = base;
		for (const char of text) {
			if (char === ' ') {
				column++;
			} else if (char === '\t') {
				column += 4 - column % 4;
			} else {
				break;
			}
		}
		return column - base;
	}
	function stripIndent(text, count, base = 0) {
		let index = 0;
		let column = base;
		while (index < text.length && column < base + count && (text[index] === ' ' || text[index] === '\t')) {
			column += text[index] === '\t' ? 4 - column % 4 : 1;
			index++;
		}
		return ' '.repeat(column - base - count > 0 ? column - base - count : 0) + text.slice(index);
	}
	function stripColumns(line, count) {
		let index = 0;
		let column = line.column;
		const text = line.source.text;
		while (index < text.length && column < line.column + count && (text[index] === ' ' || text[index] === '\t')) {
			column += text[index] === '\t' ? 4 - column % 4 : 1;
			index++;
		}
		let source = line.source.slice(index);
		if (column > line.column + count) {
			const tabEnd = line.source.range(index - 1, index).end;
			source = new SourceText([{
				text: ' '.repeat(column - line.column - count),
				start: tabEnd,
				end: tabEnd
			}, ...source.segments]);
		}
		return {
			...line,
			source,
			column: Math.min(column, line.column + count)
		};
	}
	function structureText(line) {
		return expandIndentTabs(line).source.text;
	}
	function expandIndentTabs(line) {
		let source = line.source;
		let index = 0;
		let column = line.column;
		while (index < source.text.length && column - line.column < 4) {
			if (source.text[index] === ' ') {
				column++;
				index++;
				continue;
			}
			if (source.text[index] !== '\t') {
				break;
			}
			const width = 4 - column % 4;
			const range = source.range(index, index + 1);
			source = new SourceText([...source.slice(0, index).segments, {
				text: ' '.repeat(width),
				start: range.start,
				end: range.end
			}, ...source.slice(index + 1).segments]);
			column += width;
			index += width;
		}
		return source === line.source ? line : {
			...line,
			source
		};
	}
	function sliceLine(line, offset) {
		let column = line.column;
		for (const character of line.source.text.slice(0, offset)) {
			column += character === '\t' ? 4 - column % 4 : 1;
		}
		return {
			...line,
			source: line.source.slice(offset),
			column
		};
	}
	function joinLines(lines) {
		const segments = [];
		for (let index = 0; index < lines.length; index++) {
			const line = lines[index];
			segments.push(...line.source.segments);
			if (index < lines.length - 1) {
				segments.push({
					text: '\n',
					start: line.end,
					end: line.newlineEnd
				});
			}
		}
		return new SourceText(segments);
	}
	function isBlank(line) {
		return /^[\t ]*$/.test(line.source.text);
	}
	function removeListMarker(line, offset, padding) {
		const range = line.source.range(0, offset);
		const source = new SourceText([{
			text: ' '.repeat(offset),
			start: range.start,
			end: range.end
		}, ...line.source.slice(offset).segments]);
		return stripColumns({
			...line,
			source
		}, offset + padding);
	}

	function listMarker(text, base = 0) {
		if (!startsBlock(text, '*+-0123456789')) {
			return null;
		}
		const match = /^( {0,3})([*+-]|\d{1,9}[).])(?=[\t ]|$)/.exec(text);
		if (!match) {
			return null;
		}
		const marker = match[2];
		const ordered = marker.length > 1;
		let end = match[0].length;
		let column = base + end;
		while (text[end] === ' ' || text[end] === '\t') {
			column += text[end] === '\t' ? 4 - column % 4 : 1;
			end++;
		}
		const spaces = column - base - match[0].length;
		const padding = spaces > 0 && spaces <= 4 && end < text.length ? spaces : 1;
		return {
			ordered,
			start: ordered ? Number.parseInt(marker, 10) : null,
			marker: ordered ? marker[marker.length - 1] : marker,
			indent: match[1].length,
			contentOffset: match[0].length,
			padding
		};
	}
	function thematicBreak(text) {
		if (!startsBlock(text, '*-_')) {
			return false;
		}
		return /^ {0,3}(?:\*[\t ]*){3,}$/.test(text) || /^ {0,3}(?:-[\t ]*){3,}$/.test(text) || /^ {0,3}(?:_[\t ]*){3,}$/.test(text);
	}
	function fence(text) {
		if (!startsBlock(text, '`~')) {
			return null;
		}
		const match = /^ {0,3}(`{3,}|~{3,})([^\n\r]*)$/.exec(text);
		return match && !(match[1][0] === '`' && match[2].includes('`')) ? match : null;
	}
	const BLOCK_TAGS = new Set(('address article aside base basefont blockquote body caption center col colgroup dd ' + 'details dialog dir div dl dt fieldset figcaption figure footer form frame frameset h1 h2 h3 h4 h5 h6 ' + 'head header hr html iframe legend li link main menu menuitem nav noframes ol optgroup option p param ' + 'search section summary table tbody td tfoot th thead title tr track ul').split(' '));
	function htmlBlockType(text) {
		if (!startsBlock(text, '<')) {
			return 0;
		}
		const value = text.replace(/^ {0,3}/, '');
		if (/^<(script|pre|style|textarea)(?=[\s>]|$)/i.test(value)) {
			return 1;
		}
		if (value.startsWith('<!--')) {
			return 2;
		}
		if (value.startsWith('<?')) {
			return 3;
		}
		if (/^<![A-Z]/.test(value)) {
			return 4;
		}
		if (value.startsWith('<![CDATA[')) {
			return 5;
		}
		const tag = /^<\/?([A-Za-z][\dA-Za-z-]*)(?=[\s/>]|$)/.exec(value);
		if (tag && BLOCK_TAGS.has(tag[1].toLowerCase())) {
			return 6;
		}
		if (/^<\/[A-Za-z][\dA-Za-z-]*[\t ]*>[\t ]*$/.test(value)) {
			return 7;
		}
		if (completeOpenTag(value)) {
			return 7;
		}
		return 0;
	}
	const whitespacePattern = /[\t ]+/y;
	const closingPattern = /\/?>[\t ]*$/y;
	const attributePattern = /[:A-Z_a-z][\w.:-]*/y;
	const assignmentPattern = /[\t ]*=[\t ]*/y;
	const unquotedValuePattern = /[^\s"'<=>`]+/y;
	function completeOpenTag(value) {
		const name = /^<[A-Za-z][\dA-Za-z-]*/.exec(value);
		if (!name) {
			return false;
		}
		let position = name[0].length;
		while (position < value.length) {
			whitespacePattern.lastIndex = position;
			const whitespace = whitespacePattern.exec(value);
			if (whitespace) {
				position += whitespace[0].length;
			}
			closingPattern.lastIndex = position;
			if (closingPattern.test(value)) {
				return true;
			}
			if (!whitespace) {
				return false;
			}
			attributePattern.lastIndex = position;
			const attribute = attributePattern.exec(value);
			if (!attribute) {
				return false;
			}
			position += attribute[0].length;
			assignmentPattern.lastIndex = position;
			const assignment = assignmentPattern.exec(value);
			if (assignment) {
				position += assignment[0].length;
				const end = attributeValueEnd(value, position);
				if (main_core.Type.isNull(end)) {
					return false;
				}
				position = end;
			}
		}
		return false;
	}
	function opensBlock(text) {
		if (!startsBlock(text, '>#*+-_`~<0123456789') || indentation(text) >= 4) {
			return false;
		}
		if (/^ {0,3}>/.test(text) || /^ {0,3}#{1,6}(?:[\t ]|$)/.test(text) || thematicBreak(text) || !main_core.Type.isNull(fence(text))) {
			return true;
		}
		return htmlBlockType(text) > 0 || !main_core.Type.isNull(listMarker(text));
	}
	function interruptsParagraph(text) {
		if (!opensBlock(text)) {
			return false;
		}
		const htmlType = htmlBlockType(text);
		if (htmlType > 0) {
			return htmlType < 7;
		}
		const marker = listMarker(text);
		return main_core.Type.isNull(marker) || (!marker.ordered || marker.start === 1) && text.slice(marker.contentOffset).trim().length > 0;
	}
	function startsBlock(text, markers) {
		let offset = 0;
		while (offset < 3 && text[offset] === ' ') {
			offset++;
		}
		return offset < text.length && markers.includes(text[offset]);
	}
	function attributeValueEnd(value, position) {
		const quote = value[position];
		if (quote === '"' || quote === "'") {
			const end = value.indexOf(quote, position + 1);
			return end < 0 ? null : end + 1;
		}
		unquotedValuePattern.lastIndex = position;
		const unquoted = unquotedValuePattern.exec(value);
		return unquoted ? position + unquoted[0].length : null;
	}

	function splitCells(text) {
		const cells = [];
		let start = 0;
		let escaped = false;
		for (let cursor = 0; cursor < text.length; cursor++) {
			const character = text[cursor];
			if (character === '|' && !escaped) {
				cells.push(trimCell(text, start, cursor));
				start = cursor + 1;
			}
			escaped = character === '\\' && !escaped;
		}
		cells.push(trimCell(text, start, text.length));
		if (text.trimStart().startsWith('|')) {
			cells.shift();
		}
		if (start === text.trimEnd().length) {
			cells.pop();
		}
		return cells;
	}
	function trimCell(text, start, end) {
		let from = start;
		let to = end;
		while (from < to && /[\t ]/.test(text[from])) {
			from++;
		}
		while (to > from && /[\t ]/.test(text[to - 1])) {
			to--;
		}
		return {
			start: from,
			end: to
		};
	}
	function tableAlignment(lines, index) {
		const header = lines[index];
		const delimiter = lines[index + 1];
		if (!delimiter || delimiter.lazy) {
			return null;
		}
		const headerText = structureText(header);
		const delimiterText = structureText(delimiter);
		if (indentation(headerText, header.column) >= 4 || indentation(delimiterText, delimiter.column) >= 4) {
			return null;
		}
		return tableAlignmentFromText(headerText, delimiterText);
	}
	function tableAlignmentFromText(header, text) {
		if (/^ {0,3}-+[\t ]*$/.test(text)) {
			return null;
		}
		const cells = splitCells(text);
		if (cells.length === 0 || cells.length !== splitCells(header).length) {
			return null;
		}
		const align = [];
		for (const cell of cells) {
			const value = text.slice(cell.start, cell.end);
			if (!/^:?-+:?$/.test(value)) {
				return null;
			}
			align.push(cellAlignment(value));
		}
		return align;
	}
	function cellAlignment(value) {
		if (value.startsWith(':')) {
			return value.endsWith(':') ? 'center' : 'left';
		}
		return value.endsWith(':') ? 'right' : null;
	}
	function cellSource(source) {
		const segments = [];
		let start = 0;
		for (let cursor = 0; cursor < source.text.length - 1; cursor++) {
			if (source.text[cursor] !== '\\') {
				continue;
			}
			if (source.text[cursor + 1] === '|') {
				segments.push(...source.slice(start, cursor).segments);
				start = cursor + 1;
			}
			cursor++;
		}
		segments.push(...source.slice(start).segments);
		return new SourceText(segments, source.range(0, 0).start);
	}
	function createRow(line, width, header, context, depth) {
		const children = [];
		const row = context.factory.create({
			type: 'tableRow',
			header,
			range: line.source.range(0, line.source.text.length),
			children
		}, depth);
		const cells = splitCells(line.source.text);
		for (let index = 0; index < width; index++) {
			const bounds = cells[index];
			const source = bounds ? line.source.slice(bounds.start, bounds.end) : new SourceText([], line.end);
			const cell = context.factory.create({
				type: 'tableCell',
				range: source.range(0, source.text.length),
				children: []
			}, depth + 1);
			children.push(cell);
			context.pending.push({
				target: cell,
				source: cellSource(source),
				depth: depth + 2
			});
		}
		return row;
	}
	function continuesTable(line) {
		return !isBlank(line) && indentation(line.source.text, line.column) < 4 && !opensBlock(line.source.text);
	}
	function readTable(lines, index, align, context, depth) {
		const children = [];
		const node = context.factory.create({
			type: 'table',
			range: {
				start: lines[index].source.range(0, 0).start,
				end: lines[index + 1].end
			},
			align,
			children
		}, depth);
		children.push(createRow(lines[index], align.length, true, context, depth + 1));
		let cursor = index + 2;
		while (cursor < lines.length && continuesTable(lines[cursor])) {
			children.push(createRow(lines[cursor], align.length, false, context, depth + 1));
			node.range.end = lines[cursor].end;
			cursor++;
		}
		return {
			node,
			next: cursor
		};
	}

	class ParagraphContinuation {
		#paragraph = false;
		#fence = null;
		#htmlType = 0;
		#table = false;
		#tableHeader = null;
		#prefixes = [];
		#context;
		#depth;
		constructor(context, depth) {
			this.#context = context;
			this.#depth = depth;
		}
		get active() {
			return this.#paragraph;
		}
		get leafOpen() {
			return !main_core.Type.isNull(this.#fence) || this.#htmlType > 0;
		}
		get keepsBlankLine() {
			return !main_core.Type.isNull(this.#fence) || this.#htmlType > 0 && this.#htmlType < 6;
		}
		accept(value, column = 0) {
			const line = {
				text: value,
				column
			};
			if (this.#continueTable(line)) {
				return;
			}
			if (!main_core.Type.isNull(this.#fence) || this.#htmlType > 0) {
				const kept = this.#continuePrefixes(line);
				if (!main_core.Type.isNull(kept)) {
					this.#continueLeaf(kept.text);
					return;
				}
				this.#fence = null;
				this.#htmlType = 0;
			}
			const content = this.#openPrefixes(line);
			const open = fence(content.text);
			if (open) {
				this.#fence = open[1];
				this.#paragraph = false;
				return;
			}
			const html = htmlBlockType(content.text);
			if (html > 0 && (html < 7 || !this.#paragraph)) {
				this.#htmlType = endsHtmlBlock(content.text, html) ? 0 : html;
				this.#paragraph = false;
				return;
			}
			this.#paragraph = this.#continuesParagraph(content);
			this.#tableHeader = this.#paragraph && indentation(content.text, content.column) < 4 ? content.text : null;
		}
		#continuesParagraph(content) {
			if (/^[\t ]*$/.test(content.text) || interruptsParagraph(content.text)) {
				return false;
			}
			if (this.#paragraph) {
				return !/^ {0,3}(?:=+|-+)[\t ]*$/.test(content.text);
			}
			return indentation(content.text, content.column) < 4;
		}
		#continueTable(line) {
			const content = this.#continuePrefixes(line);
			const indent = main_core.Type.isNull(content) ? 0 : indentation(content.text, content.column);
			const opens = this.#paragraph && !main_core.Type.isNull(this.#tableHeader) && !main_core.Type.isNull(content) && indent < 4 && !main_core.Type.isNull(tableAlignmentFromText(this.#tableHeader, content.text));
			const continues = this.#table && !main_core.Type.isNull(content) && !/^[\t ]*$/.test(content.text) && indent < 4 && !opensBlock(content.text);
			this.#tableHeader = null;
			this.#table = opens || continues;
			if (this.#table) {
				this.#paragraph = false;
			}
			return this.#table;
		}
		#openPrefixes(line) {
			let {
				text,
				column
			} = line;
			let depth = this.#depth;
			this.#prefixes = [];
			while (text.length > 0) {
				const quote = /^ {0,3}>/.exec(text);
				if (quote) {
					this.#context.factory.checkDepth(depth++);
					this.#prefixes.push({
						kind: 'quote'
					});
					({
						text,
						column
					} = stripQuoteMarker(text, column, quote[0].length));
					continue;
				}
				const marker = listMarker(text, column);
				if (marker && !thematicBreak(text) && (!this.#paragraph || interruptsParagraph(text))) {
					this.#context.factory.checkDepth(depth + 1);
					depth += 2;
					const indent = marker.contentOffset + marker.padding;
					this.#prefixes.push({
						kind: 'list',
						indent
					});
					text = stripIndent(text.slice(marker.contentOffset), marker.padding, column + marker.contentOffset);
					column += indent;
					continue;
				}
				break;
			}
			return {
				text,
				column
			};
		}
		#continuePrefixes(line) {
			let {
				text,
				column
			} = line;
			for (const prefix of this.#prefixes) {
				if (prefix.kind === 'quote') {
					const quote = /^ {0,3}>/.exec(text);
					if (!quote) {
						return null;
					}
					({
						text,
						column
					} = stripQuoteMarker(text, column, quote[0].length));
				} else {
					if (!/^[\t ]*$/.test(text) && indentation(text, column) < prefix.indent) {
						return null;
					}
					text = stripIndent(text, prefix.indent, column);
					column += prefix.indent;
				}
			}
			return {
				text,
				column
			};
		}
		#continueLeaf(text) {
			this.#paragraph = false;
			if (!main_core.Type.isNull(this.#fence)) {
				const close = /^ {0,3}(`+|~+)[\t ]*$/.exec(text);
				if (close && close[1][0] === this.#fence[0] && close[1].length >= this.#fence.length) {
					this.#fence = null;
				}
			} else if (endsHtmlBlock(text, this.#htmlType) || this.#htmlType >= 6 && /^[\t ]*$/.test(text)) {
				this.#htmlType = 0;
			}
		}
	}
	function stripQuoteMarker(text, column, length) {
		const rest = text.slice(length);
		const marked = column + length;
		if (rest[0] !== ' ' && rest[0] !== '\t') {
			return {
				text: rest,
				column: marked
			};
		}
		return {
			text: stripIndent(rest, 1, marked),
			column: marked + 1
		};
	}
	function endsHtmlBlock(text, type) {
		switch (type) {
			case 1:
				return /<\/(?:script|pre|style|textarea)>/i.test(text);
			case 2:
				return text.includes('-->');
			case 3:
				return text.includes('?>');
			case 4:
				return text.includes('>');
			case 5:
				return text.includes(']]>');
			default:
				return false;
		}
	}

	function readDefinitions(source, context) {
		const text = source.text;
		let consumed = 0;
		while (consumed < text.length) {
			const label = readLabel(text, consumed);
			if (!label) {
				break;
			}
			let position = label.end;
			while (position < text.length && /[\t\n ]/.test(text[position])) {
				position++;
			}
			const destination = scanDestination(text, position);
			if (!destination) {
				break;
			}
			const title = readTitle(text, destination.end);
			if (!title) {
				break;
			}
			const definitionStart = consumed;
			const definition = context.factory.definition({
				label: label.label,
				identifier: label.identifier,
				destination: destination.value,
				title: title.value,
				range: source.range(definitionStart, title.end)
			});
			context.definitions.push(definition);
			if (!context.references.has(label.identifier)) {
				context.references.set(label.identifier, definition);
			}
			consumed = title.end + Number(text[title.end] === '\n');
		}
		return consumed;
	}
	function readLabel(text, start) {
		let position = skipHorizontalSpace(text, start);
		if (text[position] !== '[') {
			return null;
		}
		const labelStart = ++position;
		let length = 0;
		while (position < text.length && length <= 999) {
			if (text[position] === '\\' && position + 1 < text.length) {
				position += 2;
				length += 2;
				continue;
			}
			if (text[position] === '[' || text[position] === ']') {
				break;
			}
			position += (text.codePointAt(position) ?? 0) > 0xFFFF ? 2 : 1;
			length++;
		}
		if (length > 999 || text[position] !== ']' || text[position + 1] !== ':') {
			return null;
		}
		const label = text.slice(labelStart, position);
		const identifier = normalizeReference(label);
		return identifier ? {
			label,
			identifier,
			end: position + 2
		} : null;
	}
	function readTitle(text, destinationEnd) {
		let position = skipHorizontalSpace(text, destinationEnd);
		const lineEnd = position === text.length || text[position] === '\n';
		const fallback = lineEnd ? {
			value: null,
			end: position
		} : null;
		if (position === destinationEnd && text[position] !== '\n') {
			return fallback;
		}
		if (text[position] === '\n') {
			position = skipHorizontalSpace(text, position + 1);
		}
		const candidate = scanTitle(text, position);
		if (!candidate) {
			return fallback;
		}
		position = skipHorizontalSpace(text, candidate.end);
		return position === text.length || text[position] === '\n' ? {
			value: candidate.value,
			end: position
		} : fallback;
	}
	function skipHorizontalSpace(text, start) {
		let position = start;
		while (text[position] === ' ' || text[position] === '\t') {
			position++;
		}
		return position;
	}

	function itemLineKind(line, contentIndent, continuation) {
		if (!line.lazy && indentation(line.source.text, line.column) >= contentIndent) {
			return 'content';
		}
		return continuation.active && (line.lazy || !opensBlock(line.source.text)) ? 'lazy' : 'outside';
	}
	class ItemIndent {
		value;
		#nestable;
		constructor(marker, relaxed) {
			this.value = marker.contentOffset + marker.padding;
			this.#nestable = relaxed && marker.ordered ? marker : null;
		}
		kindOf(line, continuation) {
			const kind = itemLineKind(expandIndentTabs(line), this.value, continuation);
			if (kind === 'content' || main_core.Type.isNull(this.#nestable) || line.lazy) {
				return kind;
			}
			const nested = this.#nestedIndent(line, this.#nestable, continuation);
			if (main_core.Type.isNull(nested)) {
				return kind;
			}
			this.value = nested;
			this.#nestable = null;
			return 'content';
		}
		#nestedIndent(line, marker, continuation) {
			const indent = indentation(line.source.text, line.column);
			if (continuation.leafOpen || indent < marker.indent + 2 || indent >= this.value) {
				return null;
			}
			const text = structureText(stripColumns(line, indent));
			const nested = listMarker(text);
			const opens = !main_core.Type.isNull(nested) && !thematicBreak(text) && (!nested.ordered || nested.start === 1);
			return opens && (!continuation.active || interruptsParagraph(text)) ? indent : null;
		}
	}

	class BlockFrame {
		lines;
		index = 0;
		depth;
		blocks;
		onComplete;
		taskItem;
		constructor(lines, depth, blocks, onComplete) {
			this.lines = lines;
			this.depth = depth;
			this.blocks = blocks;
			this.onComplete = onComplete;
		}
		advance() {
			return this.index++;
		}
		retreatAsText() {
			this.index--;
			this.lines[this.index] = {
				...this.lines[this.index],
				lazy: true
			};
		}
	}
	function parseBlocks(source, context) {
		const blocks = [];
		const stack = [new BlockFrame(readLines(source), 1, blocks)];
		while (stack.length > 0) {
			const frame = stack[stack.length - 1];
			if (frame.index >= frame.lines.length) {
				frame.onComplete?.();
				stack.pop();
				continue;
			}
			if (isBlank(frame.lines[frame.index])) {
				frame.advance();
				continue;
			}
			context.factory.checkDepth(frame.depth);
			const children = readBlock(frame, context);
			for (let index = children.length - 1; index >= 0; index--) {
				stack.push(children[index]);
			}
		}
		return blocks;
	}
	function readBlock(frame, context) {
		const line = frame.lines[frame.index];
		if (line.lazy) {
			readParagraph(frame, context);
			return [];
		}
		const text = structureText(line);
		const openFence = fence(text);
		const heading = /^ {0,3}(#{1,6})(?:[\t ]+|$)/.exec(text);
		if (openFence) {
			readFence(frame, context, openFence);
		} else if (heading) {
			readHeading(frame, context, heading);
		} else if (thematicBreak(text)) {
			const start = line.source.range(0, 0).start;
			frame.blocks.push(context.factory.create({
				type: 'thematicBreak',
				range: {
					start,
					end: line.end
				}
			}, frame.depth));
			frame.advance();
		} else if (/^ {0,3}>/.test(text)) {
			return [readQuote(frame, context)];
		} else {
			const marker = listMarker(text, line.column);
			if (marker) {
				return readList(frame, context, marker);
			}
			const indent = indentation(text, line.column);
			const htmlType = indent < 4 ? htmlBlockType(text) : 0;
			if (htmlType > 0) {
				readHtml(frame, context, htmlType);
			} else if (indent >= 4) {
				readIndentedCode(frame, context);
			} else {
				readParagraph(frame, context);
			}
		}
		return [];
	}
	function readFence(frame, context, opening) {
		const line = frame.lines[frame.advance()];
		const start = line.source.range(0, 0).start;
		const indent = indentation(line.source.text, line.column);
		const content = [];
		const marker = opening[1];
		const info = decodeString(trimSpacesAndTabs(opening[2]));
		let end = line.end;
		while (frame.index < frame.lines.length) {
			const current = frame.lines[frame.advance()];
			end = current.end;
			const close = /^ {0,3}(`+|~+)[\t ]*$/.exec(structureText(current));
			if (close && close[1][0] === marker[0] && close[1].length >= marker.length) {
				break;
			}
			content.push(stripColumns(current, indent).source.text, '\n');
		}
		frame.blocks.push(context.factory.create({
			type: 'codeBlock',
			range: {
				start,
				end
			},
			value: content.join(''),
			info,
			language: info.split(/[\t\n ]/)[0] || null
		}, frame.depth));
	}
	function trimSpacesAndTabs(text) {
		let start = 0;
		let end = text.length;
		while (start < end && (text[start] === ' ' || text[start] === '\t')) {
			start++;
		}
		while (end > start && (text[end - 1] === ' ' || text[end - 1] === '\t')) {
			end--;
		}
		return text.slice(start, end);
	}
	function readHeading(frame, context, heading) {
		const line = expandIndentTabs(frame.lines[frame.advance()]);
		const text = line.source.text;
		const start = line.source.range(0, 0).start;
		let contentEnd = text.length;
		while (contentEnd > heading[0].length && /[\t ]/.test(text[contentEnd - 1])) {
			contentEnd--;
		}
		let markerStart = contentEnd;
		while (markerStart > heading[0].length && text[markerStart - 1] === '#') {
			markerStart--;
		}
		if (markerStart < contentEnd && (markerStart === heading[0].length || /[\t ]/.test(text[markerStart - 1]))) {
			contentEnd = markerStart;
			while (contentEnd > heading[0].length && /[\t ]/.test(text[contentEnd - 1])) {
				contentEnd--;
			}
		}
		const node = context.factory.create({
			type: 'heading',
			range: {
				start,
				end: line.end
			},
			level: heading[1].length,
			children: []
		}, frame.depth);
		context.pending.push({
			target: node,
			source: line.source.slice(heading[0].length, contentEnd),
			depth: frame.depth + 1
		});
		frame.blocks.push(node);
	}
	function readQuote(frame, context) {
		const line = frame.lines[frame.index];
		const start = line.source.range(0, 0).start;
		const content = [];
		const continuation = new ParagraphContinuation(context, frame.depth + 1);
		let end = line.end;
		while (frame.index < frame.lines.length) {
			const current = expandIndentTabs(frame.lines[frame.index]);
			const prefix = /^ {0,3}> ?/.exec(current.source.text);
			if (prefix) {
				const tabAfterMarker = prefix[0].endsWith('>') && current.source.text[prefix[0].length] === '\t';
				let stripped = sliceLine(current, prefix[0].length);
				if (tabAfterMarker) {
					stripped = stripColumns(stripped, 1);
				}
				content.push(stripped);
				continuation.accept(structureText(stripped), stripped.column);
			} else if (continuation.active && !isBlank(current) && !opensBlock(current.source.text)) {
				content.push({
					...frame.lines[frame.index],
					lazy: true
				});
			} else {
				break;
			}
			end = current.end;
			frame.advance();
		}
		const children = [];
		frame.blocks.push(context.factory.create({
			type: 'blockquote',
			range: {
				start,
				end
			},
			children
		}, frame.depth));
		return new BlockFrame(content, frame.depth + 1, children);
	}
	function readList(frame, context, marker) {
		const first = frame.lines[frame.index];
		const start = first.source.range(0, 0).start;
		const children = [];
		const node = context.factory.create({
			type: 'list',
			range: {
				start,
				end: first.end
			},
			ordered: marker.ordered,
			start: marker.start,
			tight: true,
			children
		}, frame.depth);
		const tasks = [];
		while (frame.index < frame.lines.length) {
			const line = expandIndentTabs(frame.lines[frame.index]);
			const itemMarker = listMarker(line.source.text, line.column);
			if (!itemMarker || itemMarker.marker !== marker.marker || itemMarker.ordered !== marker.ordered || thematicBreak(line.source.text)) {
				break;
			}
			const itemStart = line.source.range(0, 0).start;
			const content = readItemContent(frame, context, itemMarker);
			const itemBlocks = [];
			const item = context.factory.create({
				type: 'listItem',
				range: {
					start: itemStart,
					end: content.end
				},
				checked: null,
				children: itemBlocks
			}, frame.depth + 1);
			children.push(item);
			node.range.end = content.end;
			const next = frame.index < frame.lines.length ? listMarker(structureText(frame.lines[frame.index])) : null;
			if (content.blank && next && next.marker === marker.marker && next.ordered === marker.ordered) {
				node.tight = false;
			}
			const childFrame = new BlockFrame(content.lines, frame.depth + 2, itemBlocks, () => {
				if (itemIsLoose(content.lines, itemBlocks, children[children.length - 1] === item)) {
					node.tight = false;
				}
			});
			childFrame.taskItem = item;
			tasks.push(childFrame);
		}
		frame.blocks.push(node);
		return tasks;
	}
	function readItemContent(frame, context, marker) {
		const first = expandIndentTabs(frame.lines[frame.advance()]);
		const contentIndent = new ItemIndent(marker, context.relaxedOrderedNesting);
		const firstContent = removeListMarker(first, marker.contentOffset, marker.padding);
		const lines = [firstContent];
		const continuation = new ParagraphContinuation(context, frame.depth + 2);
		continuation.accept(structureText(firstContent), firstContent.column);
		let blank = false;
		let end = first.end;
		while (frame.index < frame.lines.length) {
			const current = frame.lines[frame.index];
			if (isBlank(current)) {
				const consumed = continuation.keepsBlankLine;
				blank = !consumed;
				if (lines.length === 1 && isBlank(firstContent)) {
					skipBlankLines(frame);
					break;
				}
				lines.push(stripColumns(current, contentIndent.value));
				if (consumed) {
					end = current.end;
				}
				continuation.accept('');
				frame.advance();
				continue;
			}
			const kind = contentIndent.kindOf(current, continuation);
			if (kind === 'outside') {
				break;
			}
			if (kind === 'content') {
				const stripped = stripColumns(current, contentIndent.value);
				lines.push(stripped);
				continuation.accept(structureText(stripped), stripped.column);
				blank = false;
			} else {
				lines.push({
					...current,
					lazy: true
				});
			}
			end = current.end;
			frame.advance();
		}
		return {
			lines,
			end,
			blank
		};
	}
	function itemIsLoose(lines, blocks, last) {
		let gap = 0;
		for (let child = 1; child < blocks.length; child++) {
			const previousEnd = blocks[child - 1].range.end;
			const nextStart = blocks[child].range.start;
			while (gap < lines.length && lines[gap].end <= nextStart) {
				const entry = lines[gap++];
				if (isBlank(entry) && entry.start >= previousEnd) {
					return true;
				}
			}
		}
		if (last || blocks.length === 0) {
			return false;
		}
		const contentEnd = blocks[blocks.length - 1].range.end;
		return lines.some(line => isBlank(line) && line.start >= contentEnd);
	}
	function readHtml(frame, context, htmlType) {
		const line = frame.lines[frame.index];
		const start = line.source.range(0, 0).start;
		const content = [];
		let end = line.end;
		while (frame.index < frame.lines.length) {
			const current = frame.lines[frame.index];
			if (htmlType >= 6 && isBlank(current)) {
				break;
			}
			content.push(current.source.text, '\n');
			end = current.end;
			frame.advance();
			if (endsHtmlBlock(current.source.text, htmlType)) {
				break;
			}
		}
		frame.blocks.push(context.factory.create({
			type: 'htmlBlock',
			range: {
				start,
				end
			},
			value: content.join('')
		}, frame.depth));
	}
	function readIndentedCode(frame, context) {
		const first = frame.lines[frame.index];
		const start = first.source.range(0, 0).start;
		const content = [];
		const blanks = [];
		let end = first.end;
		while (frame.index < frame.lines.length) {
			const line = frame.lines[frame.index];
			if (!isBlank(line) && indentation(line.source.text, line.column) < 4) {
				break;
			}
			frame.advance();
			const stripped = stripColumns(line, 4);
			if (isBlank(line)) {
				blanks.push(stripped);
				continue;
			}
			for (const blank of blanks) {
				content.push(blank);
			}
			blanks.length = 0;
			content.push(stripped);
			end = line.end;
		}
		frame.blocks.push(context.factory.create({
			type: 'codeBlock',
			range: {
				start,
				end
			},
			value: content.map(entry => `${entry.source.text}\n`).join(''),
			info: '',
			language: null
		}, frame.depth));
	}
	function readParagraph(frame, context) {
		const align = tableAlignment(frame.lines, frame.index);
		if (align) {
			const table = readTable(frame.lines, frame.index, align, context, frame.depth);
			frame.blocks.push(table.node);
			while (frame.index < table.next) {
				frame.advance();
			}
			return;
		}
		const start = frame.lines[frame.index].source.range(0, 0).start;
		const {
			content,
			setext,
			end
		} = readParagraphLines(frame);
		let source = joinLines(content);
		const definitionEnd = readDefinitions(source, context);
		source = source.slice(definitionEnd);
		if (source.text.length === 0) {
			if (setext > 0) {
				frame.retreatAsText();
			}
			return;
		}
		const blockStart = definitionEnd > 0 ? source.range(0, 0).start : start;
		const node = setext > 0 ? context.factory.create({
			type: 'heading',
			level: setext,
			range: {
				start: blockStart,
				end
			},
			children: []
		}, frame.depth) : context.factory.create({
			type: 'paragraph',
			range: {
				start: blockStart,
				end
			},
			children: []
		}, frame.depth);
		if (frame.taskItem && frame.blocks.length === 0 && setext === 0) {
			const {
				taskItem
			} = frame;
			const task = /^\[([ Xx])][\t ]+/.exec(source.text);
			if (task) {
				taskItem.checked = task[1] !== ' ';
				source = source.slice(task[0].length);
			}
		}
		context.pending.push({
			target: node,
			source,
			depth: frame.depth + 1
		});
		frame.blocks.push(node);
	}
	function setextLevel(line) {
		const underline = /^ {0,3}(=+|-+)[\t ]*$/.exec(line.source.text);
		return underline ? underline[1][0] === '=' ? 1 : 2 : 0;
	}
	function readParagraphLines(frame, context) {
		const content = [];
		let setext = 0;
		let end = frame.lines[frame.index].end;
		while (frame.index < frame.lines.length && !isBlank(frame.lines[frame.index])) {
			const current = expandIndentTabs(frame.lines[frame.index]);
			if (content.length > 0) {
				const level = current.lazy ? 0 : setextLevel(current);
				if (level > 0) {
					setext = level;
					end = current.end;
					frame.advance();
					break;
				}
				if (tableAlignment(frame.lines, frame.index)) {
					break;
				}
				if (!current.lazy && interruptsParagraph(current.source.text)) {
					break;
				}
			}
			content.push(stripColumns(current, indentation(current.source.text, current.column)));
			end = current.end;
			frame.advance();
		}
		return {
			content,
			setext,
			end
		};
	}
	function skipBlankLines(frame) {
		while (frame.index < frame.lines.length && isBlank(frame.lines[frame.index])) {
			frame.advance();
		}
	}

	const whitespace$1 = /[\t\n\r ]/;
	const nameStart = /[:A-Z_a-z]/;
	const nameCharacter = /[\w.:-]/;
	const terminators = [['<!--', '-->'], ['<?', '?>'], ['<![CDATA[', ']]>']];
	const declarationStart = /<![A-Z]+[\t\n\r ]/y;
	function scanHtml(text, start, failed) {
		if (text.startsWith('<!-->', start)) {
			return start + 5;
		}
		if (text.startsWith('<!--->', start)) {
			return start + 6;
		}
		for (const [opening, closing] of terminators) {
			if (text.startsWith(opening, start)) {
				return scanTerminator(text, start + opening.length, closing, failed);
			}
		}
		declarationStart.lastIndex = start;
		if (declarationStart.test(text)) {
			const end = failed.has('declaration') ? -1 : text.indexOf('>', declarationStart.lastIndex);
			if (end === -1) {
				failed.add('declaration');
				return null;
			}
			return end + 1;
		}
		return scanTag(text, start);
	}
	function scanTerminator(text, start, closing, failed) {
		if (failed.has(closing)) {
			return null;
		}
		const end = text.indexOf(closing, start);
		if (end === -1) {
			failed.add(closing);
			return null;
		}
		return end + closing.length;
	}
	function scanTag(text, start) {
		let cursor = start + 1;
		const closing = text[cursor] === '/';
		cursor += closing ? 1 : 0;
		if (!/[A-Za-z]/.test(text[cursor] ?? '')) {
			return null;
		}
		while (/[\dA-Za-z-]/.test(text[cursor] ?? '')) {
			cursor++;
		}
		while (cursor < text.length) {
			const beforeWhitespace = cursor;
			cursor = skipWhitespace(text, cursor);
			const end = scanTagEnd(text, cursor, closing);
			if (!main_core.Type.isNull(end)) {
				return end;
			}
			if (closing || cursor === beforeWhitespace || !nameStart.test(text[cursor] ?? '')) {
				return null;
			}
			const attributeEnd = scanAttribute(text, cursor);
			if (main_core.Type.isNull(attributeEnd)) {
				return null;
			}
			cursor = attributeEnd;
		}
		return null;
	}
	function scanTagEnd(text, cursor, closing) {
		if (text[cursor] === '>') {
			return cursor + 1;
		}
		return !closing && text[cursor] === '/' && text[cursor + 1] === '>' ? cursor + 2 : null;
	}
	function skipWhitespace(text, start) {
		let cursor = start;
		while (whitespace$1.test(text[cursor] ?? '')) {
			cursor++;
		}
		return cursor;
	}
	function scanAttribute(text, start) {
		let cursor = start + 1;
		while (nameCharacter.test(text[cursor] ?? '')) {
			cursor++;
		}
		const nameEnd = cursor;
		cursor = skipWhitespace(text, cursor);
		if (text[cursor] !== '=') {
			return nameEnd;
		}
		cursor = skipWhitespace(text, cursor + 1);
		if (text[cursor] === '"' || text[cursor] === "'") {
			const end = text.indexOf(text[cursor], cursor + 1);
			return end === -1 ? null : end + 1;
		}
		const valueStart = cursor;
		while (cursor < text.length && !/[\t\n\r "'<=>`]/.test(text[cursor])) {
			cursor++;
		}
		return cursor === valueStart ? null : cursor;
	}

	const localCharacter = /[\w+.-]/;
	const domainCharacter = /[\w.-]/;
	const urlCharacter = /[\w.\\-]/;
	const escapableCharacter = /[!-/:-@[-`{-~]/;
	function isEscape(text, index) {
		return text[index] === '\\' && escapableCharacter.test(text[index + 1] ?? '');
	}
	function urlEnd(text, start) {
		let cursor = start;
		let balance = 0;
		while (cursor < text.length && !/[\s<]/u.test(text[cursor])) {
			if (text[cursor] === '(') {
				balance++;
			}
			if (text[cursor] === ')') {
				balance--;
			}
			cursor++;
		}
		while (cursor > start) {
			const last = text[cursor - 1];
			if (/[!"'*,.:?_~]/.test(last)) {
				cursor--;
			} else if (last === ')' && balance < 0) {
				cursor--;
				balance++;
			} else {
				const trimmed = trimEntitySuffix(text, start, cursor);
				if (trimmed === cursor) {
					break;
				}
				cursor = trimmed;
			}
		}
		return cursor;
	}
	function trimEntitySuffix(text, start, end) {
		if (text[end - 1] !== ';') {
			return end;
		}
		let entity = end - 1;
		while (entity > start && /[\dA-Za-z]/.test(text[entity - 1])) {
			entity--;
		}
		return entity < end - 1 && text[entity - 1] === '&' ? entity - 1 : end - 1;
	}
	function validDomain(host, allowShort) {
		const parts = host.split('.');
		return (allowShort || parts.length > 1) && parts.every(part => /^[\w\\-]+$/.test(part));
	}
	function underscoredHost(host) {
		return host.split('.').slice(-2).some(part => part.includes('_'));
	}
	class FailedDomain {
		until = 0;
		reject(host, trimmed, start, allowShort) {
			const underscored = underscoredHost(host);
			if (!underscored && validDomain(trimmed, allowShort)) {
				return false;
			}
			const shortHost = !allowShort && trimmed.split('.').length < 2;
			const lastUnderscore = underscored ? host.lastIndexOf('_') + 1 : 0;
			const lastEmpty = host.lastIndexOf('..') + 2;
			this.until = start + (shortHost ? host.length : Math.max(1, lastEmpty, lastUnderscore));
			return true;
		}
	}
	function contentEnd(text) {
		let cursor = text.length;
		while (cursor > 0 && /[\t\n\v\f\r ]/.test(text[cursor - 1])) {
			cursor--;
		}
		return cursor;
	}
	function openUrl(text, start, failed) {
		const prefix = /^(?:https?:\/\/|www\.)/i.exec(text.slice(start, start + 8));
		if (!prefix) {
			return null;
		}
		const bare = prefix[0].toLowerCase() === 'www.';
		if (start > 0 && (bare ? !/[\s(*_~]/u.test(text[start - 1]) : /[A-Za-z]/.test(text[start - 1]))) {
			return null;
		}
		const domainStart = bare ? start : start + prefix[0].length;
		if (domainStart < failed.until || !/[\dA-Za-z]/.test(text[domainStart] ?? '')) {
			return null;
		}
		return {
			bare,
			domainStart
		};
	}
	function scanUrl(text, start, content, failed) {
		const opening = openUrl(text, start, failed);
		if (!opening) {
			return null;
		}
		const {
			bare,
			domainStart
		} = opening;
		let domainEnd = domainStart;
		while (domainEnd < text.length && urlCharacter.test(text[domainEnd])) {
			domainEnd++;
		}
		const hostEnd = Math.min(domainEnd, content - 1);
		let trimmedEnd = domainEnd === content && text[domainEnd - 1] === '_' ? domainEnd - 1 : domainEnd;
		while (trimmedEnd > domainStart && text[trimmedEnd - 1] === '.') {
			trimmedEnd--;
		}
		const host = text.slice(domainStart, hostEnd);
		if (failed.reject(host, text.slice(domainStart, trimmedEnd), domainStart, !bare)) {
			return null;
		}
		const finish = urlEnd(text, start);
		const value = text.slice(start, finish);
		return {
			start,
			end: finish,
			destination: domainStart === start ? `http://${value}` : value
		};
	}
	function validEmailDomain(domain) {
		return domain.includes('.') && /[\dA-Za-z]$/.test(domain) && domain.split('.').every(part => part.length > 0);
	}
	function emailDomainEnd(text, start, end) {
		let cursor = start;
		while (cursor < end && domainCharacter.test(text[cursor])) {
			cursor++;
		}
		while (cursor > start && text[cursor - 1] === '.') {
			cursor--;
		}
		return cursor;
	}
	function scanEmail(text, start, end) {
		const protocol = /^(?:mailto:|xmpp:)/i.exec(text.slice(start, start + 7))?.[0] ?? '';
		const localStart = start + protocol.length;
		let cursor = localStart;
		while (cursor < end && localCharacter.test(text[cursor])) {
			cursor++;
		}
		if (cursor === localStart || text[cursor] !== '@') {
			return {
				link: null,
				next: Math.max(start + 1, cursor)
			};
		}
		const domainStart = ++cursor;
		cursor = emailDomainEnd(text, domainStart, end);
		if (text[cursor] === '@' || !validEmailDomain(text.slice(domainStart, cursor))) {
			return {
				link: null,
				next: domainStart
			};
		}
		if (protocol.toLowerCase() === 'xmpp:' && text[cursor] === '/') {
			cursor++;
			while (cursor < end && /[\d.@A-Za-z]/.test(text[cursor])) {
				cursor++;
			}
		}
		const value = text.slice(start, cursor);
		return {
			link: {
				start,
				end: cursor,
				destination: protocol ? value : `mailto:${value}`
			},
			next: cursor
		};
	}
	function scanEmails(text, start, end) {
		const links = [];
		let cursor = start;
		let failedEmailEnd = start;
		while (cursor < end) {
			if (isEscape(text, cursor)) {
				cursor += 2;
				continue;
			}
			if (cursor >= failedEmailEnd && localCharacter.test(text[cursor])) {
				const email = scanEmail(text, cursor, end);
				if (email.link) {
					links.push(email.link);
					cursor = email.next;
					continue;
				}
				failedEmailEnd = email.next;
			}
			cursor++;
		}
		return links;
	}

	const whitespace = /^[\p{Zs}\t\n\r\f]$/u;
	const punctuation = /^[\p{P}\p{S}]$/u;
	const special = /[\t\n !&*<[\\\]_`~]/;
	const emailLocalPart = /[\w!#$%&'*+./=?^`{|}~-]+/;
	const emailDomainLabel = /[\dA-Za-z](?:[\dA-Za-z-]{0,61}[\dA-Za-z])?/;
	const entityReference = /&(?:#[Xx][\dA-Fa-f]{1,6}|#\d{1,7}|[A-Za-z][\dA-Za-z]{1,31});/y;
	const uriAutolink = /<([A-Za-z][\d+.A-Za-z-]{1,31}:[^ <>]*)>/y;
	const emailAutolink = new RegExp(`<(${emailLocalPart.source}@${emailDomainLabel.source}(?:\\.${emailDomainLabel.source})*)>`, 'y');
	function parseInline(source, context, depth) {
		return new InlineParser(source, context, depth).parse();
	}
	class InlineParser {
		#source;
		#context;
		#depth;
		#text;
		#joinSpaces;
		#head = null;
		#tail = null;
		#delimiterHead = null;
		#delimiterTail = null;
		#ordinal = 0;
		#brackets = [];
		#inactiveBrackets = 0;
		#backticks = new Map();
		#failedHtml = new Set();
		#failedDomain = new FailedDomain();
		#contentEnd;
		constructor(source, context, depth) {
			this.#source = source;
			this.#text = source.text;
			this.#joinSpaces = source.continuousWithinLines;
			this.#context = context;
			this.#depth = depth;
			this.#contentEnd = contentEnd(this.#text);
			const runs = new Map();
			for (let index = this.#text.length - 1; index >= 0; index--) {
				if (this.#text[index] !== '`') {
					continue;
				}
				const end = index + 1;
				while (index > 0 && this.#text[index - 1] === '`') {
					index--;
				}
				const length = end - index;
				const next = runs.get(length);
				if (next !== undefined) {
					this.#backticks.set(index, next);
				}
				const shortened = length > 1 ? runs.get(length - 1) : undefined;
				if (shortened !== undefined) {
					this.#backticks.set(index + 1, shortened);
				}
				runs.set(length, index);
			}
		}
		parse() {
			let cursor = 0;
			while (cursor < this.#text.length) {
				cursor = this.#readToken(cursor);
			}
			this.#processDelimiters(null);
			return this.#materialize(this.#collect(this.#head, null), this.#depth);
		}
		#readToken(start) {
			const character = this.#text[start];
			if (character === '[' || character === '!' && this.#text[start + 1] === '[') {
				return this.#openBracket(start, character === '!');
			}
			switch (character) {
				case '\\':
					return this.#escape(start);
				case '`':
					return this.#code(start);
				case '*':
				case '_':
				case '~':
					{
						let end = start + 1;
						while (this.#text[end] === character) {
							end++;
						}
						if (character !== '~' || end - start <= 2) {
							this.#addDelimiter(start, end, character);
						} else {
							this.#append(this.#draft('text', start, end, this.#text.slice(start, end)));
						}
						return end;
					}
				case ']':
					return this.#closeBracket(start);
				case '<':
					return this.#angle(start);
				case '&':
					return this.#entity(start);
				case '\n':
				case ' ':
				case '\t':
					return this.#space(start);
				default:
					return this.#plainText(start);
			}
		}
		#plainText(start) {
			const end = this.#textRun(start);
			const link = this.#extendedAutolink(start, end);
			const textEnd = link ? link.start : end;
			if (textEnd > start) {
				this.#append(this.#draft('text', start, textEnd, this.#text.slice(start, textEnd)));
			}
			if (!link) {
				return end;
			}
			this.#append(this.#autolinkDraft(link));
			return link.end;
		}
		#extendedAutolink(start, end) {
			if (this.#brackets.length > 0) {
				return null;
			}
			for (let cursor = start; cursor < end; cursor++) {
				if (/[HWhw]/.test(this.#text[cursor])) {
					const link = scanUrl(this.#text, cursor, this.#contentEnd, this.#failedDomain);
					if (link) {
						return link;
					}
				}
			}
			return null;
		}
		#autolinkDraft(link) {
			const node = this.#draft('link', link.start, link.end);
			node.destination = decodeEntities(link.destination);
			node.children = [this.#draft('text', link.start, link.end, decodeEntities(this.#text.slice(link.start, link.end)))];
			node.height = 1;
			return node;
		}
		#textRun(start) {
			let cursor = start + 1;
			while (cursor < this.#text.length) {
				const character = this.#text[cursor];
				if (!special.test(character)) {
					cursor++;
					continue;
				}
				if (!this.#joinSpaces || character !== ' ' && character !== '\t') {
					break;
				}
				const after = this.#skipIndent(cursor);
				if (after === this.#text.length || this.#text[after] === '\n') {
					break;
				}
				cursor = after;
			}
			return cursor;
		}
		#escape(start) {
			const next = this.#text[start + 1] ?? '';
			if (next === '\n') {
				this.#append(this.#draft('hardBreak', start, start + 2));
				return this.#skipIndent(start + 2);
			}
			const escaped = asciiPunctuation.test(next);
			const end = start + (escaped ? 2 : 1);
			this.#append(this.#draft('text', start, end, escaped ? next : '\\'));
			return end;
		}
		#code(start) {
			let cursor = start;
			while (this.#text[cursor] === '`') {
				cursor++;
			}
			const closing = this.#backticks.get(start);
			if (closing === undefined) {
				this.#append(this.#draft('text', start, cursor, this.#text.slice(start, cursor)));
				return cursor;
			}
			let value = this.#text.slice(cursor, closing).replaceAll('\n', ' ');
			if (value.startsWith(' ') && value.endsWith(' ') && /[^ ]/.test(value)) {
				value = value.slice(1, -1);
			}
			const end = closing + cursor - start;
			this.#append(this.#draft('inlineCode', start, end, value));
			return end;
		}
		#openBracket(start, image) {
			const previous = this.#brackets.at(-1);
			if (previous) {
				previous.after = true;
			}
			const end = start + (image ? 2 : 1);
			const token = this.#append(this.#draft('text', start, end, this.#text.slice(start, end)));
			this.#brackets.push({
				token,
				image,
				after: false,
				contentStart: end,
				delimiter: this.#delimiterTail
			});
			return end;
		}
		#entity(start) {
			entityReference.lastIndex = start;
			const entity = entityReference.exec(this.#text);
			const value = entity ? decodeEntity(entity[0]) : '&';
			const end = start + (entity ? entity[0].length : 1);
			this.#append(this.#draft('text', start, end, value));
			return end;
		}
		#space(start) {
			let cursor = this.#skipIndent(start);
			if (this.#text[cursor] === '\n') {
				const hard = cursor - start >= 2 && this.#text.slice(cursor - 2, cursor) === '  ';
				this.#append(this.#draft(hard ? 'hardBreak' : 'softBreak', hard ? start : cursor, cursor + 1));
				cursor = this.#skipIndent(cursor + 1);
			} else if (cursor < this.#text.length) {
				this.#append(this.#draft('text', start, cursor, this.#text.slice(start, cursor)));
			}
			return cursor;
		}
		#draft(type, start, end, value = '') {
			return {
				type,
				start,
				end,
				value,
				children: [],
				height: 0,
				destination: '',
				title: null,
				referenceId: null
			};
		}
		#append(node) {
			const token = {
				node,
				previous: this.#tail,
				next: null
			};
			if (this.#tail) {
				this.#tail.next = token;
			} else {
				this.#head = token;
			}
			this.#tail = token;
			return token;
		}
		#removeToken(token) {
			const {
				previous,
				next
			} = token;
			if (previous) {
				previous.next = next;
			} else {
				this.#head = next;
			}
			if (next) {
				next.previous = previous;
			} else {
				this.#tail = previous;
			}
		}
		#skipIndent(start) {
			let cursor = start;
			while (this.#text[cursor] === ' ' || this.#text[cursor] === '\t') {
				cursor++;
			}
			return cursor;
		}
		#codePointBefore(index) {
			const last = this.#text.codePointAt(index - 1) ?? 10;
			const pair = last >= 0xDC00 && last <= 0xDFFF ? this.#text.codePointAt(index - 2) : undefined;
			return pair !== undefined && pair > 0xFFFF ? pair : last;
		}
		#addDelimiter(start, end, marker) {
			const before = start === 0 ? '\n' : String.fromCodePoint(this.#codePointBefore(start));
			const after = String.fromCodePoint(this.#text.codePointAt(end) ?? 10);
			const left = !whitespace.test(after) && (!punctuation.test(after) || whitespace.test(before) || punctuation.test(before));
			const right = !whitespace.test(before) && (!punctuation.test(before) || whitespace.test(after) || punctuation.test(after));
			const token = this.#append(this.#draft('text', start, end, this.#text.slice(start, end)));
			const delimiter = {
				token,
				marker,
				length: end - start,
				originalLength: end - start,
				canOpen: left && (marker !== '_' || !right || punctuation.test(before)),
				canClose: right && (marker !== '_' || !left || punctuation.test(after)),
				previous: this.#delimiterTail,
				next: null,
				ordinal: ++this.#ordinal
			};
			if (this.#delimiterTail) {
				this.#delimiterTail.next = delimiter;
			} else {
				this.#delimiterHead = delimiter;
			}
			this.#delimiterTail = delimiter;
		}
		#removeDelimiter(delimiter) {
			const {
				previous,
				next
			} = delimiter;
			if (previous) {
				previous.next = next;
			} else {
				this.#delimiterHead = next;
			}
			if (next) {
				next.previous = previous;
			} else {
				this.#delimiterTail = previous;
			}
		}
		#processDelimiters(bottom) {
			const lowerBounds = new Map();
			let closer = bottom ? bottom.next : this.#delimiterHead;
			while (closer) {
				if (!closer.canClose) {
					closer = closer.next;
					continue;
				}
				const key = `${closer.marker}:${closer.canOpen}:${closer.originalLength % 3}`;
				const lower = lowerBounds.get(key) ?? bottom?.ordinal ?? 0;
				const opener = this.#findOpener(closer, lower);
				if (!opener) {
					lowerBounds.set(key, closer.previous?.ordinal ?? 0);
					const next = closer.next;
					if (!closer.canOpen) {
						this.#removeDelimiter(closer);
					}
					closer = next;
					continue;
				}
				closer = this.#wrapDelimiters({
					opener,
					closer
				});
			}
			let remainder = bottom ? bottom.next : this.#delimiterHead;
			while (remainder) {
				const next = remainder.next;
				this.#removeDelimiter(remainder);
				remainder = next;
			}
		}
		#findOpener(closer, lower) {
			let opener = closer.previous;
			while (opener && opener.ordinal > lower) {
				if (this.#delimitersMatch(opener, closer)) {
					return opener;
				}
				opener = opener.previous;
			}
			return null;
		}
		#delimitersMatch(opener, closer) {
			if (opener.marker !== closer.marker || !opener.canOpen) {
				return false;
			}
			if (opener.marker === '~') {
				return opener.length === closer.length;
			}
			const oddMatch = (closer.canOpen || opener.canClose) && (opener.originalLength + closer.originalLength) % 3 === 0 && (opener.originalLength % 3 !== 0 || closer.originalLength % 3 !== 0);
			return !oddMatch;
		}
		#wrapDelimiters(pair) {
			const {
				opener,
				closer
			} = pair;
			const used = opener.length >= 2 && closer.length >= 2 ? 2 : 1;
			const children = this.#collect(opener.token.next, closer.token);
			const type = opener.marker === '~' ? 'strikethrough' : used === 2 ? 'strong' : 'emphasis';
			const node = this.#draft(type, opener.token.node.end - used, closer.token.node.start + used);
			node.children = children;
			node.height = 1 + children.reduce((height, child) => Math.max(height, child.height), 0);
			this.#context.factory.checkDepth(this.#depth + node.height);
			const wrapper = {
				node,
				previous: opener.token,
				next: closer.token
			};
			opener.token.next = wrapper;
			closer.token.previous = wrapper;
			let inside = opener.next;
			while (inside && inside !== closer) {
				const next = inside.next;
				this.#removeDelimiter(inside);
				inside = next;
			}
			opener.length -= used;
			closer.length -= used;
			opener.token.node.end -= used;
			opener.token.node.value = opener.marker.repeat(opener.length);
			closer.token.node.start += used;
			closer.token.node.value = closer.marker.repeat(closer.length);
			if (opener.length === 0) {
				this.#removeToken(opener.token);
				this.#removeDelimiter(opener);
			}
			if (closer.length === 0) {
				const next = closer.next;
				this.#removeToken(closer.token);
				this.#removeDelimiter(closer);
				return next;
			}
			return closer;
		}
		#collect(start, end) {
			const nodes = [];
			let token = start;
			while (token && token !== end) {
				nodes.push(token.node);
				token = token.next;
			}
			return nodes;
		}
		#closeBracket(start) {
			const bracket = this.#brackets.pop();
			const deactivated = this.#brackets.length < this.#inactiveBrackets;
			this.#inactiveBrackets = Math.min(this.#inactiveBrackets, this.#brackets.length);
			if (!bracket || deactivated && !bracket.image) {
				this.#append(this.#draft('text', start, start + 1, ']'));
				return start + 1;
			}
			const target = this.#linkTarget(bracket, start);
			if (!target) {
				this.#append(this.#draft('text', start, start + 1, ']'));
				return start + 1;
			}
			this.#processDelimiters(bracket.delimiter);
			const children = this.#collect(bracket.token.next, null);
			const node = this.#draft(bracket.image ? 'image' : 'link', bracket.token.node.start, target.end);
			node.children = children;
			node.destination = target.destination;
			node.title = target.title;
			node.referenceId = target.referenceId;
			node.height = 1 + children.reduce((height, child) => Math.max(height, child.height), 0);
			this.#context.factory.checkDepth(this.#depth + node.height);
			bracket.token.node = node;
			bracket.token.next = null;
			this.#tail = bracket.token;
			if (!bracket.image) {
				this.#inactiveBrackets = this.#brackets.length;
			}
			return target.end;
		}
		#linkTarget(bracket, close) {
			if (this.#text[close + 1] === '(') {
				const target = this.#inlineLinkTarget(close + 2);
				if (target) {
					return target;
				}
			}
			let label = this.#text.slice(bracket.contentStart, close);
			let end = close + 1;
			let explicit = false;
			if (this.#text[end] === '[') {
				const reference = this.#referenceLabel(end);
				if (reference) {
					if (reference.value.length > 0) {
						label = reference.value;
						explicit = true;
					}
					end = reference.end;
				}
			}
			if (!explicit && bracket.after || exceedsLabelLength(label)) {
				return null;
			}
			const identifier = normalizeReference(label);
			const reference = this.#context.references.get(identifier);
			return reference ? {
				...reference,
				referenceId: identifier,
				end
			} : null;
		}
		#inlineLinkTarget(start) {
			let cursor = this.#skipLinkWhitespace(start);
			const destination = this.#text[cursor] === ')' ? {
				value: '',
				end: cursor
			} : scanDestination(this.#text, cursor);
			if (!destination) {
				return null;
			}
			cursor = this.#skipLinkWhitespace(destination.end);
			const title = cursor > destination.end ? scanTitle(this.#text, cursor) : null;
			if (title) {
				cursor = this.#skipLinkWhitespace(title.end);
			}
			return this.#text[cursor] === ')' ? {
				destination: destination.value,
				title: title?.value ?? null,
				referenceId: null,
				end: cursor + 1
			} : null;
		}
		#referenceLabel(start) {
			let cursor = start + 1;
			let length = 0;
			while (cursor < this.#text.length && length <= 999) {
				if (this.#text[cursor] === '[') {
					return null;
				}
				if (this.#text[cursor] === ']') {
					return {
						value: this.#text.slice(start + 1, cursor),
						end: cursor + 1
					};
				}
				const escaped = this.#text[cursor] === '\\' && asciiPunctuation.test(this.#text[cursor + 1] ?? '');
				const pair = !escaped && (this.#text.codePointAt(cursor) ?? 0) > 0xFFFF;
				cursor += escaped || pair ? 2 : 1;
				length += escaped ? 2 : 1;
			}
			return null;
		}
		#skipLinkWhitespace(start) {
			let cursor = start;
			while (/[\t\n ]/.test(this.#text[cursor] ?? '')) {
				cursor++;
			}
			return cursor;
		}
		#angle(start) {
			uriAutolink.lastIndex = start;
			emailAutolink.lastIndex = start;
			const candidate = uriAutolink.exec(this.#text);
			const uri = candidate && [...candidate[1]].every(character => {
				const code = character.codePointAt(0) ?? 0;
				return code > 32 && code !== 127;
			}) ? candidate : null;
			const email = uri ? null : emailAutolink.exec(this.#text);
			const match = uri ?? email;
			if (match) {
				const end = start + match[0].length;
				const node = this.#draft('link', start, end);
				const value = decodeEntities(match[1]);
				node.destination = email ? `mailto:${value}` : value;
				node.children = [this.#draft('text', start + 1, end - 1, value)];
				node.height = 1;
				this.#append(node);
				return end;
			}
			const end = scanHtml(this.#text, start, this.#failedHtml);
			if (!main_core.Type.isNull(end)) {
				this.#append(this.#draft('htmlInline', start, end, this.#text.slice(start, end)));
				return end;
			}
			this.#append(this.#draft('text', start, start + 1, '<'));
			return start + 1;
		}
		#emailAutolinks(drafts) {
			const result = [];
			for (let index = 0; index < drafts.length; index++) {
				const first = drafts[index];
				if (first.type !== 'text') {
					result.push(first);
					continue;
				}
				let end = first.end;
				let last = index;
				while (last + 1 < drafts.length && drafts[last + 1].type === 'text' && drafts[last + 1].start === end) {
					end = drafts[++last].end;
				}
				const links = scanEmails(this.#text, first.start, end);
				if (links.length === 0) {
					for (; index <= last; index++) {
						result.push(drafts[index]);
					}
					index--;
					continue;
				}
				for (const draft of this.#linkedText(first.start, end, links)) {
					result.push(draft);
				}
				index = last;
			}
			return result;
		}
		#linkedText(start, end, links) {
			const result = [];
			let cursor = start;
			for (const link of links) {
				if (link.start > cursor) {
					result.push(this.#draft('text', cursor, link.start, decodeString(this.#text.slice(cursor, link.start))));
				}
				result.push(this.#autolinkDraft(link));
				cursor = link.end;
			}
			if (cursor < end) {
				result.push(this.#draft('text', cursor, end, decodeString(this.#text.slice(cursor, end))));
			}
			return result;
		}
		#materialize(inputDrafts, depth, insideLink = false) {
			const drafts = insideLink ? inputDrafts : this.#emailAutolinks(inputDrafts);
			const result = [];
			for (let index = 0; index < drafts.length; index++) {
				const draft = drafts[index];
				this.#context.factory.checkDepth(depth);
				if (draft.type === 'text') {
					const fragments = [draft.value];
					let end = draft.end;
					let next = drafts[index + 1];
					while (next?.type === 'text' && this.#source.rangeEnd(draft.start, end) === this.#source.rangeStart(next.start)) {
						index++;
						fragments.push(next.value);
						end = next.end;
						next = drafts[index + 1];
					}
					result.push(this.#context.factory.create({
						type: 'text',
						range: this.#source.range(draft.start, end),
						value: fragments.join('')
					}, depth));
					continue;
				}
				const range = this.#source.range(draft.start, draft.end);
				const type = draft.type;
				switch (type) {
					case 'inlineCode':
					case 'htmlInline':
						{
							result.push(this.#context.factory.create({
								type,
								range,
								value: draft.value
							}, depth));
							break;
						}
					case 'hardBreak':
					case 'softBreak':
						{
							result.push(this.#context.factory.create({
								type,
								range
							}, depth));
							break;
						}
					case 'image':
						{
							result.push(this.#context.factory.create({
								type: 'image',
								range,
								destination: draft.destination,
								title: draft.title,
								referenceId: draft.referenceId,
								alt: this.#alt(draft.children)
							}, depth));
							break;
						}
					case 'link':
						{
							const children = [];
							const node = this.#context.factory.create({
								type: 'link',
								range,
								destination: draft.destination,
								title: draft.title,
								referenceId: draft.referenceId,
								children
							}, depth);
							children.push(...this.#materialize(draft.children, depth + 1, true));
							result.push(node);
							break;
						}
					default:
						{
							const children = [];
							const node = this.#context.factory.create({
								type,
								range,
								children
							}, depth);
							children.push(...this.#materialize(draft.children, depth + 1, insideLink));
							result.push(node);
						}
				}
			}
			return result;
		}
		#alt(children) {
			const fragments = [];
			const stack = [...children].reverse();
			while (stack.length > 0) {
				const node = stack.pop();
				if (!node) {
					break;
				}
				if (node.type === 'hardBreak' || node.type === 'softBreak') {
					fragments.push(' ');
				} else if (node.children.length > 0) {
					for (let index = node.children.length - 1; index >= 0; index--) {
						stack.push(node.children[index]);
					}
				} else if (node.type !== 'htmlInline') {
					fragments.push(node.value);
				}
			}
			return fragments.join('');
		}
	}

	function visit(root, visitor) {
		const stack = [{
			node: root,
			parent: null,
			index: null,
			depth: 0
		}];
		while (stack.length > 0) {
			const {
				node,
				parent,
				index,
				depth
			} = stack[stack.length - 1];
			stack.pop();
			const action = visitor(node, {
				parent,
				index,
				depth
			});
			if (action === 'exit') {
				return;
			}
			if (action !== 'skip' && 'children' in node) {
				for (let child = node.children.length - 1; child >= 0; child--) {
					stack.push({
						node: node.children[child],
						parent: node,
						index: child,
						depth: depth + 1
					});
				}
			}
		}
	}

	class MarkdownParser {
		#limits;
		#relaxedOrderedNesting;
		constructor(options = {}) {
			if (!main_core.Type.isPlainObject(options)) {
				throw new TypeError('options must be an object');
			}
			if (Object.hasOwn(options, 'dialect')) {
				throw new RangeError('dialect option is no longer supported');
			}
			this.#limits = readLimits(options.limits);
			const relaxed = main_core.Type.isUndefined(options.relaxedOrderedNesting) ? false : options.relaxedOrderedNesting;
			if (!main_core.Type.isBoolean(relaxed)) {
				throw new TypeError('relaxedOrderedNesting must be a boolean');
			}
			this.#relaxedOrderedNesting = relaxed;
		}
		parse(source) {
			if (!main_core.Type.isString(source)) {
				throw new TypeError('source must be a string');
			}
			const base = {
				source,
				dialect: 'gfm',
				schemaVersion: 1
			};
			try {
				if (source.length > this.#limits.maxSourceLength) {
					throw new LimitExceeded('source-length', this.#limits.maxSourceLength, source.length);
				}
				const context = {
					factory: new NodeFactory(this.#limits),
					definitions: [],
					references: new Map(),
					pending: [],
					relaxedOrderedNesting: this.#relaxedOrderedNesting
				};
				const root = context.factory.create({
					type: 'root',
					range: {
						start: 0,
						end: source.length
					},
					children: [],
					definitions: context.definitions
				}, 0);
				root.children = parseBlocks(source, context);
				for (const pending of context.pending) {
					pending.target.children = parseInline(pending.source, context, pending.depth);
				}
				return {
					...base,
					status: 'ok',
					root,
					diagnostics: []
				};
			} catch (error) {
				if (!(error instanceof LimitExceeded)) {
					throw error;
				}
				return {
					...base,
					status: 'limit-exceeded',
					root: null,
					diagnostics: [{
						code: error.code,
						limit: error.limit,
						actual: error.actual
					}]
				};
			}
		}
		visit(root, visitor) {
			visit(root, visitor);
		}
	}

	exports.MarkdownParser = MarkdownParser;
	exports.defaultLimits = defaultLimits;
	exports.mergeLimits = mergeLimits;
	exports.normalizeReference = normalizeReference;
	exports.readLimits = readLimits;

})(this.BX.UI.Markdown.Parser = this.BX.UI.Markdown.Parser || {}, BX);
//# sourceMappingURL=markdown-parser.bundle.js.map
