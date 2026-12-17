/**
 * Attention!
 * This file is generated automatically from the extension `ui.link-parser`.
 * Any manual changes to this file are not allowed.
 *
 * If you need to make some changes, then make edits to the `ui.link-parser`
 * and run the build using 'bitrix build'.
 * During the build, the code will be automatically ported to `link-parser'.
 */

/** @module link-parser */
jn.define('link-parser', (require, exports, module) => {
	const {Type} = jn.require('type');
	const {TextParser, TokenTree} = jn.require('text-parser');

	/**
	 * A set of code points packed by `generate-char-class-tables.mjs`: comma separated base36 numbers, two per range,
	 * the gap since the end of the previous range and the length of the range minus one.
	 *
	 * The mobile build of ui.link-parser inlines this text instead of Unicode property escapes, which J2V8 and old
	 * JavaScriptCore cannot run. The table is unpacked on the first test.
	 */
	function createRangeSet(packed)
	{
		let firsts = null;
		let lasts = null;

		function unpack()
		{
			const numbers = packed === '' ? [] : packed.split(',');
			if (numbers.length % 2 !== 0)
			{
				throw new Error('createRangeSet: the packed table has an odd count of numbers');
			}

			const count = numbers.length / 2;
			const starts = new Array(count);
			const ends = new Array(count);
			let previousLast = -1;
			for (let index = 0; index < count; index++)
			{
				const gap = parseInt(numbers[index * 2], 36);
				const length = parseInt(numbers[index * 2 + 1], 36);
				if (Number.isNaN(gap) || Number.isNaN(length))
				{
					throw new Error('createRangeSet: the packed table has a number that is not base36');
				}

				starts[index] = previousLast + 1 + gap;
				ends[index] = starts[index] + length;
				previousLast = ends[index];
			}

			firsts = starts;
			lasts = ends;
		}

		return {
			/**
			 * Whether the first code point of `input` is in the set; a lone surrogate is a code point of its own.
			 */
			test(input)
			{
				if (firsts === null)
				{
					unpack();
				}

				const codePoint = String(input).codePointAt(0);
				if (codePoint === undefined)
				{
					return false;
				}

				let low = 0;
				let high = firsts.length - 1;
				while (low <= high)
				{
					const middle = (low + high) >> 1;
					if (codePoint < firsts[middle])
					{
						high = middle - 1;
					}
					else if (codePoint > lasts[middle])
					{
						low = middle + 1;
					}
					else
					{
						return true;
					}
				}

				return false;
			},
		};
	}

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
	const WHITESPACE = CodePointCheck.pattern(createRangeSet('9,4,i,0,3j,0,4bj,0,1vj,a,t,1,5,0,1b,0,334,0,14vy,0'));
	const UNICODE_LETTER = CodePointCheck.pattern(createRangeSet('1c,9,7,p,6,p,1b,0,a,0,4,0,5,m,1,u,1,cp,4,b,e,4,7,0,1,0,h,38,1,1,2,3,1,0,6,0,1,2,1,0,1,j,1,2a,1,3u,1,4s,1,11,2,0,6,14,8,18,1,0,1,1,1,1,1,0,8,q,4,3,t,a,5,21,4,2t,1,7,2,9,1,i,2,0,g,1m,2,2s,e,1h,4,0,2,0,2,19,i,r,4,a,5,n,1,6,7,22,1,3k,2,9,1,i,1,7,2,1,2,l,1,6,1,0,3,3,2,8,2,1,2,3,8,0,4,1,1,4,2,b,a,0,1,0,2,2,1,5,4,1,2,l,1,6,1,1,1,1,1,1,2,0,1,4,4,1,2,2,3,0,7,3,1,0,7,f,b,2,1,8,1,2,1,l,1,6,1,1,1,4,2,9,1,2,1,2,2,0,f,3,2,9,9,6,1,2,1,7,2,1,2,l,1,6,1,1,1,4,2,8,2,1,2,2,7,2,4,1,1,4,2,9,1,0,g,1,1,5,3,2,1,3,3,1,1,0,1,1,3,1,3,2,3,b,4,4,3,2,1,3,2,0,6,0,e,9,g,c,1,2,1,m,1,f,2,8,1,2,1,3,7,1,1,2,1,1,2,3,2,9,g,3,1,7,1,2,1,m,1,9,1,4,2,8,1,2,1,3,7,1,5,2,1,3,2,9,1,2,c,c,1,2,1,1e,1,2,1,4,5,3,7,4,2,9,a,5,1,2,1,h,3,n,1,8,1,0,2,6,3,0,4,5,1,0,1,7,6,9,2,1,d,1l,5,e,1,9,13,1,1,0,1,4,1,n,1,0,1,m,2,4,1,0,1,6,1,9,2,3,w,0,n,1,6,9,b,0,1,0,1,0,4,9,1,z,4,j,1,h,1,z,9,0,1l,21,6,25,2,11,1,0,5,0,2,16,1,98,1,3,2,6,1,0,1,3,2,14,1,3,2,w,1,3,2,6,1,0,1,3,2,e,1,1k,1,3,2,1u,2,2,w,f,g,2d,2,5,3,h7,2,g,1,p,5,22,6,7,7,l,9,l,b,j,c,c,1,2,1,1,c,2b,3,0,4,1,2,9,x,2,1,a,6,2g,7,16,5,1x,a,u,1,b,4,b,a,13,2,4,b,17,4,p,6,9,12,r,4,1q,1,s,2,a,6,9,d,0,8,19,2,b,k,24,3,9,h,8,c,37,c,1j,8,9,3,1c,2,a,5,16,2,2,g,2,1,12,5,et,2,5,2,11,2,5,2,7,1,0,1,0,1,0,1,u,2,1g,1,6,1,0,3,2,1,6,3,3,2,5,4,c,5,2,1,6,38,0,d,0,g,c,1f,w,h,0,4,0,2,9,1,0,3,4,6,0,1,0,1,0,1,3,1,9,3,3,5,4,4,0,1g,1,22j,6c,6,8,c,11,1,0,5,0,2,1j,7,0,f,n,9,6,1,6,1,6,1,6,1,6,1,6,1,6,1,6,1,v,1b,0,d1,1,z,5,1,4,5,1,4,2d,2,1,2,2,1,2h,1,3,5,16,1,2l,h,v,1c,f,e8,533,1s,h3g,1v,19,2,7g,3,r,k,1e,1,9,1,2u,a,1,11,8,2,2u,2,29,k,1i,4,0,j,1f,c,1x,a,9,6,n,3,0,1,1c,2,z,c,s,3,1s,e,a,6,u,1,1i,9,d,2,9,6,m,3,20,o,2,2,f,2,4,a,5,2,5,2,5,9,6,1,6,1,16,1,d,6,3e,1,1,2,9,6,8mb,c,m,4,1c,6is,a5,2,2x,12,6,c,4,5,b,1,c,1,4,1,0,1,1,1,1,1,2z,x,a2,i,1r,2,1h,14,b,4,f,g,f,1s,4,1,3q,j,9,7,p,6,p,b,2g,3,5,2,5,2,5,2,2,z,b,1,p,1,i,1,1,1,e,2,d,y,3e,76,0,3m,s,3,1c,f,0,v,v,d,j,1,7,6,16,5,t,2,z,4,7,1c,4d,2,9,6,z,4,z,4,13,8,1f,c,a,1,e,1,6,1,1,1,a,1,e,1,6,1,1,3,1f,c,8m,9,l,a,7,o,5,1,15,1,8,1x,5,2,0,1,17,1,1,3,0,2,m,a,m,9,u,1t,i,1,1,a,l,a,p,6,p,12,1j,6,1,1s,3,1,1,5,7,1,2,1,s,2,2,4,0,w,s,3,s,z,7,1,t,p,1h,a,l,a,i,d,h,32,20,1j,1e,d,1e,d,13,8,9,6,11,3,4,1,m,6y,15,1,1,3,1,g,5,1e,y,a,0,8,w,v,l,16,k,r,m,9,1y,v,f,9,1n,7,0,d,o,7,9,6,1g,1,9,4,3,8,z,2,0,9,1w,4,3,1,c,1,0,z,h,1,10,6,3,1q,6,1,0,1,3,1,e,1,9,7,1m,5,9,6,3,1,7,2,1,2,l,1,6,1,1,1,4,1,9,2,1,2,2,2,0,6,0,5,6,2,6,3,4,b,9,1,0,2,0,1,11,1,9,1,0,2,0,1,3,1,7,d,1,t,22,5,9,4,3,u,1x,1,0,8,9,4m,1h,2,8,n,5,y,1s,3,0,b,9,12,1k,7,9,6,j,s,q,2,e,4,9,6,6,55,1m,2t,21,l,7,2,0,2,7,1,1,1,t,1,1,2,8,c,9,1y,7,2,19,2,7,1,1,r,1q,8,0,8,21,3,0,i,20,2v,7,2g,w,f,9,6,8,1,18,1,8,f,9,o,t,2,l,1,d,21,6,1,1,1,17,3,0,1,1,1,8,8,9,6,5,1,1,1,10,1,1,1,5,7,9,6,17,4,9,6u,m,9,g,1,14,3,4,d,a,2d,0,27,pl,6e,5f,218,2o,f,tr,g,l,a,32y,5,g6,5a1,1l,1c6,fs,7,u,1,9,6,26,1,9,6,t,2,4,b,1i,9,3,c,9,9,k,5,i,c0,18,3,9,5i,1r,w,o,2,o,18,22,4,1k,7,g,1s,1,1,1,b,3,c,5p1,15,v,2p,36,6pp,3,1,6,1,1,1,82,f,0,t,2,2,0,e,3,8,az,1s4,2y,5,c,3,8,7,9,3,1,381,9,ee,19,2,m,f2,4,3,5,8,7,2,6,u,3,44,2,cb,2c,1,1y,1,1,2,0,2,1,2,3,1,b,1,0,1,6,1,1s,1,3,2,7,1,6,1,r,1,3,1,4,1,0,3,6,1,9f,2,o,1,o,1,u,1,o,1,u,1,o,1,u,1,o,1,u,1,o,1,7,2,1d,e8,1i,4,1d,8,0,e,0,m,4,1,e,uo,u,6,5,5x,6,1,g,2,6,1,1,1,4,5,1p,x,0,34,18,3,d,2,9,4,0,8x,u,h,1l,d2,15,5y,16,5h,u,1,l,8,1,68,6,1,3,1,1,1,e,1,5g,b,6,15,23,4,9,x2,3,1,q,1,1,1,0,2,0,1,9,1,3,1,0,1,0,6,0,4,0,1,0,1,0,1,2,1,1,1,0,2,0,1,0,1,0,1,0,1,0,1,1,1,0,2,3,1,6,1,3,1,3,1,0,1,9,1,g,5,2,1,4,1,g,2lw,9,sm,wyn,w,3dp,2,4gd,2,5rk,f,h9,1wi,f1,15u,3t6,5,6jt,f62u,6n'));
	const EMOJI_PATTERN = createRangeSet('4p,0,4,0,68d,0,c,0,60,0,m,0,2i,5,f,1,a7,1,c,0,4m,0,p,a,4,2,5j,0,6f,1,a,0,9,0,1m,3,1,4,9,0,2,0,2,1,2,0,4,0,2,0,1,1,2,0,3,0,3,1,8,2,5,0,1,0,5,b,b,1,2,0,1,1,1,0,i,0,2,1,i,5,1,0,1,1,3,1,5,0,2,1,4,1,b,1,5,1,2,0,5,1,1,0,1,1,k,1,5,5,1,3,2,0,4,0,2,0,2,5,1,0,2,0,1,0,1,0,6,0,3,0,6,0,a,1,f,0,2,0,4,0,1,0,4,2,1,0,b,1,1c,2,9,0,e,0,e,0,ac,1,cv,2,j,1,1f,0,4,0,yi,0,c,0,gp,0,1,0,2fze,0,13,3,2s,b,f,1,f,0,e,1,11,9,34,1,c,1,e,0,2,9,j,1j,r,e,a,0,k,0,2,8,1,3,9,m,6,57,2,33,2,1,1,2,2,2a,2,2,1,7a,1,1q,b,5,1,n,7,1,2,7,c,0,2,3,2,0,4,1,d,1,2,0,8,1,9,0,5,2,c,2,8,2,2,0,1,0,4,0,6,0,3,0,6,2d,1c,1x,5,7,2,g,3,0,1,5,2,c,62,11,c,3,1k,7,a,5,14,7,u,1,c,3,2,d,9,12,c,1a,1,9,1,54,2g,7,e,41,74,sd');
	const INVISIBLE = CodePointCheck.pattern(createRangeSet('0,v,2n,w,d,0,11u,5,m,0,5c,0,1d,0,ao,1,28,0,2zv,0,1ks,4,q,4,1d,4,1,9,109c,6in,16n,0,6x,2,3b5,0,f,0,6zm,f,qxs,3,43z,7,h406,0,u,2n,1egw,1ekd,2,1ekd'));
	const ZWNJ = 0x200C;
	const ZWJ = 0x200D;
	const SOFT_HYPHEN = 0xAD;
	const UNICODE_PUNCTUATION = CodePointCheck.pattern(createRangeSet('x,2,1,5,1,3,a,1,3,1,q,2,1,0,r,0,1,0,z,0,5,0,3,0,a,1,3,0,3,0,ji,0,8,0,cy,5,15,1,1f,0,1,0,2,0,2,0,18,1,k,1,1,1,d,0,1,2,22,3,2u,0,17,d,6h,2,1i,e,v,0,79,1,a,0,3w,0,3c,0,3d,0,au,0,c,0,a7,0,2i,0,a,1,4o,e,1,0,11,3,1z,0,22,4,4,1,33,5,4r,0,h0,8,47,0,h9,0,18,1,26,2,1z,1,4d,2,1,2,11,a,8p,1,60,1,3k,6,1,5,4g,1,a,6,s,2,3g,3,1n,4,1q,1,1s,7,b,0,n0,n,8,j,1,c,1,b,u,1,e,1,hl,3,t,1,u5,d,27,1,v,9,b7,l,1r,3,w,1,l7,3,1,1,34,0,3z,1a,1,v,2,b,bn,2,4,9,2,b,g,0,c,0,2q,0,2i,0,mwy,1,7h,2,2r,0,a,0,37,5,ak,3,2e,1,14,2,1,0,1d,1,1b,0,2p,c,g,1,3g,3,3i,1,g,1,6x,0,g2a,1,5s,9,m,y,1,d,1,0,4,0,1,1,45,2,1,5,1,3,a,1,3,1,q,2,1,0,r,0,1,0,1,6,be,2,ik,0,1c,0,bi,0,kn,0,5j,0,v,0,7k,8,12,0,34,6,1u,6,2h,3,cx,0,8u,0,y,0,3o,4,18,3,59,6,31,1,1,3,3i,3,1c,1,27,3,4,0,d,0,1,2,2g,5,2z,0,8a,1,1,1,36,4,a,1,1,0,2w,0,6y,m,2x,2,s,c,24,0,3m,2,70,0,7c,2,4b,0,2k,7,2b,2,1,4,2l,9,5z,0,2n,4,16,1,hx,1,22,c,4v,0,vk,4,29o,1,bjv,1,3p,0,1t,4,8,0,fc,2,87,3,93,0,f5o,0,5wn,4,29f,0,ny,1'));
	const UNICODE_DELIMITER_PATTERN = createRangeSet('14,1,1d,0,1,0,t,0,1,0,19,0,f,0,2v2,3,1gd,1,1vf,7,p,1,a,1,1i,1,e,1,hl,3,t,1,u5,d,27,1,v,9,b7,l,1r,3,w,1,sk,3,3,1,1,1,e,1,2,9,o,0,i,7,bv,9,2,7,1,2,14im,1,5z,1,s,f,2,1,g,5,4p,1,1d,0,1,0,t,0,1,0,1,1,1,1');
	const RIGHT_SINGLE_QUOTE = 0x2019;
	const QUOTATION_MARK = CodePointCheck.pattern(createRangeSet('4r,0,f,0,670,7,p,1,2pz,3,3,1,1,1,e,1,2,1'));
	const INVISIBLE_MARKS = new Set([0x061C, 0x200B, 0x200E, 0x200F, 0x202A, 0x202B, 0x202C, 0x202D, 0x202E, 0x2060, 0x2066, 0x2067, 0x2068, 0x2069, 0xFEFF]);
	const SENTENCE_PUNCTUATION = CodePointCheck.pattern(createRangeSet('6c4,0,357,1r,14nk,f,g,1r,40,6n'));
	const BRACKET = CodePointCheck.pattern(createRangeSet('14,1,1d,0,1,0,t,0,1,0,2ws,3,1gd,1,1vh,0,3,0,12,1,1i,1,e,1,hl,3,t,1,u5,d,27,1,v,9,b7,l,1r,3,w,1,tg,7,o,0,i,7,bv,9,2,7,1,2,14im,1,5z,1,s,f,2,1,g,5,4p,1,1d,0,1,0,t,0,1,0,1,1,1,1'));
	const WAVE_DASH = 0x301C;
	const THAI_FIRST = 0x0E00;
	const SPACELESS_SCRIPT = CodePointCheck.pattern(createRangeSet('53,0,ec,0,q,0,17,0,1,0,t,0,d,0,24v,1l,5,r,11,1,1,0,1,4,1,n,1,0,1,m,2,4,1,0,1,6,1,9,2,3,80,4f,2o,73,134,2l,2,9,6,9,di,v,41s,p,1,2g,c,5x,q,f,1,2,1,c,1,c,1,k,1,8,1,2d,2,2u,1d,2l,1,f,w,11,9,1b,1,13,o,u,1,1c,f,b,4,4g,a,4,2o,u,1,533,1s,g73,1ds,7,fa,0,1d,s,2r,u,2p,v,ao,8mb,c,m,4,1c,6is,a5,2,2x,ob,1,7u,2l,3,5,2,5,2,5,2,2,4j7,j,hku,1,c,6,cmx,3,1,6,1,1,1,82,f,0,t,2,2,0,e,3,6pk,h,61a,0,27,1,2pa,wyn,w,3dp,2,4gd,2,5rk,f,h9,1wi,f1,15u,3t6,5,6jt'));
	const UNICODE_SYMBOL = CodePointCheck.pattern(createRangeSet('z,1,5,1,4,9,2,2,v,0,1,0,r,0,1,0,z,4,1,1,2,0,1,3,2,0,3,0,u,0,v,0,cq,3,c,d,5,6,1,0,1,g,39,0,e,1,34,0,3v,0,7e,2,3a,2,2,0,2,1,5q,0,a,0,j,1,6v,0,7,1,3s,0,a1,1,6,1,6t,0,3i,0,3m,7,3o,0,5r,0,15,0,5h,0,5d,2,f,0,1,2,2,5,k,0,1,0,1,0,3p,7,1,5,1,1,5,3,5h,1,kw,9,k3,0,a5,0,9w,0,4d,x,9t,9,9,8,u8,0,1,2,b,2,d,2,d,2,d,1,e,0,1a,0,7,0,4,0,8,0,13,2,d,2,j,x,x,0,s,1,1,3,1,1,a,0,1,2,5,5,1,0,1,0,1,0,4,0,a,2,4,4,5,3,1,0,1m,1,4,af,4,s,2,72,m,a,29,25,m,h3,18,1c,2,u,a,b6,m,1q,4,v,2,ad,2,3t,6d,5,9x,1,1a,p,1,2g,c,5x,q,f,4,0,d,1,c,0,f,0,5,1,5,2,2j,1,6r,1,4,9,w,11,9,0,g,u,b,t,8,0,f,v,a,12,f,8v,534,1r,h3k,1i,ft,m,9,1,2v,1,4d,3,a,3,fx,2,69,0,e,1,fr1,0,3s,w,a5,f,1s,1,1i,7,18,3,f,0,2a,0,1,2,2,0,4a,0,6,0,g,2,v,0,1,0,r,0,1,0,3l,6,1,6,d,1,8p,8,1l,g,2,2,1,c,3,0,1b,18,1a2,1,gf,0,jp,1,8x,7,1nq,0,1p1,s,eve,3,5,0,g2e,0,31f,6n,a,2,3,c3,6,m,f,g,2n,37,1o,6t,a,12,2,1n,5,2,m,1,7,t,4,1o,l,1t,3,0,56,2e,oa,0,p,0,v,0,p,0,v,0,p,0,v,0,p,0,v,0,p,0,1o,e7,1j,3,1e,7,1,d,1,1,1c8,0,bz,0,1ws,0,3,0,3h,0,ch,1,7i,73,d,22t,1,2j,a,0,5,sd,guua,2n'));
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
			this.#parser = new TextParser(text);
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
	/**
	 * The index the web `LAST_SCHEME_START_PATTERN` of `bare-link-matcher.ts` gives to `search`: the start of the
	 * part after the last dot or hyphen, or -1 when there is no such delimiter or nothing follows it.
	 *
	 * The pattern is a lookbehind, which J2V8 and old JavaScriptCore cannot parse, so the mobile build of
	 * ui.link-parser inlines this text instead.
	 */
	function lastSchemeStart(value)
	{
		const delimiter = Math.max(value.lastIndexOf('.'), value.lastIndexOf('-'));
		if (delimiter === -1 || delimiter === value.length - 1)
		{
			return -1;
		}

		return delimiter + 1;
	}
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
			const schemeStart = cursor.peek() === COLON$1 ? lastSchemeStart(host.value) : -1;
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
		#tree = new TokenTree({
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
			} = Type.isPlainObject(options) ? options : {};
			const hrefs = new HrefBuilder(defaultProtocol === 'http' ? 'http' : 'https');
			const schemes = new SchemeSet(createDefaultHandlers(hrefs), Type.isArray(protocols) ? protocols : undefined);
			const schemeMatcher = new SchemeMatcher(schemes);
			this.#matchers = [schemeMatcher, new BareLinkMatcher(hrefs)];
			this.#schemeMatchers = [schemeMatcher];
		}
		parse(text) {
			if (!Type.isStringFilled(text)) {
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

});