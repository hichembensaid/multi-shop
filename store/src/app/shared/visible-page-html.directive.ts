import { DOCUMENT } from '@angular/common';
import { computed, Directive, inject, input, SecurityContext } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { PageVisibilityService } from '../core/data/page-visibility.service';

@Directive({
  selector: '[visiblePageHtml]',
  host: { '[innerHTML]': 'visibleHtml()' },
})
export class VisiblePageHtml {
  readonly visiblePageHtml = input.required<string>();
  private readonly document = inject(DOCUMENT);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly pageLinks = inject(PageVisibilityService);

  protected readonly visibleHtml = computed(() => {
    const template = this.document.createElement('template');
    template.innerHTML = this.sanitizer.sanitize(SecurityContext.HTML, this.visiblePageHtml()) ?? '';
    for (const link of template.content.querySelectorAll<HTMLAnchorElement>('a[href]')) {
      if (!this.pageLinks.isVisible(link.getAttribute('href') ?? '')) link.replaceWith(...link.childNodes);
    }
    return template.innerHTML;
  });
}
