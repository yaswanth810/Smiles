import type { Config } from 'tailwindcss'

const config: Config = {
	content: [
		'./pages/**/*.{js,ts,jsx,tsx,mdx}',
		'./components/**/*.{js,ts,jsx,tsx,mdx}',
		'./app/**/*.{js,ts,jsx,tsx,mdx}',
	],
	theme: {
		extend: {
			backgroundImage: {
				'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
				'gradient-conic': 'conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))',
				'loading-overlay': 'rgba(0, 0, 0, 0.5)',
			},
			animation: {
				'shimmer': 'shimmer 2s infinite',
				'bounce': 'bounce 1s infinite',
				'pulse': 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
			},
			keyframes: {
				shimmer: {
					'0%': { transform: 'translateX(-100%)' },
					'100%': { transform: 'translateX(100%)' },
				},
				bounce: {
					'0%, 100%': {
						transform: 'translateY(-25%)',
						'animation-timing-function': 'cubic-bezier(0.8, 0, 1, 1)',
					},
					'50%': {
						transform: 'translateY(0)',
						'animation-timing-function': 'cubic-bezier(0, 0, 0.2, 1)',
					},
				},
			},
			colors: {
				'neubrutalist': {
					'yellow': '#FFE5E5',
					'green': '#90EE90',
					'pink': '#FFB6C1',
					'blue': '#2B9FE9',
				},
			},
			boxShadow: {
				'neubrutalist': '4px 4px 0px 0px rgba(0,0,0,1)',
				'neubrutalist-lg': '8px 8px 0px 0px rgba(0,0,0,1)',
				'neubrutalist-hover': '6px 6px 0px 0px rgba(0,0,0,1)',
				'neubrutalist-active': '2px 2px 0px 0px rgba(0,0,0,1)',
			},
		},
	},
	plugins: [require('tailwindcss-animate')],
}
export default config
