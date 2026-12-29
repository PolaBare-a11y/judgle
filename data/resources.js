/* RESOURCE LIBRARY - add or edit videos, PDFs and links here. Tags drive the filter buttons.
   landing: the video shows real landings with this one deduction. The Landing Deductions Trainer offers it after a wrong stability
   answer in the same discipline ('DMT', 'TUM' or 'TRP') and deduction. On TRP the deduction is outbounce and stability together. */
const resourceData = [
	{
		id: 'res3',
		type: 'video',
		title: 'TRP Instability Deductions - No Deduction',
		description: 'A compilation of routine finishes with no outbounce or stability deductions',
		videoId: '6NX9BeV8r2o',
		landing: { discipline: 'TRP', deduction: 0 },
		tags: ['Execution']
	},
	{
		id: 'res4',
		type: 'video',
		title: 'TRP Instability Deductions - 0.1 Deduction',
		description: 'A compilation of routine finishes with 0.1 for outbounce or stability deductions',
		videoId: 'Qs65j_Tos7Q',
		landing: { discipline: 'TRP', deduction: 0.1 },
		tags: ['Execution']
	},
	{
		id: 'res5',
		type: 'video',
		title: 'TRP Instability Deductions - 0.2 Deduction',
		description: 'A compilation of routine finishes with 0.2 for instability (outbounce included)',
		videoId: '1RbzrN0n8dE',
		landing: { discipline: 'TRP', deduction: 0.2 },
		tags: ['Execution']
	},
	{
		id: 'res1',
		type: 'pdf',
		title: 'Competition Information Sheets',
		description: 'Essential information sheets for CJP/DD Rules, and ToF Machine functionality',
		url: 'https://drive.google.com/file/d/1c97Evq53z6jOxgvf_FqmSsjBGzmwubA_/view?usp=sharing',
		tags: ['CJP', 'DD']
	},
	{
		id: 'res2',
		type: 'pdf',
		title: 'Execution Reference Guide',
		description: 'Quick reference guide for execution judging for each discipline',
		url: 'https://drive.google.com/file/d/1gWkP7un3DrwY4vEtg-dvHfzlKpZ1oK4P/view?usp=sharing',
		tags: ['Execution']
	},
	{
		id: 'res6',
		type: 'video',
		title: 'DMT Instability Deductions - No Deduction',
		description: 'A compilation of routine finishes with no deductions for instability',
		videoId: 'Nxg5WjYFfvM',
		landing: { discipline: 'DMT', deduction: 0 },
		tags: ['Execution']
	},
	{
		id: 'res7',
		type: 'video',
		title: 'DMT Instability Deductions - 0.1 Deduction',
		description: 'A compilation of routine finishes with 0.1 deduction for instability',
		videoId: 'ljnwU-s5pi8',
		landing: { discipline: 'DMT', deduction: 0.1 },
		tags: ['Execution']
	},
	{
		id: 'res8',
		type: 'video',
		title: 'DMT Instability Deductions - 0.2 Deduction',
		description: 'A compilation of routine finishes with 0.2 deduction for instability',
		videoId: 'HJF5reAIkU4',
		landing: { discipline: 'DMT', deduction: 0.2 },
		tags: ['Execution']
	},
	{
		id: 'res9',
		type: 'video',
		title: 'DMT Instability Deductions - 0.3 Deduction',
		description: 'A compilation of routine finishes with 0.3 deduction for instability',
		videoId: '4P8YqcmX1xk',
		landing: { discipline: 'DMT', deduction: 0.3 },
		tags: ['Execution']
	},
	{
		id: 'res10',
		type: 'video',
		title: 'DMT Instability Deductions - 1.0 Deduction',
		description: 'A compilation of routine finishes with 1.0 deduction for instability',
		videoId: '9QfVUR-8ZpY',
		landing: { discipline: 'DMT', deduction: 1 },
		tags: ['Execution']
	},
	{
		id: 'res11',
		type: 'video',
		title: 'Using the Qira Software',
		description: 'A walk-through of the Eurotramp Qira HD software: starting a routine, reviewing it and reading the results. Practise it in the Qira HD Simulator.',
		videoId: 'TWkk8dZDUqM',
		tags: ['HD']
	},
	{
		id: 'res12',
		type: 'video',
		title: 'Eurotramp HD Machine Recovery Process',
		description: 'What to do when the HD machine fails mid-competition: switching to the backup and recovering the results.',
		videoId: 'Qq4HtR0FEMQ',
		tags: ['HD']
	}
];
