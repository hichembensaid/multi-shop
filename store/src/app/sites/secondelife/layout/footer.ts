import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { Footer } from '../../../layout/footer/footer';
import { BrandLogo } from '../../../shared/brand-logo/brand-logo';

@Component({
  selector: 'app-footer',
  imports: [RouterLink, RouterLinkActive, BrandLogo],
  templateUrl: './footer.html',
  host: { style: 'display: contents', 'data-view': 'secondelife' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SecondeLifeFooter extends Footer {
  protected override readonly universes: { label: string; cat: string | null }[] = [
    { label: 'Mobilier', cat: 'secondelife-mobilier' },
  ];
}
