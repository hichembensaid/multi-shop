import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { API_CONFIG } from '../api/api-config';
import { ApiError } from '../api/api-error';
import { StrapiClient } from '../api/strapi-client';
import { StrapiHome, StrapiHomeMedia } from '../api/strapi-home.types';
import { mediaUrl } from '../api/strapi-mappers';
import { HomeButton, HomeContent } from '../models/home';
import { mapCategorizedProduct } from './storefront.api';
import { categoryPath } from '../storefront-paths';

const DESTINATION = /^(?:\/(?!\/)[^\s\\]*|https?:\/\/[a-zA-Z0-9](?:[a-zA-Z0-9.-]*[a-zA-Z0-9])?(?::[0-9]+)?(?:[/?#][^\s\\]*)?|tel:\+?[0-9][0-9 ()-]{2,29}|mailto:[^\s\\@]+@[^\s\\@]+)$/;

function button(value: HomeButton): HomeButton {
  if (!value || !value.label?.trim() || !DESTINATION.test(value.link))
    throw new ApiError('server', 500, 'Un bouton de la page d\'accueil est invalide.');
  return { label: value.label, link: value.link };
}

function image(value: StrapiHomeMedia, origin: string): string {
  const url = mediaUrl(value?.url, origin);
  if (!url) throw new ApiError('server', 500, 'Une image de la page d\'accueil est manquante.');
  return url;
}

export function mapHome(home: StrapiHome, origin = ''): HomeContent {
  if (!home?.homeIntro || !home.banner || !home.heroSlides?.length)
    throw new ApiError('server', 500, 'Le contenu de la page d\'accueil est incomplet.');
  const products = (entries: StrapiHome['popularProducts']) =>
    entries.filter((entry) => entry.isActive !== false).map((entry) => mapCategorizedProduct(entry, origin));
  return {
    popularTerms: (home.popularTerms ?? []).map(button),
    categories: (home.categories ?? [])
      .filter(category => category.slug && category.isActive !== false && (!category.parent || (category.parent.slug && category.parent.isActive !== false)))
      .map(category => ({
        id: category.documentId,
        label: category.name,
        icon: category.icon || 'ti-layout-grid',
        url: category.parent ? categoryPath(category.parent.slug, category.slug) : categoryPath(category.slug),
      })),
    homeIntro: {
      ...home.homeIntro,
      primaryButton: button(home.homeIntro.primaryButton),
      secondaryButton: button(home.homeIntro.secondaryButton),
    },
    heroSlides: home.heroSlides.map((slide) => {
      const cta = button(slide.button);
      return { ...slide, cta: cta.label, ctaLink: cta.link, image: image(slide.image, origin) };
    }),
    reassuranceItems: home.reassuranceItems,
    banner: {
      ...home.banner,
      button: button(home.banner.button),
      image: image(home.banner.image, origin),
      alt: home.banner.alt ?? '',
      width: home.banner.image.width,
      height: home.banner.image.height,
    },
    flashProducts: products(home.flashProducts ?? []),
    popularProducts: products(home.popularProducts),
    bestSellers: products(home.bestSellers),
    featuredProducts: products(home.featuredProducts),
  };
}

@Injectable({ providedIn: 'root' })
export class HomeApi {
  private readonly client = inject(StrapiClient);
  private readonly origin = inject(API_CONFIG).mediaUrl;

  home(): Observable<HomeContent> {
    return this.client.one<StrapiHome>('home').pipe(map((home) => mapHome(home, this.origin)));
  }
}
