import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-product-highlight',
  template: `<p class="product-highlight" aria-hidden="true"><i class="ti ti-sparkles"></i></p>`,
  styles: `
    .product-highlight {
      position: relative;
      display: flex;
      flex: 1 1 auto;
      align-items: center;
      justify-content: center;
      gap: 0.5rem;
      min-width: 0;
      margin: 0.5rem 0;
      overflow: hidden;
    }
    .product-highlight::before,
    .product-highlight::after {
      content: '';
      flex: 1 1 0;
      height: 1px;
      background: linear-gradient(90deg, transparent, var(--color-warning), transparent);
      background-size: 200% 100%;
      opacity: 0.75;
      animation: highlight-shimmer 3.2s linear infinite;
    }
    .product-highlight::after {
      animation-direction: reverse;
    }
    .product-highlight i {
      flex: 0 0 auto;
      color: var(--color-warning);
      font-size: 1rem;
      animation: highlight-twinkle 2.4s ease-in-out infinite;
    }
    @keyframes highlight-shimmer {
      from { background-position: 200% 0; }
      to { background-position: -200% 0; }
    }
    @keyframes highlight-twinkle {
      0%, 100% { transform: scale(1) rotate(0); opacity: 0.8; }
      50% { transform: scale(1.25) rotate(12deg); opacity: 1; }
    }
    @media (max-width: 575.98px) {
      .product-highlight { gap: 0.35rem; }
      .product-highlight i { font-size: 0.875rem; }
    }
    @media (prefers-reduced-motion: reduce) {
      .product-highlight::before,
      .product-highlight::after,
      .product-highlight i { animation: none; }
    }
  `,
  host: { style: 'display: contents' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductHighlight {}
