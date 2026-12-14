import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CartService, formatCents } from '../../core/cart.service';
import { SiteSettingsService } from '../../core/data/site-settings.service';
import { PageVisibilityService } from '../../core/data/page-visibility.service';
import { ApiError } from '../../core/api/api-error';

const GOVERNORATES = ['Ariana', 'Béja', 'Ben Arous', 'Bizerte', 'Gabès', 'Gafsa', 'Jendouba', 'Kairouan', 'Kasserine', 'Kébili', 'Le Kef', 'Mahdia', 'La Manouba', 'Médenine', 'Monastir', 'Nabeul', 'Sfax', 'Sidi Bouzid', 'Siliana', 'Sousse', 'Tataouine', 'Tozeur', 'Tunis', 'Zaghouan'];

@Component({
  selector: 'app-checkout',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './checkout.html',
  // Les styles du thème ciblent ces classes comme ancêtres (anciennes classes du <body>).
  host: { class: 'page-information page-contact page-checkout page-content-wide', style: 'display: block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Checkout {
  protected readonly pageLinks = inject(PageVisibilityService);
  protected readonly cart = inject(CartService);
  private readonly router = inject(Router);

  protected readonly settings = inject(SiteSettingsService);
  protected readonly format = (cents: number) => formatCents(cents, this.settings.currency());
  protected readonly governorates = GOVERNORATES;
  protected readonly status = signal('');

  protected readonly form = inject(FormBuilder).nonNullable.group({
    fullName: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)]],
    phone: ['', [Validators.required, Validators.pattern(/^(?:(?:\+|00)216 ?)?[0-9]{2} ?[0-9]{3} ?[0-9]{3}$/)]],
    email: ['', [Validators.email, Validators.maxLength(120)]],
    fiscalId: ['', Validators.maxLength(30)],
    cin: ['', [Validators.pattern(/^[0-9]{8}$/)]],
    governorate: ['', Validators.required],
    city: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(80)]],
    address: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(250)]],
    note: ['', Validators.maxLength(500)],
    terms: [false, Validators.requiredTrue],
  });

  protected invalid(name: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || this.submitted);
  }

  private submitted = false;

  protected async submit(): Promise<void> {
    if (this.cart.submitting()) return;
    if (!this.cart.items().length) {
      this.status.set('Votre panier est vide. Ajoutez un produit avant de commander.');
      return;
    }
    this.submitted = true;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.status.set('Veuillez corriger les champs signalés.');
      return;
    }
    const { fullName, phone, email, fiscalId, cin, governorate, city, address, note } = this.form.getRawValue();
    this.status.set('Enregistrement de votre commande...');
    try {
      await this.cart.placeOrder({
        customer: { fullName: fullName.trim(), phone: phone.trim(), email: email.trim() },
        shipping: { governorate, city: city.trim(), address: address.trim(), note: note.trim() },
        ...(fiscalId.trim() ? { fiscalId: fiscalId.trim() } : {}),
        ...(cin.trim() ? { cin: cin.trim() } : {}),
      });
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.status.set(`${error.message} Votre panier est conserve.`);
      return;
    }
    await this.router.navigateByUrl('/commande-confirmee');
  }
}
