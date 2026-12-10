type FeedbackForm = {
	zones: string[];
	id: number;
	lang: string;
	sec: string;
};

// Region mappings follow the BitrixGPT chat forms in im/install/js/im/v2/lib/feedback/src/const/const.js.
export const AiAssistantFormsV2: FeedbackForm[] = [
	{ zones: ['en'], id: 834, lang: 'en', sec: 'qnauno' },
	{ zones: ['ru', 'by', 'kz', 'uz'], id: 2982, lang: 'ru', sec: 'vqmcxn' },
];

export const AiAssistantFormsLegacy: FeedbackForm[] = [
	{ zones: ['es'], id: 838, lang: 'es', sec: 'm82wkx' },
	{ zones: ['en'], id: 834, lang: 'en', sec: 'qnauno' },
	{ zones: ['de'], id: 836, lang: 'de', sec: 'frcsm3' },
	{ zones: ['com.br'], id: 840, lang: 'com.br', sec: 'ufjnte' },
	{ zones: ['ru', 'kz', 'by', 'uz'], id: 2982, lang: 'ru', sec: 'vqmcxn' },
];
