"use strict";
const mwCatalog = [
  {
    "key": "dune",
    "category": "film",
    "source": "tmdb",
    "externalId": 693134,
    "title": "Dune : Deuxième Partie",
    "year": "2024",
    "overview": "Paul rejoint les Fremen. Tandis qu’il apprend à vivre dans le désert d’Arrakis, une prophétie qu’il redoute fait de lui un chef de guerre.",
    "genres": [
      "Science-fiction",
      "Aventure"
    ],
    "poster": "https://image.tmdb.org/t/p/w500/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg",
    "extra": {},
    "runtime": 166
  },
  {
    "key": "arcane2",
    "category": "serie",
    "source": "tmdb",
    "externalId": 94605,
    "title": "Arcane",
    "year": "2021",
    "overview": "Entre la cité de Piltover et les bas-fonds de Zaun, deux sœurs se retrouvent dans des camps opposés.",
    "genres": [
      "Animation",
      "Fantastique"
    ],
    "poster": "https://image.tmdb.org/t/p/w500/abf8tHznhSvl9BAElD2cQeRr7do.jpg",
    "extra": {},
    "seasons": [
      9,
      9
    ]
  },
  {
    "key": "yourname",
    "category": "anime",
    "source": "anilist",
    "externalId": 21519,
    "title": "Your Name.",
    "year": "2016",
    "overview": "Une lycéenne de la campagne et un garçon de Tokyo se réveillent chacun dans le corps de l’autre. Ils commencent à se laisser des messages.",
    "genres": [
      "Fantastique",
      "Romance"
    ],
    "poster": "https://image.tmdb.org/t/p/w500/q719jXXEzOoYaps6babgKnONONX.jpg",
    "extra": {
      "totalEpisodes": 1
    }
  },
  {
    "key": "last",
    "category": "serie",
    "source": "tmdb",
    "externalId": 100088,
    "title": "The Last of Us",
    "year": "2023",
    "overview": "Dans une Amérique ravagée par une infection, Joel doit escorter Ellie, une adolescente qui cache un secret.",
    "genres": [
      "Drame",
      "Aventure"
    ],
    "poster": "https://image.tmdb.org/t/p/w500/uKvVjHNqB5VmOrdxqAt2F7J78ED.jpg",
    "extra": {},
    "seasons": [
      9,
      7
    ]
  },
  {
    "key": "opp",
    "category": "film",
    "source": "tmdb",
    "externalId": 872585,
    "title": "Oppenheimer",
    "year": "2023",
    "overview": "Au cœur du désert du Nouveau-Mexique, Robert Oppenheimer mène une équipe de scientifiques dans la course à la bombe atomique.",
    "genres": [
      "Drame",
      "Histoire"
    ],
    "poster": "https://image.tmdb.org/t/p/w500/8Gxv8gSFCU0XGDykEGv7zR1n2ua.jpg",
    "extra": {},
    "runtime": 180
  },
  {
    "key": "aot",
    "category": "anime",
    "source": "anilist",
    "externalId": 16498,
    "title": "L’Attaque des Titans",
    "year": "2013",
    "overview": "Quand des géants franchissent le mur qui protégeait sa ville, Eren décide de rejoindre ceux qui les combattent.",
    "genres": [
      "Action",
      "Fantastique"
    ],
    "poster": "https://image.tmdb.org/t/p/w500/hTP1DtLGFamjfu8WqjnuQdP1n4i.jpg",
    "extra": {
      "totalEpisodes": 25
    }
  },
  {
    "key": "sever",
    "category": "serie",
    "source": "tmdb",
    "externalId": 95396,
    "title": "Severance",
    "year": "2022",
    "overview": "Chez Lumon, les salariés oublient leur vie privée dès qu’ils entrent au bureau. Un ancien collègue bouleverse l’équilibre de Mark.",
    "genres": [
      "Science-fiction",
      "Mystère"
    ],
    "poster": "https://image.tmdb.org/t/p/w500/lFf6LLrQjYldcZItzOkGmMMigP7.jpg",
    "extra": {},
    "seasons": [
      9,
      10
    ]
  },
  {
    "key": "bat",
    "category": "film",
    "source": "tmdb",
    "externalId": 414906,
    "title": "The Batman",
    "year": "2022",
    "overview": "Un tueur s’attaque aux puissants de Gotham. Ses énigmes conduisent Batman sur la piste d’un secret de famille.",
    "genres": [
      "Thriller",
      "Policier"
    ],
    "poster": "https://image.tmdb.org/t/p/w500/74xTEgt7R36Fpooo50r9T25onhq.jpg",
    "extra": {},
    "runtime": 176
  },
  {
    "key": "frieren",
    "category": "anime",
    "source": "anilist",
    "externalId": 154587,
    "title": "Frieren",
    "year": "2023",
    "overview": "Après la mort d’un ancien compagnon de route, une elfe reprend la route pour comprendre ce qu’elle a partagé avec ses amis humains.",
    "genres": [
      "Fantastique",
      "Aventure"
    ],
    "poster": "https://image.tmdb.org/t/p/w500/dqZENchTd7lp5zht7BdlqM7RBhD.jpg",
    "extra": {
      "totalEpisodes": 28
    }
  },
  {
    "key": "spider",
    "category": "film",
    "source": "tmdb",
    "externalId": 569094,
    "title": "Spider-Man : Across the Spider-Verse",
    "year": "2023",
    "overview": "Miles Morales rencontre d’autres Spider-Man à travers le multivers. Pour sauver ses proches, il va devoir leur tenir tête.",
    "genres": [
      "Animation",
      "Aventure"
    ],
    "poster": "https://image.tmdb.org/t/p/w500/8Vt6mWEReuy4Of61Lnj5Xj704m8.jpg",
    "extra": {},
    "runtime": 140
  },
  {
    "key": "dark",
    "category": "serie",
    "source": "tmdb",
    "externalId": 70523,
    "title": "Dark",
    "year": "2017",
    "overview": "Dans une petite ville allemande, la disparition d’un enfant révèle les liens qui unissent quatre familles à travers le temps.",
    "genres": [
      "Mystère",
      "Science-fiction"
    ],
    "poster": "https://image.tmdb.org/t/p/w500/apbrbWs8M9lyOpJYU5WXrpFbk1Z.jpg",
    "extra": {},
    "seasons": [
      10,
      8,
      8
    ]
  },
  {
    "key": "death",
    "category": "anime",
    "source": "anilist",
    "externalId": 1535,
    "title": "Death Note",
    "year": "2006",
    "overview": "Light trouve un carnet capable de tuer quiconque y voit son nom inscrit. Un mystérieux détective se lance à sa poursuite.",
    "genres": [
      "Thriller",
      "Mystère"
    ],
    "poster": "https://image.tmdb.org/t/p/w500/iigTJJskR1PcjjXqxdyJwVB3BoU.jpg",
    "extra": {
      "totalEpisodes": 37
    }
  },
  {
    "key": "incep",
    "category": "film",
    "source": "tmdb",
    "externalId": 27205,
    "title": "Inception",
    "year": "2010",
    "overview": "Dom Cobb vole des secrets dans les rêves. Pour rentrer chez lui, il doit réussir l’inverse et implanter une idée.",
    "genres": [
      "Science-fiction",
      "Thriller"
    ],
    "poster": "https://image.tmdb.org/t/p/w500/oYuLEt3zVCKq57qu2F8dT7NIa6f.jpg",
    "extra": {},
    "runtime": 148
  },
  {
    "key": "queens",
    "category": "serie",
    "source": "tmdb",
    "externalId": 87739,
    "title": "Le Jeu de la dame",
    "year": "2020",
    "overview": "Dans un orphelinat du Kentucky, Beth découvre les échecs. Son talent la mène jusqu’aux plus grands tournois du monde.",
    "genres": [
      "Drame"
    ],
    "poster": "https://image.tmdb.org/t/p/w500/zU0htwkhNvBQdVSIKB9s6hgVeFK.jpg",
    "extra": {},
    "seasons": [
      7
    ]
  },
  {
    "key": "demon",
    "category": "anime",
    "source": "anilist",
    "externalId": 101922,
    "title": "Demon Slayer",
    "year": "2019",
    "overview": "Après le massacre de sa famille, Tanjiro rejoint les pourfendeurs de démons dans l’espoir de rendre son humanité à sa sœur.",
    "genres": [
      "Action",
      "Fantastique"
    ],
    "poster": "https://image.tmdb.org/t/p/w500/xUfRZu2mi8jH6SzQEJGP6tjBuYj.jpg",
    "extra": {
      "totalEpisodes": 26
    }
  },
  {
    "key": "inter",
    "category": "film",
    "source": "tmdb",
    "externalId": 157336,
    "title": "Interstellar",
    "year": "2014",
    "overview": "Alors que la Terre devient inhabitable, un groupe d’explorateurs traverse un trou de ver à la recherche d’un nouveau foyer pour l’humanité.",
    "genres": [
      "Science-fiction",
      "Aventure"
    ],
    "poster": "https://image.tmdb.org/t/p/w500/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg",
    "extra": {},
    "runtime": 169
  },
  {
    "key": "bad",
    "category": "serie",
    "source": "tmdb",
    "externalId": 1396,
    "title": "Breaking Bad",
    "year": "2008",
    "overview": "Un professeur de chimie atteint d’un cancer s’associe à un ancien élève pour fabriquer de la drogue et assurer l’avenir de sa famille.",
    "genres": [
      "Drame",
      "Policier"
    ],
    "poster": "https://image.tmdb.org/t/p/w500/ggFHVNu6YYI5L9pCfOacjizRGt.jpg",
    "extra": {},
    "seasons": [
      7,
      13,
      13,
      13,
      16
    ]
  },
  {
    "key": "spirited",
    "category": "anime",
    "source": "anilist",
    "externalId": 199,
    "title": "Le Voyage de Chihiro",
    "year": "2001",
    "overview": "Chihiro se retrouve seule dans un monde peuplé d’esprits. Pour délivrer ses parents, elle doit trouver du travail dans un étrange établissement de bains.",
    "genres": [
      "Fantastique",
      "Aventure"
    ],
    "poster": "https://image.tmdb.org/t/p/w500/39wmItIWsg5sZMyRUHLkWBcuVCM.jpg",
    "extra": {
      "totalEpisodes": 1
    }
  },
  {
    "key": "blade",
    "category": "film",
    "source": "tmdb",
    "externalId": 335984,
    "title": "Blade Runner 2049",
    "year": "2017",
    "overview": "À Los Angeles, une découverte conduit l’agent K sur la piste d’un ancien Blade Runner disparu depuis trente ans.",
    "genres": [
      "Science-fiction",
      "Thriller"
    ],
    "poster": "https://image.tmdb.org/t/p/w500/gajva2L0rPYkEWjzgFlBXCAVBE5.jpg",
    "extra": {},
    "runtime": 164
  }
];
