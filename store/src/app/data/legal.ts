export interface LegalSection {
  h: string;
  p?: string[];
  ul?: string[];
}

export interface LegalDocument {
  title: string;
  updated: string;
  intro?: string;
  sections: LegalSection[];
}

// Balises de texte : {todo}, {tel}, {mail}, {link:/chemin|libellé} (voir shared/rich-text).
export const LEGAL_DOCUMENTS: Record<string, LegalDocument> = {
  cgv: {
    title: 'Conditions générales de vente',
    updated: '30 novembre 2026',
    intro:
      "Les présentes conditions générales de vente régissent toute commande passée sur le site de L'Art du Meuble Office. En validant le formulaire de commande, le client reconnaît les avoir lues et acceptées.",
    sections: [
      { h: '1. Vendeur', p: ["L'Art du Meuble Office, Avenue Farhat Hached (près ISET Radès, café Bir Tarraz), Radès 2040, Tunisie. Téléphone : {tel}. Email : {mail}. Identité légale complète : voir les {link:/mentions-legales|mentions légales}."] },
      { h: '2. Produits', p: ["Les produits proposés sont ceux présentés sur le site, dans la limite des stocks disponibles. Les photographies sont les plus fidèles possible, mais les couleurs, les teintes du bois et les finitions peuvent légèrement varier selon l'écran et la fabrication. Les dimensions indiquées sont données à titre indicatif."] },
      { h: '3. Prix', p: ["Les prix sont indiqués en dinars tunisiens (DT), toutes taxes comprises. Les frais de livraison ne sont pas inclus dans le prix des produits : ils sont communiqués au client lors de l'appel de confirmation, avant toute livraison. L'Art du Meuble Office se réserve le droit de modifier ses prix à tout moment ; le prix applicable est celui confirmé au client lors de l'appel."] },
      {
        h: '4. Commande',
        p: [
          "Le client choisit ses produits, les ajoute au panier, puis renseigne le formulaire de commande (nom, téléphone, adresse de livraison). Aucun compte client n'est nécessaire.",
          "L'envoi du formulaire constitue une demande de commande. La commande n'est ferme et définitive qu'après la confirmation par téléphone avec notre équipe. Nous pouvons refuser ou annuler une commande en cas de produit indisponible, d'adresse incomplète ou de numéro injoignable.",
        ],
      },
      { h: '5. Paiement', p: ["Le paiement s'effectue exclusivement en espèces, à la livraison, auprès du livreur, après vérification des produits. Aucun paiement en ligne n'est demandé ni accepté sur le site."] },
      { h: '6. Livraison', p: ['Les modalités, délais et frais de livraison sont détaillés sur la page {link:/livraison-retours|Livraison et retours}.'] },
      { h: '7. Retour et rétractation', p: ['Les conditions de retour sont détaillées sur la page {link:/livraison-retours|Livraison et retours}.'] },
      { h: '8. Garantie', p: ['Les produits bénéficient de la garantie décrite sur la page {link:/garantie|Garantie et service après-vente}.'] },
      { h: '9. Données personnelles', p: ['Les données collectées lors de la commande servent uniquement à traiter celle-ci. Voir la {link:/confidentialite|politique de confidentialité}.'] },
      { h: '10. Réclamations', p: ["Pour toute réclamation, le client peut nous contacter par téléphone, par email ou via la page {link:/contact|Contact}, en indiquant son numéro de commande. Nous nous engageons à répondre dans les meilleurs délais."] },
      { h: '11. Droit applicable et litiges', p: ["Les présentes conditions sont soumises au droit tunisien. En cas de litige, les parties recherchent d'abord une solution amiable ; à défaut, les tribunaux tunisiens compétents seront saisis. {todo} (précisez le tribunal compétent avec votre conseil juridique)."] },
    ],
  },
  'livraison-retours': {
    title: 'Livraison et retours',
    updated: '30 novembre 2026',
    intro: 'Nous livrons nos meubles partout en Tunisie. Le paiement se fait en espèces à la livraison.',
    sections: [
      {
        h: 'Comment se passe la commande ?',
        ul: [
          'Vous remplissez le formulaire de commande sur le site.',
          "Notre équipe vous appelle pour confirmer la commande, les produits, l'adresse et les frais de livraison.",
          'Nous convenons ensemble d\'une date de livraison.',
          'Vous recevez le produit et payez en espèces au livreur après vérification.',
        ],
      },
      { h: 'Zones et délais de livraison', p: ["Livraison dans tous les gouvernorats de Tunisie. Le délai dépend du produit (en stock ou sur commande) et de votre zone : il vous est confirmé lors de l'appel. Délai indicatif : {todo}."] },
      { h: 'Frais de livraison', p: ["Les frais dépendent de la zone et du volume des produits. Ils vous sont annoncés lors de l'appel de confirmation, avant toute livraison, et vous restez libre d'annuler s'ils ne vous conviennent pas. Livraison offerte à partir de {todo} DT d'achat."] },
      {
        h: 'À la réception',
        ul: [
          "Vérifiez l'état du colis et des produits en présence du livreur.",
          'En cas de dommage ou de produit non conforme, signalez-le immédiatement au livreur et refusez la livraison, ou notez vos réserves.',
          "Prévoyez l'accès (ascenseur, escaliers, largeur des portes) : indiquez-le lors de l'appel ou dans la remarque de la commande.",
          'Si vous êtes absent, le livreur vous recontacte pour convenir d\'une nouvelle date.',
        ],
      },
      {
        h: 'Retours et échanges',
        p: ['Vous disposez de 10 jours à compter de la réception pour demander un retour, à condition que le produit soit :'],
        ul: ["dans son état d'origine, non utilisé, non monté ou remonté dans son emballage ;", 'accompagné de ses accessoires et de sa notice.'],
      },
      { h: 'Produits non retournables', ul: ['les meubles fabriqués ou modifiés sur mesure à votre demande ;', 'les produits endommagés après réception par une mauvaise utilisation.'] },
      { h: 'Comment demander un retour ?', p: ['Appelez-nous au {tel} ou écrivez-nous via la page {link:/contact|Contact} en indiquant votre numéro de commande. Les frais de retour sont à votre charge, sauf si le produit est défectueux ou non conforme : dans ce cas nous les prenons en charge. Le remboursement est effectué selon les modalités convenues avec vous (espèces en magasin ou autre moyen convenu).'] },
    ],
  },
  garantie: {
    title: 'Garantie et service après-vente',
    updated: '30 novembre 2026',
    intro: 'Nos meubles sont garantis contre les défauts de fabrication et les non-conformités.',
    sections: [
      { h: 'Durée de la garantie', p: ['Durée de la garantie : {todo} à compter de la date de livraison. La facture ou le numéro de commande fait foi.'] },
      {
        h: 'Ce que couvre la garantie',
        ul: ['les défauts de fabrication et vices cachés (structure, assemblage, mécanismes) ;', 'les produits non conformes à la commande confirmée ;', 'les dommages constatés à la livraison, signalés selon la procédure de réception.'],
      },
      {
        h: "Ce qui n'est pas couvert",
        ul: [
          "l'usure normale (tissus, finitions, mousse) ;",
          "les dommages dus à une mauvaise utilisation, un choc, une charge excessive ou un mauvais montage ;",
          "les dégâts causés par l'humidité, la chaleur ou l'exposition prolongée au soleil ;",
          'les modifications ou réparations effectuées par un tiers.',
        ],
      },
      {
        h: 'Comment faire jouer la garantie ?',
        ul: [
          'Contactez-nous par téléphone au {tel} ou via la page {link:/contact|Contact}.',
          'Indiquez votre numéro de commande et décrivez le problème.',
          "Joignez des photos du défaut et de l'étiquette du produit si possible.",
          'Nous étudions votre demande puis proposons une réparation, un remplacement des pièces ou du produit.',
        ],
      },
      {
        h: "Conseils d'entretien",
        ul: ['Nettoyez avec un chiffon doux légèrement humide, sans produit abrasif.', "Évitez les sources de chaleur et l'humidité directe.", 'Respectez les charges maximales indiquées pour chaque produit.'],
      },
    ],
  },
  'mentions-legales': {
    title: 'Mentions légales',
    updated: '30 novembre 2026',
    sections: [
      {
        h: 'Éditeur du site',
        ul: [
          "Nom commercial : L'Art du Meuble Office",
          'Raison sociale et forme juridique : {todo}',
          'Adresse : Avenue Farhat Hached (près ISET Radès, café Bir Tarraz), Radès 2040, Tunisie',
          'Téléphone : {tel}',
          'Email : {mail}',
          'Matricule fiscal : {todo}',
          'Registre national des entreprises (RNE) : {todo}',
          'Directeur de la publication : {todo}',
        ],
      },
      { h: 'Hébergeur', p: ["Nom, adresse et contact de l'hébergeur : {todo}"] },
      { h: 'Propriété intellectuelle', p: ["Les textes, photographies, logos et éléments graphiques du site sont la propriété de L'Art du Meuble Office ou utilisés avec l'autorisation de leurs titulaires. Toute reproduction ou réutilisation sans accord écrit préalable est interdite."] },
      { h: 'Cookies et stockage local', p: ["Le site n'utilise pas de cookies publicitaires ni d'outils de suivi. Il enregistre uniquement dans votre navigateur le contenu de votre panier et le thème (clair ou sombre) pour votre confort. Ces données restent sur votre appareil."] },
      { h: 'Données personnelles', p: ['Voir la {link:/confidentialite|politique de confidentialité}.'] },
      { h: 'Responsabilité', p: ["Nous veillons à l'exactitude des informations du site, sans pouvoir garantir l'absence d'erreur ou d'indisponibilité temporaire. Les prix et la disponibilité des produits sont confirmés lors de l'appel de validation de la commande."] },
    ],
  },
  confidentialite: {
    title: 'Politique de confidentialité',
    updated: '30 novembre 2026',
    intro: "Cette politique explique quelles données nous collectons lorsque vous passez commande ou nous contactez, et comment nous les utilisons.",
    sections: [
      { h: 'Responsable du traitement', p: ["L'Art du Meuble Office, Avenue Farhat Hached, Radès 2040, Tunisie. {mail} · {tel}."] },
      {
        h: 'Données collectées',
        p: ["Il n'y a pas de compte client. Nous collectons uniquement ce que vous saisissez :"],
        ul: [
          "lors d'une commande : nom et prénom, numéro de téléphone, adresse email (facultative), gouvernorat, ville, adresse de livraison, remarque, ainsi que les produits commandés ;",
          "lors d'un message via la page Contact : nom, email et contenu du message.",
        ],
      },
      {
        h: 'Pourquoi nous les utilisons',
        ul: ['vous appeler pour confirmer votre commande et organiser la livraison ;', 'préparer et livrer votre commande, assurer le service après-vente ;', 'répondre à vos messages ;', 'respecter nos obligations légales et comptables.'],
      },
      { h: 'Partage des données', p: ['Nous ne vendons pas vos données. Votre nom, téléphone et adresse peuvent être transmis au livreur uniquement pour effectuer la livraison.'] },
      { h: 'Durée de conservation', p: ['Les données de commande sont conservées pendant {todo} (durée nécessaire à la gestion de la commande, de la garantie et des obligations légales), puis supprimées ou anonymisées.'] },
      { h: 'Stockage dans votre navigateur', p: ["Votre panier et votre préférence de thème sont enregistrés dans votre navigateur. Ils ne sont pas envoyés à des tiers. Aucun cookie publicitaire ou de suivi n'est utilisé."] },
      { h: 'Vos droits', p: ["Conformément à la loi tunisienne sur la protection des données personnelles, vous pouvez demander l'accès, la rectification ou la suppression de vos données en nous contactant par téléphone, par email ou via la page {link:/contact|Contact}."] },
      { h: 'Sécurité', p: ["Nous limitons l'accès aux données de commande aux personnes qui en ont besoin pour traiter votre commande."] },
    ],
  },
};
