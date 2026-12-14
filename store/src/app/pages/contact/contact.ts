import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { StrapiClient } from '../../core/api/strapi-client';
import { ApiError } from '../../core/api/api-error';
import { ContactProtectionService } from '../../core/data/contact-protection.service';
import { SiteSettingsService } from '../../core/data/site-settings.service';
import { DomSanitizer } from '@angular/platform-browser';

@Component({
  selector: 'app-contact',
  imports: [ReactiveFormsModule],
  templateUrl: './contact.html',
  host: { class: 'page-information page-contact page-content-wide', style: 'display: block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Contact {
  protected readonly site = inject(SiteSettingsService);
  private readonly sanitizer = inject(DomSanitizer);
  protected readonly mapEmbed = computed(() => {
    const url = this.site.data()?.mapEmbedUrl;
    if (!url || !/^https:\/\/(?:www\.)?google\.com\/maps\/embed(?:[/?]|$)/i.test(url)) return null;
    return this.sanitizer.bypassSecurityTrustResourceUrl(url);
  });
  private readonly api = inject(StrapiClient);
  private readonly protection = inject(ContactProtectionService);
  protected readonly sending = signal(false);
  protected readonly notice = signal('');
  protected readonly topics = computed(() => [
    { value: 'order', label: 'Commande et livraison' },
    { value: 'account', label: 'Compte et profil' },
    { value: 'seller', label: this.site.data()?.siteName ? `Vendre sur ${this.site.data()?.siteName}` : 'Vendre dans la boutique' },
    { value: 'payment', label: 'Paiement et remboursements' },
    { value: 'other', label: 'Autre chose' },
  ]);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(120)]],
    topic: ['', Validators.required],
    url: ['', [Validators.pattern(/^https?:\/\/\S+$/), Validators.maxLength(300)]],
    message: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(2000)]],
    website: [''],
  });

  protected invalid(name: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[name];
    return control.invalid && control.touched;
  }

  protected async submit(): Promise<void> {
    if (this.sending()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.notice.set('Veuillez corriger les champs signalés.');
      return;
    }
    const values = this.form.getRawValue();
    this.sending.set(true);
    this.notice.set('Vérification anti-robot en cours...');
    try {
      const proof = await this.protection.prove();
      this.notice.set('Envoi de votre message...');
      await firstValueFrom(this.api.post<{ documentId: string }>('storefront/messages', {
        name: values.name.trim(), email: values.email.trim(), topic: values.topic,
        url: values.url.trim(), message: values.message.trim(),
        website: values.website, proof,
      }));
      this.form.reset();
      this.notice.set('Merci pour votre message ! Notre équipe vous répondra dans les plus brefs délais.');
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.notice.set(`${error.message} Votre message est conservé dans le formulaire.`);
    } finally {
      this.sending.set(false);
    }
  }
}
