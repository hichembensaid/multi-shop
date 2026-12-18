import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Meta, Title } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_CONFIG } from '../api/api-config';
import { StrapiSetting } from '../api/strapi.types';
import { PageVisibilityService } from './page-visibility.service';
import { SiteSettingsService } from './site-settings.service';
import { SiteSeoService } from '../site-seo.service';
import { Header } from '../../layout/header/header';
import { Footer } from '../../layout/footer/footer';
import { Sidenav } from '../../layout/sidenav/sidenav';
import { Contact } from '../../pages/contact/contact';

@Component({
  imports: [Header, Footer, Sidenav, Contact],
  template: '<app-header/><app-sidenav/><app-contact/><app-footer/>',
})
class SettingsShell {}

const settings: StrapiSetting = {
  id: 1, documentId: 'settings', siteName: 'Mobilier test', tagline: 'Votre intérieur test',
  logo: '/uploads/logo.png', favicon: '/uploads/favicon.png',
  email: 'bonjour@example.com', phone: '+216 12 345 678', phoneSecondary: '71 234 567',
  whatsapp: '+216 98 765 432', addressLine: '10 rue du Test', postalCode: '1000',
  city: 'Tunis', country: 'Tunisie', openingHours: 'Lundi : 10h - 20h\nSamedi : 9h - 12h',
  mapUrl: 'https://maps.google.com/?q=36,10',
  mapEmbedUrl: 'https://www.google.com/maps/embed?pb=test',
  facebookUrl: 'https://facebook.com/test', instagramUrl: 'https://instagram.com/test',
  currency: 'EUR', shippingInfo: 'Livraison sur rendez-vous.',
  metaTitle: 'Titre SEO configuré', metaDescription: 'Description du site configurée.',
  copyright: 'Copyright personnalisé',
};

describe('Shared site settings', () => {
  let http: HttpTestingController;
  let site: SiteSettingsService;

  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    TestBed.configureTestingModule({
      imports: [SettingsShell],
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: API_CONFIG, useValue: { apiUrl: '/api', mediaUrl: 'https://cms.example.com' } },
        { provide: PageVisibilityService, useValue: { isVisible: () => true, status: signal('success'), error: () => null } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    site = TestBed.inject(SiteSettingsService);
  });
  afterEach(() => {
    http.match('/api/navigation');
    http.verify();
    vi.unstubAllGlobals();
  });

  function load(data = settings) {
    site.load();
    const request = http.expectOne('/api/setting');
    expect(request.request.withCredentials).toBe(false);
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({ data });
  }

  it('loads once for all consumers and maps media, contact links and configurable fields', () => {
    load();
    site.load();
    http.expectNone('/api/setting');
    expect(site.data()).toMatchObject({
      siteName: settings.siteName, logo: 'https://cms.example.com/uploads/logo.png',
      favicon: 'https://cms.example.com/uploads/favicon.png',
      address: '10 rue du Test, 1000 Tunis, Tunisie', phoneSecondary: settings.phoneSecondary,
      mapEmbedUrl: settings.mapEmbedUrl, metaTitle: settings.metaTitle, metaDescription: settings.metaDescription,
    });
    expect(site.phoneLink()).toBe('tel:+21612345678');
    expect(site.phoneSecondaryLink()).toBe('tel:71234567');
    expect(site.emailLink()).toBe('mailto:bonjour@example.com');
    expect(site.whatsappLink()).toBe('https://wa.me/21698765432');
    expect(site.currency()).toBe('EUR');
  });

  it('renders configured identity, contact, hours, map, social links and copyright across the front', async () => {
    const fixture = TestBed.createComponent(SettingsShell);
    load();
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('.desktop-brand')?.getAttribute('aria-label')).toBe('Mobilier test, accueil');
    expect(root.querySelector('.brand-logo')?.getAttribute('src')).toBe('https://cms.example.com/uploads/logo.png');
    expect(root.querySelector('.user-name')?.textContent).toBe(settings.siteName);
    expect(root.querySelector('.site-footer-tagline')?.textContent).toBe(settings.tagline);
    expect(root.querySelector('.site-footer-contact-list address')?.textContent).toBe('10 rue du Test, 1000 Tunis, Tunisie');
    expect(root.querySelector('.site-footer a[href="tel:+21612345678"]')?.textContent).toBe(settings.phone);
    expect(root.querySelector('.contact-details-card a[href="tel:71234567"]')?.textContent).toContain(settings.phoneSecondary);
    expect(root.querySelector('.contact-details-card a[href="https://wa.me/21698765432"]')).not.toBeNull();
    expect(root.querySelector('.contact-hours')?.textContent).toContain(settings.openingHours);
    expect(root.querySelector('.contact-map-card iframe')?.getAttribute('src')).toBe(settings.mapEmbedUrl);
    expect(root.querySelector('.contact-map-card a')?.getAttribute('href')).toBe(settings.mapUrl);
    expect(root.querySelector('.site-footer [aria-label="Réseaux sociaux"] a')?.getAttribute('href')).toBe(settings.facebookUrl);
    expect(root.querySelector('.site-footer-shipping')?.textContent).toBe(settings.shippingInfo);
    expect(root.querySelector('.site-footer-bottom')?.textContent).toContain(settings.copyright);
    expect(root.querySelector('a[href^="fax:"]')).toBeNull();
    expect(root.textContent).not.toContain("L'Art du Meuble Office");
  });

  it('hides unconfigured optional details and refuses unsupported iframe and unsafe links', async () => {
    const fixture = TestBed.createComponent(SettingsShell);
    load({
      id: 1, documentId: 'settings', siteName: 'Minimal',
      phone: 'javascript:alert(1)', email: 'test@example.com?subject=bad',
      facebookUrl: 'javascript:alert(1)', logo: '//evil.example/logo.png',
      mapEmbedUrl: 'https://evil.example/embed',
    });
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    expect(site.phoneLink()).toBe('');
    expect(site.emailLink()).toBe('');
    expect(root.querySelector('.contact-map-card iframe')).toBeNull();
    expect(root.querySelector('.contact-map-card [role="alert"]')?.textContent).toContain('Google Maps');
    expect(root.querySelector('.contact-hours')).toBeNull();
    expect(root.querySelector('.site-footer-tagline')).toBeNull();
    expect(root.querySelector('[aria-label="Réseaux sociaux"]')).toBeNull();
    expect(root.querySelector('.brand-logo')?.getAttribute('src')).toBe('assets/img/core-img/logo_small.png');
  });

  it('surfaces a settings failure and allows retrying without restoring hardcoded contact data', async () => {
    const fixture = TestBed.createComponent(SettingsShell);
    site.load();
    http.expectOne('/api/setting').flush({}, { status: 503, statusText: 'Unavailable' });
    http.expectOne('/api/setting').flush({}, { status: 503, statusText: 'Unavailable' });
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.site-footer [role="alert"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('a[href^="tel:"]')).toBeNull();
    fixture.nativeElement.querySelector('.site-footer [role="alert"] button').click();
    http.expectOne('/api/setting').flush({ data: settings });
    await fixture.whenStable();
    expect(site.status()).toBe('success');
    expect(fixture.nativeElement.querySelector('.site-footer [role="alert"]')).toBeNull();
  });

  it('uses site defaults for SEO, preserves page overrides and restores defaults after cleanup', async () => {
    const seo = TestBed.inject(SiteSeoService);
    load();
    TestBed.tick();
    expect(TestBed.inject(Title).getTitle()).toBe(settings.metaTitle);
    expect(TestBed.inject(Meta).getTag('name="description"')?.content).toBe(settings.metaDescription);
    seo.setRouteTitle('Contact');
    TestBed.tick();
    expect(TestBed.inject(Title).getTitle()).toBe('Contact | Mobilier test');
    const clear = seo.setPage({ title: 'SEO du produit', description: 'Description du produit', exactTitle: true });
    TestBed.tick();
    expect(TestBed.inject(Title).getTitle()).toBe('SEO du produit');
    site.reload();
    http.expectOne('/api/setting').flush({ data: { ...settings, siteName: 'Nouvelle boutique', metaDescription: 'Nouvelle description' } });
    TestBed.tick();
    expect(TestBed.inject(Meta).getTag('name="description"')?.content).toBe('Description du produit');
    clear();
    TestBed.tick();
    expect(TestBed.inject(Title).getTitle()).toBe('Contact | Nouvelle boutique');
    expect(TestBed.inject(Meta).getTag('name="description"')?.content).toBe('Nouvelle description');
  });

  it('replaces all favicon variants and restores defaults when the setting is cleared', () => {
    const icon = document.createElement('link');
    icon.rel = 'icon';
    icon.type = 'image/svg+xml';
    icon.setAttribute('href', '/default.svg');
    document.head.appendChild(icon);
    TestBed.inject(SiteSeoService);
    load();
    TestBed.tick();
    expect(icon.getAttribute('href')).toBe('https://cms.example.com/uploads/favicon.png');
    expect(icon.hasAttribute('type')).toBe(false);
    site.reload();
    http.expectOne('/api/setting').flush({ data: { ...settings, favicon: null } });
    TestBed.tick();
    expect(icon.getAttribute('href')).toBe('/default.svg');
    expect(icon.type).toBe('image/svg+xml');
    icon.remove();
  });
});
