export interface FaqItem {
  icon: string;
  question: string;
  answer: string;
}

export interface FaqGroup {
  title: string;
  items: FaqItem[];
}

export const FAQ_GROUPS: FaqGroup[] = [
  {
    title: 'Commander',
    items: [
      { icon: 'ti-shopping-cart-cog', question: 'Comment passer commande ?', answer: "Ajoutez les produits au panier, cliquez sur « Commander » puis remplissez le formulaire avec vos coordonnées. Aucun compte n'est nécessaire. Nous vous appelons ensuite pour confirmer la commande." },
      { icon: 'ti-phone-call', question: "Ma commande est-elle ferme dès l'envoi du formulaire ?", answer: 'Non. Elle devient définitive après la confirmation par téléphone avec notre équipe. Pensez à renseigner un numéro joignable.' },
      { icon: 'ti-edit', question: 'Puis-je modifier ou annuler ma commande ?', answer: 'Oui, avant la livraison : appelez-nous au +216 97 603 211 en indiquant votre numéro de commande.' },
      { icon: 'ti-package', question: 'Les produits sont-ils disponibles immédiatement ?', answer: "Certains sont en stock, d'autres sont fabriqués ou commandés. La disponibilité et le délai vous sont confirmés lors de l'appel." },
    ],
  },
  {
    title: 'Paiement et livraison',
    items: [
      { icon: 'ti-cash', question: 'Comment payer ?', answer: "Uniquement en espèces, à la livraison, après vérification des produits. Il n'y a aucun paiement en ligne." },
      { icon: 'ti-truck-delivery', question: 'Livrez-vous partout en Tunisie ?', answer: "Oui, dans tous les gouvernorats. Les frais et le délai dépendent de votre zone et sont confirmés lors de l'appel." },
      { icon: 'ti-box', question: "Que faire si le produit est abîmé à la livraison ?", answer: 'Vérifiez le colis devant le livreur. En cas de dommage, refusez la livraison ou notez vos réserves, puis appelez-nous.' },
    ],
  },
  {
    title: 'Retours et garantie',
    items: [
      { icon: 'ti-arrow-back-up', question: 'Puis-je retourner un produit ?', answer: "Oui, dans les 10 jours suivant la réception, si le produit est dans son état d'origine. Les meubles sur mesure ne sont pas retournables. Détails sur la page Livraison et retours." },
      { icon: 'ti-shield-check', question: 'Mes meubles sont-ils garantis ?', answer: 'Oui, contre les défauts de fabrication et les non-conformités. Détails sur la page Garantie et service après-vente.' },
    ],
  },
];
