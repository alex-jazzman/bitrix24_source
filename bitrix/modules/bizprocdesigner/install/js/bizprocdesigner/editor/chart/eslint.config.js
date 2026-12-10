import rootConfig from '../../../../../../eslint.config.js';

export default [
	...rootConfig,
	{
		files: ['src/**/*.js'],
		languageOptions: {
			globals: {
				$Values: 'readonly',
				$ReadOnlyArray: 'readonly',
				$ReadOnlyMap: 'readonly',
				$Shape: 'readonly',
				$Keys: 'readonly',
			},
		},
	},
];
