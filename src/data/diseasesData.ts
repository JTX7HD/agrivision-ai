/**
 * Safety policy: no product doses and no named active ingredients here until each is backed by a cited,
 * approved Indian source (CIB&RC label / ICAR / state agricultural university). Chemical advice points to the KVK.
 *
 * Source policy: an entry with `sources` was compared line by line with the listed extension publication
 * on the `checked` date, and lines the source did not support were removed. Entries without `sources` are
 * older curated text that has NOT been checked yet (the chat shows "source check pending" for them).
 * The checked sources are US university extension guides (Indian sources such as TNAU and Vikaspedia
 * could not be reached from the build environment); a local agriculture officer should confirm advice
 * for Indian conditions.
 */
import type { DiseaseKnowledge, CropId, KnowledgeSource } from '../models/types.ts';

const CHECKED = '2026-12-03';

const SRC = {
  ukyVg25: {
    title: 'Foliar Diseases of Tomato: Early Blight, Septoria Leaf Spot, Target Spot (PPFS-VG-25)',
    publisher: 'University of Kentucky Cooperative Extension, Plant Pathology',
    url: 'https://plantpathology.mgcafe.uky.edu/sites/plantpathology.ca.uky.edu/files/PPFS-VG-25.pdf',
    published: 'October 2025',
    checked: CHECKED,
  },
  ukyVg52: {
    title: 'Leaf Mold of Tomato (PPFS-VG-52)',
    publisher: 'University of Kentucky Cooperative Extension, Plant Pathology',
    url: 'https://plantpathology.mgcafe.uky.edu/sites/plantpathology.ca.uky.edu/files/PPFS-VG-52.pdf',
    published: 'August 2025',
    checked: CHECKED,
  },
  ucipmSpiderMites: {
    title: 'Pest Notes: Spider Mites (Publication 7405)',
    publisher: 'UC Statewide IPM Program, University of California ANR',
    url: 'https://ipm.ucanr.edu/home-and-landscape/spider-mites/',
    published: 'Updated 12/2011',
    checked: CHECKED,
  },
  ucipmTylcv: {
    title: 'Tomato Yellow Leaf Curl — Tomato Pest Management Guidelines (Publication 3470)',
    publisher: 'UC Statewide IPM Program, University of California ANR',
    url: 'https://ipm.ucanr.edu/agriculture/tomato/tomato-yellow-leaf-curl/',
    published: 'Text updated 12/2013',
    checked: CHECKED,
  },
  ucipmPotatoEarlyBlight: {
    title: 'Early Blight — Potato Pest Management Guidelines (Publication 3463)',
    publisher: 'UC Statewide IPM Program, University of California ANR',
    url: 'https://ipm.ucanr.edu/agriculture/potato/early-blight/',
    published: 'Text updated 08/2007',
    checked: CHECKED,
  },
  ucipmPotatoLateBlight: {
    title: 'Late Blight — Potato Pest Management Guidelines (Publication 3463)',
    publisher: 'UC Statewide IPM Program, University of California ANR',
    url: 'https://ipm.ucanr.edu/agriculture/potato/late-blight/',
    published: 'Text updated 03/2019',
    checked: CHECKED,
  },
  ucipmPepperPowderyMildew: {
    title: 'Powdery Mildew — Peppers Pest Management Guidelines (Publication 3460)',
    publisher: 'UC Statewide IPM Program, University of California ANR',
    url: 'https://ipm.ucanr.edu/agriculture/peppers/powdery-mildew/',
    published: 'Text updated 05/2010',
    checked: CHECKED,
  },
} satisfies Record<string, KnowledgeSource>;

export const DISEASES_KNOWLEDGE_BASE: Record<string, DiseaseKnowledge> = {
  'tomato-bacterial-spot': {
    id: 'tomato-bacterial-spot',
    cropId: 'tomato',
    name: 'Tomato Bacterial Spot',
    scientificName: 'Xanthomonas perforans',
    description: 'A bacterial infection affecting foliage, stems, and fruit under warm, wet weather conditions.',
    commonSymptoms: [
      'Small (1–3 mm) dark, water-soaked spots on leaf blades',
      'Lesions turning dark brown to black with faint yellow chlorotic halos',
      'Premature defoliation in severe, unmanaged field conditions'
    ],
    generalManagement: [
      'Remove and safely destroy heavily infected crop debris',
      'If spots keep spreading, ask your local agriculture officer (KVK) which bactericide is approved for this crop and the correct dose',
      'Avoid working in wet fields or using overhead sprinkler irrigation'
    ],
    preventativeMeasures: [
      'Use certified pathogen-free seeds and transplants',
      'Practice 2 to 3 year crop rotation with non-solanaceous crops'
    ]
  },

  'tomato-early-blight': {
    id: 'tomato-early-blight',
    cropId: 'tomato',
    name: "Tomato Early Blight",
    scientificName: "Alternaria spp.",
    description: "A fungal leaf disease that starts on the older, lower leaves and is favoured by warm, wet weather.",
    commonSymptoms: [
      'Spots appear first on the older, lower leaves',
      'Small brown to black round or oval spots with rings inside, like a target',
      'The leaf around the spots turns yellow or brown; leaves wither and drop'
    ],
    generalManagement: [
      'Remove affected lower leaves and stake plants so leaves dry faster',
      'If spots keep spreading, ask your local agriculture officer (KVK) which fungicide is approved for this crop and the correct dose',
      'Water at the base of the plant; avoid overhead watering',
      'Mulch the soil so rain does not splash spores onto the leaves'
    ],
    preventativeMeasures: [
      'Rotate crops for 2 to 3 years, and do not follow with potato or brinjal (eggplant)',
      'Control weeds, space plants for good air flow, and remove plant debris after harvest'
    ],
    sources: [SRC.ukyVg25]
  },

  'tomato-late-blight': {
    id: 'tomato-late-blight',
    cropId: 'tomato',
    name: 'Tomato Late Blight',
    scientificName: 'Phytophthora infestans',
    description: 'A destructive oomycete pathogen capable of spreading rapidly during cool, humid, wet weather.',
    commonSymptoms: [
      'Irregular water-soaked dark gray to purplish-black necrotic lesions',
      'White downy fungal growth visible on undersides of foliage during wet conditions',
      'Rapid leaf collapse and stem wilting under high moisture'
    ],
    generalManagement: [
      'Uproot and destroy heavily infected plants immediately away from fields',
      'Switch from overhead sprinkler to base drip irrigation',
      'This disease can spread within days in cool, wet weather; contact your local agriculture officer (KVK) quickly for an approved fungicide and dose'
    ],
    preventativeMeasures: [
      'Plant certified disease-resistant varieties',
      'Ensure good soil drainage and solar canopy exposure'
    ]
  },

  'tomato-leaf-mold': {
    id: 'tomato-leaf-mold',
    cropId: 'tomato',
    name: "Tomato Leaf Mold",
    scientificName: "Passalora fulva",
    description: "A fungal leaf disease most common in greenhouses and polyhouses, favoured by warm (above about 21 °C) and humid (above 85%) air.",
    commonSymptoms: [
      'Pale green or yellow spots on the upper side of older leaves first',
      'Green, velvet-like mould on the underside below the spots',
      'Affected leaves turn brown and shrivel'
    ],
    generalManagement: [
      'Ventilate the greenhouse and space plants to lower humidity',
      'Prune and stake plants, and remove infected leaves',
      'Water at the base of the plant; avoid overhead watering'
    ],
    preventativeMeasures: [
      'Grow resistant varieties',
      'After the crop, remove plant debris (do not compost it) and clean stakes'
    ],
    sources: [SRC.ukyVg52]
  },

  'tomato-septoria-leaf-spot': {
    id: 'tomato-septoria-leaf-spot',
    cropId: 'tomato',
    name: "Tomato Septoria Leaf Spot",
    scientificName: "Septoria lycopersici",
    description: "A fungal leaf disease that usually appears on the lower leaves after the first fruits set.",
    commonSymptoms: [
      'Small round spots with grey-tan centres and dark edges, often with a yellow halo',
      'Tiny black dots (spore bodies) inside the spots',
      'Spots join together and leaves drop, starting with the lower leaves'
    ],
    generalManagement: [
      'Remove affected lower leaves early',
      'Stay out of the crop while leaves are wet: people, tools and insects moving through wet plants spread it',
      'If spots keep spreading, ask your local agriculture officer (KVK) which fungicide is approved for this crop and the correct dose'
    ],
    preventativeMeasures: [
      'Rotate crops for 2 to 3 years',
      'Control weeds and remove plant debris after harvest'
    ],
    sources: [SRC.ukyVg25]
  },

  'tomato-spider-mites': {
    id: 'tomato-spider-mites',
    cropId: 'tomato',
    name: "Two-Spotted Spider Mite Damage",
    scientificName: "Tetranychus urticae",
    description: "Tiny mites that feed on the underside of leaves. They increase quickly in hot, dusty, dry conditions.",
    commonSymptoms: [
      'Fine pale speckling (stippling) on the leaves',
      'Leaves turn yellow, bronze or reddish and may drop',
      'Fine webbing and groups of tiny mites on the underside of leaves'
    ],
    generalManagement: [
      'Spray the underside of leaves with a strong stream of water',
      'Water plants enough: water-stressed plants are hit harder',
      'If mites keep spreading, ask your KVK about an approved mite control product and how to use it safely'
    ],
    preventativeMeasures: [
      'Reduce dust on and around the plants',
      'Avoid broad-spectrum insect sprays, which also kill the natural enemies of mites'
    ],
    sources: [SRC.ucipmSpiderMites]
  },

  'tomato-target-spot': {
    id: 'tomato-target-spot',
    cropId: 'tomato',
    name: "Tomato Target Spot",
    scientificName: "Corynespora cassiicola",
    description: "A fungal leaf disease favoured by long leaf wetness (16 hours or more). It looks almost the same as early blight.",
    commonSymptoms: [
      'Starts on older leaves inside the plant canopy',
      'Pinpoint water-soaked spots turn brown, then develop light centres, dark edges and rings',
      'Some varieties show yellow halos; easily confused with early blight or bacterial spot'
    ],
    generalManagement: [
      'Remove lower leaves and space plants so the canopy dries quickly',
      'Water at the base of the plant; avoid overhead watering',
      'If spots keep spreading, ask your local agriculture officer (KVK) which fungicide is approved for this crop and the correct dose'
    ],
    preventativeMeasures: [
      'Remove or plough in crop debris after harvest',
      'Rotate crops; no resistant varieties are known'
    ],
    sources: [SRC.ukyVg25]
  },

  'tomato-yellow-leaf-curl-virus': {
    id: 'tomato-yellow-leaf-curl-virus',
    cropId: 'tomato',
    name: "Tomato Yellow Leaf Curl Virus (TYLCV)",
    scientificName: "Tomato yellow leaf curl virus (geminivirus)",
    description: "A virus spread by whiteflies (Bemisia) and by moving infected seedlings. Symptoms can take up to 3 weeks to appear.",
    commonSymptoms: [
      'Small leaves that curl upward and crumple, with yellowing between the veins and at the edges',
      'Stunted, upright, bushy plants with short gaps between leaves',
      'Flowers drop and fruit yield falls sharply'
    ],
    generalManagement: [
      'Pull out diseased plants early, while only a few are infected',
      'Control weeds in and around the field',
      'Manage whiteflies; ask your KVK which methods are approved'
    ],
    preventativeMeasures: [
      'Grow TYLCV-resistant varieties and plant virus-free, whitefly-free seedlings',
      'Cover young plants with fine-mesh net to keep whiteflies out, and remove old crop residue'
    ],
    sources: [SRC.ucipmTylcv]
  },

  'tomato-mosaic-virus': {
    id: 'tomato-mosaic-virus',
    cropId: 'tomato',
    name: 'Tomato Mosaic Virus (ToMV)',
    scientificName: 'Tobamovirus (ToMV)',
    description: 'A mechanically transmitted virus causing mosaic discoloration and foliage distortion.',
    commonSymptoms: [
      'Alternating light green and dark green mosaic patches on leaves',
      'Distorted, narrow, stringy or "shoestring" leaf growth',
      'Internal fruit browning and general plant stunting'
    ],
    generalManagement: [
      'Rogue out and destroy symptomatic viral plants',
      'Wash hands thoroughly with soap before handling healthy foliage'
    ],
    preventativeMeasures: [
      'Use certified virus-free seeds',
      'Avoid tobacco product use near crop plants'
    ]
  },

  'tomato-healthy': {
    id: 'tomato-healthy',
    cropId: 'tomato',
    name: 'Healthy Tomato Leaf',
    scientificName: 'Solanum lycopersicum',
    description: 'No pathogenic lesions, chlorosis, or necrotic spots detected.',
    commonSymptoms: [
      'Uniform deep green leaf blade coloration',
      'Smooth blade margins without chlorotic halos or spots',
      'Turgid stem structure and intact leaf cuticle'
    ],
    generalManagement: [
      'Maintain regular irrigation and balanced organic fertilization',
      'Inspect crop leaves weekly for early pest or fungal activity'
    ],
    preventativeMeasures: [
      'Continue regular soil compost enrichment',
      'Ensure consistent morning root watering'
    ]
  },

  // -------------------------------------------------------------
  // POTATO (Solanum tuberosum) - Intended Additional Crop 1
  // -------------------------------------------------------------
  'potato-early-blight': {
    id: 'potato-early-blight',
    cropId: 'potato',
    name: "Potato Early Blight",
    scientificName: "Alternaria solani",
    description: "A fungal disease that starts on the oldest leaves, mainly on stressed or ageing plants. Warm, wet leaves favour it.",
    commonSymptoms: [
      'Dark brown round to angular spots, about 3 to 4 mm, on the oldest leaves',
      'Rings inside the spots, like a target',
      'Badly infected leaves turn yellow and drop; tubers can get a brown, corky dry rot'
    ],
    generalManagement: [
      'Keep plants growing well: proper fertiliser and watering, and control other pests',
      'Check the crop routinely and keep records',
      'If spots keep spreading, ask your local agriculture officer (KVK) which fungicide is approved for this crop and the correct dose'
    ],
    preventativeMeasures: [
      'Where possible, grow later-maturing, longer-season varieties',
      'Dew, rain or sprinklers that keep leaves wet favour infection'
    ],
    sources: [SRC.ucipmPotatoEarlyBlight]
  },

  'potato-late-blight': {
    id: 'potato-late-blight',
    cropId: 'potato',
    name: "Potato Late Blight",
    scientificName: "Phytophthora infestans",
    description: "A fast-spreading disease favoured by humidity above 90% and mild temperatures (about 10 to 26 °C).",
    commonSymptoms: [
      'Pale to dark green, water-soaked, irregular spots with a yellowish border',
      'Spots grow fast and turn brown to purplish-black',
      'White mould at the spot edges on the leaf underside in humid weather; tubers get a firm brown rot'
    ],
    generalManagement: [
      'This disease can spread within days in cool, wet weather; contact your local agriculture officer (KVK) quickly for an approved fungicide and dose',
      'Remove cull piles (heaps of discarded potatoes) and volunteer potato plants',
      'Where blight occurred, kill the vines fully and wait 2 to 3 weeks before harvest'
    ],
    preventativeMeasures: [
      'Plant certified seed tubers',
      'Allow good air movement so leaves dry every day; overhead watering can favour the disease'
    ],
    sources: [SRC.ucipmPotatoLateBlight]
  },

  'potato-healthy': {
    id: 'potato-healthy',
    cropId: 'potato',
    name: 'Healthy Potato Foliage',
    scientificName: 'Solanum tuberosum',
    description: 'Healthy compound potato foliage with no lesions, blight spots, or chlorosis.',
    commonSymptoms: [
      'Vibrant green pinnate leaf blades with uniform texture',
      'Clean margins free of necrosis or fungal sporulation',
      'Erect, robust stem habit'
    ],
    generalManagement: [
      'Maintain balanced nitrogen-potassium soil fertility',
      'Ensure regular hill weeding and drip irrigation'
    ],
    preventativeMeasures: [
      'Monitor weekly for potato beetle or early blight spots',
      'Avoid water stress during tuber initiation'
    ]
  },

  // -------------------------------------------------------------
  // PEPPER / CHILLI (Capsicum annuum) - Intended Additional Crop 2
  // -------------------------------------------------------------
  'pepper-bacterial-spot': {
    id: 'pepper-bacterial-spot',
    cropId: 'chilli',
    name: 'Pepper Bacterial Spot',
    scientificName: 'Xanthomonas campestris pv. vesicatoria',
    description: 'Bacterial pathogen causing small, irregular dark spots on leaves, stems, and bell/chilli peppers.',
    commonSymptoms: [
      'Small, circular or irregular water-soaked spots on foliage',
      'Lesions turning dark brown to black with slightly raised centers',
      'Extensive yellowing and defoliation under warm, wet conditions'
    ],
    generalManagement: [
      'If spots keep spreading, ask your local agriculture officer (KVK) which bactericide is approved for this crop and the correct dose',
      'Avoid working among wet plants to prevent mechanical bacterial transmission',
      'Remove and destroy infected plant residues post-harvest'
    ],
    preventativeMeasures: [
      'Use certified pathogen-free pepper seeds and transplants',
      'Rotate fields away from solanaceous crops for at least 2 seasons'
    ]
  },

  'pepper-healthy': {
    id: 'pepper-healthy',
    cropId: 'chilli',
    name: 'Healthy Pepper Leaf',
    scientificName: 'Capsicum annuum',
    description: 'Healthy, intact pepper/chilli foliage showing normal green coloration and leaf turgor.',
    commonSymptoms: [
      'Glossy, deep green entire leaf blades with smooth margins',
      'No water-soaked spots, stippling, or chlorotic halos',
      'Normal branching and flower bud formation'
    ],
    generalManagement: [
      'Ensure well-drained soil and consistent soil moisture',
      'Apply organic mulch to maintain root zone temperature'
    ],
    preventativeMeasures: [
      'Inspect for aphids and thrips weekly',
      'Maintain balanced calcium levels to prevent blossom-end rot'
    ]
  },

  // -------------------------------------------------------------
  // CHILLI (Capsicum annuum) - KrishokTech 8-Class Production Pathology
  // -------------------------------------------------------------
  'chilli-bacterial-spot': {
    id: 'chilli-bacterial-spot',
    cropId: 'chilli',
    name: 'Chilli Bacterial Spot',
    scientificName: 'Xanthomonas campestris pv. vesicatoria',
    description: 'Bacterial pathogen causing small, water-soaked necrotic lesions on chilli foliage and fruit.',
    commonSymptoms: [
      'Small water-soaked leaf spots turning dark brown or black with chlorotic halos',
      'Lesions coalesce leading to extensive leaf yellowing and premature defoliation',
      'Sunken scabby spots on green and ripe chilli pods'
    ],
    generalManagement: [
      'If spots keep spreading, ask your local agriculture officer (KVK) which bactericide is approved for this crop and the correct dose',
      'Avoid handling wet plants or using overhead sprinkler irrigation',
      'Safely remove and bury severely infected crop residue'
    ],
    preventativeMeasures: [
      'Use certified disease-free hot water-treated seeds (50°C for 25 min)',
      'Practice 2 to 3 year crop rotation away from solanaceous plants'
    ]
  },

  'chilli-cercospora-leaf-spot': {
    id: 'chilli-cercospora-leaf-spot',
    cropId: 'chilli',
    name: 'Chilli Cercospora Leaf Spot (Frog-Eye Spot)',
    scientificName: 'Cercospora capsici',
    description: 'Fungal pathogen causing circular lesions with distinctive light gray centers and dark reddish-brown borders.',
    commonSymptoms: [
      'Circular leaf lesions with distinctive ash-gray or white centers (frog-eye appearance)',
      'Dark reddish-brown prominent margins surrounding spots',
      'Extensive leaf chlorosis and leaf drop under warm, humid conditions'
    ],
    generalManagement: [
      'If spots keep spreading, ask your local agriculture officer (KVK) which fungicide is approved for this crop and the correct dose',
      'Collect and safely burn fallen infected foliage to reduce inoculum',
      'Ensure good canopy airflow through proper plant spacing'
    ],
    preventativeMeasures: [
      'Use certified disease-free seed; ask your KVK about an approved seed treatment',
      'Avoid planting in low-lying, poorly drained fields'
    ]
  },

  'chilli-leaf-curl-virus': {
    id: 'chilli-leaf-curl-virus',
    cropId: 'chilli',
    name: 'Chilli Leaf Curl Virus (ChiLCV)',
    scientificName: 'Chilli leaf curl virus (Begomovirus / Geminiviridae)',
    description: 'Devastating viral complex transmitted by whiteflies causing severe foliar curling, dwarfing, and yield loss.',
    commonSymptoms: [
      'Severe upward and downward curling and puckering of leaves',
      'Leaf thickening, vein swelling, and reduction in leaf size',
      'Extreme plant stunting with bushy, bunched habit and flower drop'
    ],
    generalManagement: [
      'Deploy yellow sticky traps (15-20 per acre) to monitor and suppress whitefly vectors',
      'Control whiteflies and thrips, which spread the virus; ask your KVK which insect control is approved and safe for chilli',
      'Rogue out and destroy infected viral reservoir plants immediately'
    ],
    preventativeMeasures: [
      'Install 40-mesh insect-proof netting over seedling nursery beds',
      'Use barrier crops like maize, sorghum, or pearl millet around chilli borders'
    ]
  },

  'chilli-healthy': {
    id: 'chilli-healthy',
    cropId: 'chilli',
    name: 'Healthy Chilli Foliage',
    scientificName: 'Capsicum annuum',
    description: 'Healthy, vigorous chilli foliage showing uniform green pigmentation, smooth leaf margins, and robust turgor.',
    commonSymptoms: [
      'Smooth, deep green leaves without curling, lesions, or mosaic patterns',
      'Clean leaf undersides free of pests or fungal sporulation',
      'Normal internodal elongation with prolific flowering and fruit setting'
    ],
    generalManagement: [
      'Maintain balanced NPK fertigation with regular micro-irrigation',
      'Ensure consistent soil moisture without waterlogging root zones'
    ],
    preventativeMeasures: [
      'Routine weekly scouting for sap-sucking pests (whiteflies, thrips, mites)',
      'Maintain clean field borders free of solanaceous weeds'
    ]
  },

  'chilli-nutrient-deficiency': {
    id: 'chilli-nutrient-deficiency',
    cropId: 'chilli',
    name: 'Chilli Nutrient Deficiency',
    scientificName: 'Physiological chlorosis (N / P / K / Fe / Mg)',
    description: 'Physiological disorder caused by insufficient or imbalanced essential macro- or micronutrients in the soil.',
    commonSymptoms: [
      'Interveinal chlorosis and generalized yellowing of older leaves (Nitrogen)',
      'Marginal scorching and curling of leaf tips (Potassium)',
      'Purpling of leaf undersides and veins (Phosphorus)'
    ],
    generalManagement: [
      'Conduct soil and foliar tissue testing to identify exact element deficiency',
      'Get a soil test (Soil Health Card) and apply nutrients only as advised by your KVK',
      'Side-dress with well-rotted compost and balanced water-soluble NPK fertilizers'
    ],
    preventativeMeasures: [
      'Adjust soil pH to optimal 6.0–6.8 range for nutrient availability',
      'Incorporate well-decomposed organic manure before transplanting'
    ]
  },

  'chilli-others': {
    id: 'chilli-others',
    cropId: 'chilli',
    name: 'Other / Unidentified Leaf Condition',
    scientificName: 'Non-pathological / Out-of-distribution',
    description: 'Image does not match known chilli leaf pathology classes or contains foreign, unidentifiable plant matter.',
    commonSymptoms: [
      'Atypical symptomology not matching standard chilli fungal, bacterial, or viral patterns',
      'Extreme background clutter or non-chilli plant foliage in camera view',
      'Blurred or off-center photo capture'
    ],
    generalManagement: [
      'Take a clear, well-focused close-up photo of an individual infected chilli leaf in bright daylight',
      'Inspect both upper and lower leaf surfaces for signs of insect pests',
      'Consult local agricultural extension officer (KVK) or call Kisan Helpline (1800-180-1551 / 16123)'
    ],
    preventativeMeasures: [
      'Scout crop systematically across field diagonals weekly',
      'Document symptom progression across multiple plants'
    ]
  },

  'chilli-powdery-mildew': {
    id: 'chilli-powdery-mildew',
    cropId: 'chilli',
    name: "Chilli Powdery Mildew",
    scientificName: "Leveillula taurica",
    description: "A fungal disease of pepper and chilli leaves. High humidity favours it, and it can infect over a wide temperature range (about 18 to 33 °C).",
    commonSymptoms: [
      'White powdery patches, mostly on the underside of leaves',
      'Yellow or brown patches on the upper side, above the infected area',
      'Leaf edges roll upward; leaves drop and fruit left exposed can get sunburnt'
    ],
    generalManagement: [
      'Check plants regularly, especially in warm weather, so you can act early',
      'Keep the field and its surroundings clean and weed-free (this alone may not be enough)',
      'If spots keep spreading, ask your local agriculture officer (KVK) which fungicide is approved for this crop and the correct dose'
    ],
    preventativeMeasures: [
      'Few varieties have good resistance; ask your KVK about varieties suited to your area',
      'Remove weeds around the field: the fungus has many host plants'
    ],
    sources: [SRC.ucipmPepperPowderyMildew]
  },

  'chilli-white-spot': {
    id: 'chilli-white-spot',
    cropId: 'chilli',
    name: 'Chilli Anthracnose / White Spot (Dieback)',
    scientificName: 'Colletotrichum capsici',
    description: 'Severe fungal disease causing sunken circular fruit rot lesions, tip dieback, and circular bleached foliar spots.',
    commonSymptoms: [
      'Small circular white or pale gray bleached spots with dark margins on foliage',
      'Sunken circular necrotic lesions on ripening and ripe chilli pods with concentric rings of acervuli',
      'Dieback of twigs from branch tips downward'
    ],
    generalManagement: [
      'If spots keep spreading, ask your local agriculture officer (KVK) which fungicide is approved for this crop and the correct dose',
      'Remove and destroy infected fruits and twigs to prevent spore dissemination',
      'Harvest ripe chilli pods promptly to minimize field exposure'
    ],
    preventativeMeasures: [
      'Use certified disease-free seed; ask your KVK about an approved seed treatment',
      'Avoid overhead sprinkler irrigation during flowering and fruit ripening'
    ]
  },

  // -------------------------------------------------------------
  // MAIZE (Zea mays)
  // -------------------------------------------------------------
  'maize-common-rust': {
    id: 'maize-common-rust',
    cropId: 'maize',
    name: 'Maize Common Rust',
    scientificName: 'Puccinia sorghi',
    description: 'Fungal leaf rust disease characterized by reddish-brown pustules on both leaf surfaces.',
    commonSymptoms: [
      'Golden to cinnamon-brown powdery pustules on upper and lower leaf blades',
      'Pustules erupting through the epidermis releasing powdery spores',
      'Severe chlorosis and leaf death in susceptible maize lines'
    ],
    generalManagement: [
      'If spots keep spreading, ask your local agriculture officer (KVK) which fungicide is approved for this crop and the correct dose',
      'Ensure balanced soil nutrition to support natural plant defense'
    ],
    preventativeMeasures: [
      'Plant rust-resistant corn hybrids',
      'Plant early in the season to avoid peak summer spore dispersal'
    ]
  },

  'maize-northern-blight': {
    id: 'maize-northern-blight',
    cropId: 'maize',
    name: 'Northern Corn Leaf Blight',
    scientificName: 'Exserohilum turcicum',
    description: 'Fungal pathogen causing long, elliptical, grayish-green or tan lesions on corn foliage.',
    commonSymptoms: [
      'Cigar-shaped elliptical lesions (2.5 to 15 cm long) on foliage',
      'Lesions turning grayish-tan with dark fungal sporulation in humid air',
      'Extensive blighting of entire leaves during grain fill'
    ],
    generalManagement: [
      'If spots keep spreading, ask your local agriculture officer (KVK) which fungicide is approved for this crop and the correct dose',
      'Plow down infected residue to accelerate decomposition'
    ],
    preventativeMeasures: [
      'Rotate crops with soybean or small grains',
      'Select resistant corn hybrids with Ht-gene resistance'
    ]
  },

  'maize-gray-leaf-spot': {
    id: 'maize-gray-leaf-spot',
    cropId: 'maize',
    name: 'Maize Gray Leaf Spot',
    scientificName: 'Cercospora zeae-maydis',
    description: 'Fungal pathogen causing distinct rectangular lesions bounded by leaf veins.',
    commonSymptoms: [
      'Narrow rectangular tan to gray spots strictly bounded by parallel leaf veins',
      'Lesions expanding and coalescing into broad areas of necrotic tissue',
      'Premature canopy senescence leading to reduced grain yield'
    ],
    generalManagement: [
      'If spots keep spreading, ask your local agriculture officer (KVK) which fungicide is approved for this crop and the correct dose',
      'Improve field drainage to reduce canopy humidity'
    ],
    preventativeMeasures: [
      'Practice 2-year crop rotation out of maize',
      'Plant certified hybrids with partial resistance to Cercospora'
    ]
  },

  'maize-lethal-necrosis': {
    id: 'maize-lethal-necrosis',
    cropId: 'maize',
    name: 'Maize Lethal Necrosis',
    scientificName: 'Maize chlorotic mottle virus with a second virus (such as sugarcane mosaic virus)',
    description: 'A serious virus disease caused when two viruses infect the same maize plant. It cannot be cured, so the plan is to find it early and stop it spreading.',
    commonSymptoms: [
      'Yellow mottling or streaking of young leaves, often starting at the base of the leaf',
      'Leaf edges and tips drying and dying (necrosis), which can spread from the edges inwards',
      'Stunted plants; in bad cases the young central leaves die and the plant dies early, with small or empty cobs'
    ],
    generalManagement: [
      'There is no cure. Pull out and destroy plants that show these signs before they spread the virus, and tell your local agriculture officer (KVK)',
      'Ask the KVK how to control the insects that carry the virus, and which methods are approved locally',
      'Do not keep or replant grain from affected plants as seed'
    ],
    preventativeMeasures: [
      'Plant clean, certified seed, and varieties that your local agriculture officer recommends for this disease',
      'Do not plant maize on maize every season: rotate with a non-cereal crop such as a legume',
      'Keep the field and its edges free of weeds and old maize plants that can carry the virus'
    ]
  },

  'maize-streak-virus': {
    id: 'maize-streak-virus',
    cropId: 'maize',
    name: 'Maize Streak Virus',
    scientificName: 'Maize streak virus (Mastrevirus)',
    description: 'A virus disease of maize that is carried from plant to plant by small insects called leafhoppers. It cannot be cured, and young plants are hurt most.',
    commonSymptoms: [
      'Small pale yellow spots on young leaves that grow into broken streaks along the leaf veins',
      'The streaks join into long yellow-white stripes running the length of the leaf',
      'Stunted plants with small, poorly filled cobs when infected young'
    ],
    generalManagement: [
      'There is no cure. Remove and destroy badly infected young plants early, and tell your local agriculture officer (KVK)',
      'Ask the KVK how to control leafhoppers, and which methods are approved locally',
      'Control grassy weeds in and around the field, as leafhoppers and the virus live on them'
    ],
    preventativeMeasures: [
      'Plant resistant or tolerant varieties that your local agriculture officer recommends',
      'Plant at the same time as your neighbours so young plants are not exposed to leafhoppers from older fields',
      'Do not leave old maize stalks or volunteer plants in the field between seasons'
    ]
  },

  'maize-healthy': {
    id: 'maize-healthy',
    cropId: 'maize',
    name: 'Healthy Maize Foliage',
    scientificName: 'Zea mays',
    description: 'Healthy linear maize leaf blade with prominent midrib and clear green pigmentation.',
    commonSymptoms: [
      'Uniform dark green coloration across the parallel-veined leaf blade',
      'Clear midrib with no pustules, stripes, or necrotic lesions',
      'Erect leaf architecture capturing maximum sunlight'
    ],
    generalManagement: [
      'Maintain adequate side-dressed nitrogen and potassium',
      'Provide regular irrigation during critical pollination window'
    ],
    preventativeMeasures: [
      'Scout regularly for fall armyworm and rust symptoms',
      'Ensure optimum plant population density'
    ]
  },

  'banana-black-sigatoka': {
    id: 'banana-black-sigatoka',
    cropId: 'banana',
    name: 'Banana Black Sigatoka',
    scientificName: 'Pseudocercospora fijiensis (Mycosphaerella fijiensis)',
    description: 'A fungal leaf disease of banana that destroys leaf tissue, so the plant makes fewer and smaller bunches and the fruit ripens too early. It spreads in warm, wet weather.',
    commonSymptoms: [
      'Tiny reddish-brown flecks, often first on the underside of the leaf, that grow into narrow brown streaks',
      'Streaks widen into dark brown or black spots with a yellow edge, which join together and dry out large parts of the leaf',
      'Older leaves die first; badly affected plants keep only a few green leaves'
    ],
    generalManagement: [
      'Cut off and remove the worst infected leaves (or the infected parts of them) and leave them to dry out or bury them, away from the plants',
      'Ask your local agriculture officer (KVK) which fungicides are approved for banana in your area, and when to use them. Do not spray without advice',
      'Improve air flow: remove excess suckers and weeds so leaves dry quickly'
    ],
    preventativeMeasures: [
      'Plant at the recommended spacing and keep the field well drained',
      'Plant varieties that your local agriculture officer recommends as tolerant to Sigatoka',
      'Check leaves every week in warm, wet weather, especially the underside of young leaves'
    ]
  },

  'banana-fusarium-wilt': {
    id: 'banana-fusarium-wilt',
    cropId: 'banana',
    name: 'Banana Fusarium (Panama) Wilt',
    scientificName: 'Fusarium oxysporum f. sp. cubense',
    description: 'A soil-borne fungal disease that blocks the water vessels inside the banana plant. It cannot be cured, and the fungus stays in the soil for many years. Some forms are serious quarantine diseases.',
    commonSymptoms: [
      'Older leaves turn yellow, starting at the edges, then collapse and hang down around the stem like a skirt',
      'The base of the stem may split lengthways, and the plant is stunted or stops growing',
      'Cut the stem or the underground corm: reddish-brown to dark streaks inside are the main sign. Leaf photos alone cannot confirm this disease'
    ],
    generalManagement: [
      'There is no cure. Tell your local agriculture officer (KVK) before you remove anything, as some forms must be reported',
      'Do not move soil, tools, water, suckers or plant parts from the affected plants to other fields. Clean boots and tools with the disinfectant the officer recommends',
      'Do not replant banana in the same spot until you have advice'
    ],
    preventativeMeasures: [
      'Plant only clean tissue-culture or certified suckers, and varieties your local agriculture officer recommends as resistant',
      'Keep drainage good, as the fungus spreads in wet soil and run-off water',
      'Limit visitors, vehicles and tools going from infected fields to clean ones'
    ]
  },

  'banana-healthy': {
    id: 'banana-healthy',
    cropId: 'banana',
    name: 'Healthy Banana Foliage',
    scientificName: 'Musa species',
    description: 'Large, even green banana leaf with a strong midrib and no streaks, spots or yellowing.',
    commonSymptoms: [
      'Uniform green leaf blade with smooth, parallel side veins',
      'No dark streaks, spots or yellow edges',
      'New leaves open upright and green; older leaves slowly turn yellow only as they naturally age'
    ],
    generalManagement: [
      'Water regularly and feed according to your local agriculture officer (KVK) advice',
      'Remove dead leaves and extra suckers to keep air moving through the plants'
    ],
    preventativeMeasures: [
      'Check leaves weekly, including the underside, for flecks or streaks',
      'Use clean planting material and clean tools when moving between plants'
    ]
  }
};

export const getDiseaseKnowledgeById = (id: string): DiseaseKnowledge => {
  return DISEASES_KNOWLEDGE_BASE[id] || DISEASES_KNOWLEDGE_BASE['tomato-early-blight'];
};

export const getDefaultDiseaseKnowledgeForCrop = (cropId: CropId): DiseaseKnowledge => {
  switch (cropId) {
    case 'potato':
      return DISEASES_KNOWLEDGE_BASE['potato-healthy'] || DISEASES_KNOWLEDGE_BASE['tomato-healthy'];
    case 'chilli':
      return DISEASES_KNOWLEDGE_BASE['chilli-healthy'] || DISEASES_KNOWLEDGE_BASE['pepper-healthy'] || DISEASES_KNOWLEDGE_BASE['tomato-healthy'];
    case 'maize':
      return DISEASES_KNOWLEDGE_BASE['maize-healthy'] || DISEASES_KNOWLEDGE_BASE['tomato-healthy'];
    case 'tomato':
    default:
      return DISEASES_KNOWLEDGE_BASE['tomato-healthy'];
  }
};
