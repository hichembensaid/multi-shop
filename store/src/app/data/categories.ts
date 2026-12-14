import { Category } from '../core/models/category';

export const CATEGORIES: Category[] = [
  {
    slug: 'salon',
    label: 'Salon',
    icon: 'ti-armchair',
    description: 'Aménagez un salon chaleureux et élégant : canapés confortables, fauteuils, tables basses, meubles TV et bibliothèques au design moderne ou classique, livrés partout en Tunisie.',
    subs: [
      { slug: 'canapes', label: 'Canapés', description: 'Canapés d\'angle, 2 ou 3 places, en tissu ou en cuir : choisissez l\'assise qui allie confort, durabilité et style pour votre salon.' },
      { slug: 'fauteuils', label: 'Fauteuils', description: 'Fauteuils club, relax ou design pour compléter votre salon ou votre coin lecture avec confort et élégance.' },
      { slug: 'tables-basses', label: 'Tables basses', description: 'Tables basses en bois, métal ou verre, de toutes tailles, pour structurer votre espace de vie avec style.' },
      { slug: 'meubles-tv', label: 'Meubles TV', description: 'Meubles TV bas, colonnes et ensembles muraux pour ranger vos appareils et mettre en valeur votre salon.' },
      { slug: 'bibliotheques', label: 'Bibliothèques', description: 'Bibliothèques et étagères de salon pour organiser livres, objets et décoration avec harmonie.' },
    ],
  },
  {
    slug: 'chambre',
    label: 'Chambre',
    icon: 'ti-bed',
    description: 'Créez une chambre apaisante avec nos lits, armoires, tables de nuit et commodes : des meubles robustes et soignés pour un sommeil réparateur.',
    subs: [
      { slug: 'lits', label: 'Lits', description: 'Lits simples, doubles ou king size, avec ou sans tête de lit, pour des nuits confortables et une chambre harmonieuse.' },
      { slug: 'armoires', label: 'Armoires', description: 'Armoires et dressings spacieux, à portes battantes ou coulissantes, pour un rangement optimal de vos vêtements.' },
      { slug: 'tables-de-nuit', label: 'Tables de nuit', description: 'Tables de nuit pratiques et élégantes, avec tiroirs ou niches, pour garder l\'essentiel à portée de main.' },
      { slug: 'commodes', label: 'Commodes', description: 'Commodes et chiffonniers aux lignes soignées pour ranger le linge tout en décorant votre chambre.' },
    ],
  },
  {
    slug: 'salle-a-manger',
    label: 'Salle à manger',
    icon: 'ti-tools',
    description: 'Tables, chaises, buffets et bahuts pour une salle à manger conviviale : des meubles solides et raffinés pour vos repas en famille ou entre amis.',
    subs: [
      { slug: 'tables', label: 'Tables', description: 'Tables de salle à manger rectangulaires, rondes ou extensibles, en bois massif ou en verre, pour tous les espaces.' },
      { slug: 'chaises', label: 'Chaises', description: 'Chaises de salle à manger confortables et durables, en bois, tissu ou métal, pour accompagner votre table.' },
      { slug: 'buffets', label: 'Buffets', description: 'Buffets et enfilades spacieux pour ranger vaisselle et linge de table tout en habillant votre salle à manger.' },
      { slug: 'bahuts', label: 'Bahuts', description: 'Bahuts traditionnels et contemporains, alliant rangement généreux et caractère authentique.' },
    ],
  },
  {
    slug: 'bureau',
    label: 'Bureau',
    icon: 'ti-device-laptop',
    description: 'Équipez votre espace de travail avec des bureaux, chaises ergonomiques, caissons et étagères pensés pour la productivité, à la maison comme au bureau.',
    subs: [
      { slug: 'bureaux', label: 'Bureaux', description: 'Bureaux droits, d\'angle ou compacts, pour un poste de travail fonctionnel et confortable.' },
      { slug: 'chaises-de-bureau', label: 'Chaises de bureau', description: 'Chaises de bureau ergonomiques avec soutien lombaire et réglages, pour travailler longtemps sans fatigue.' },
      { slug: 'caissons', label: 'Caissons', description: 'Caissons à tiroirs, fixes ou sur roulettes, pour organiser vos documents et fournitures.' },
      { slug: 'etageres', label: 'Étagères', description: 'Étagères de bureau et bibliothèques ouvertes pour optimiser le rangement et gagner de la place.' },
    ],
  },
  {
    slug: 'salle-de-bain',
    label: 'Salle de bain',
    icon: 'ti-bath',
    description: 'Meubles vasques, armoires de toilette et étagères résistants à l\'humidité pour une salle de bain pratique, moderne et bien rangée.',
    subs: [
      { slug: 'meubles-vasques', label: 'Meubles vasques', description: 'Meubles sous vasque avec rangements intégrés, résistants à l\'humidité, pour une salle de bain moderne.' },
      { slug: 'armoires-de-toilette', label: 'Armoires de toilette', description: 'Armoires de toilette avec miroir et étagères pour ranger vos produits au-dessus du lavabo.' },
      { slug: 'etageres-sdb', label: 'Étagères', description: 'Étagères et colonnes de salle de bain pour gagner de la place et organiser serviettes et accessoires.' },
    ],
  },
  {
    slug: 'entree',
    label: 'Entrée',
    icon: 'ti-door-enter',
    description: 'Soignez la première impression de votre maison avec des meubles d\'entrée, portemanteaux et consoles à la fois pratiques et décoratifs.',
    subs: [
      { slug: 'meubles-d-entree', label: 'Meubles d\'entrée', description: 'Meubles d\'entrée avec banc, tiroirs ou range-chaussures pour un hall organisé et accueillant.' },
      { slug: 'portemanteaux', label: 'Portemanteaux', description: 'Portemanteaux muraux ou sur pied pour suspendre manteaux, sacs et accessoires avec style.' },
      { slug: 'consoles', label: 'Consoles', description: 'Consoles élégantes et compactes pour décorer votre entrée et poser clés et courrier.' },
    ],
  },
  {
    slug: 'exterieur',
    label: 'Extérieur',
    icon: 'ti-sun',
    description: 'Salons, tables et chaises de jardin résistants aux intempéries pour profiter de votre terrasse, balcon ou jardin en toute saison.',
    subs: [
      { slug: 'salons-de-jardin', label: 'Salons de jardin', description: 'Salons de jardin complets, résistants aux intempéries, pour recevoir sur votre terrasse ou votre balcon.' },
      { slug: 'tables-de-jardin', label: 'Tables de jardin', description: 'Tables de jardin solides, fixes ou pliantes, pour vos repas et moments conviviaux en plein air.' },
      { slug: 'chaises-de-jardin', label: 'Chaises de jardin', description: 'Chaises de jardin confortables et durables, empilables ou pliantes, pour tous vos espaces extérieurs.' },
    ],
  },
  {
    slug: 'decoration',
    label: 'Décoration',
    icon: 'ti-star',
    description: 'Miroirs, vases, poufs, coussins et luminaires : les touches déco qui donnent du caractère et de la chaleur à chaque pièce de votre intérieur.',
    subs: [
      { slug: 'miroirs', label: 'Miroirs', description: 'Miroirs muraux ou sur pied, ronds ou rectangulaires, pour agrandir l\'espace et sublimer votre décoration.' },
      { slug: 'vases', label: 'Vases', description: 'Vases en céramique, verre ou métal pour mettre en valeur vos fleurs et habiller vos intérieurs.' },
      { slug: 'poufs-et-tabourets', label: 'Pouf et tabourets', description: 'Poufs et tabourets polyvalents, assise d\'appoint ou repose-pieds, pour une touche déco et confortable.' },
      { slug: 'coussins', label: 'Coussins', description: 'Coussins décoratifs aux matières et couleurs variées pour personnaliser canapé, lit et fauteuils.' },
      { slug: 'luminaires', label: 'Luminaires', description: 'Suspensions, lampes de table et lampadaires pour créer une ambiance lumineuse chaleureuse dans chaque pièce.' },
    ],
  },
];
