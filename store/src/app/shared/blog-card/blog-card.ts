import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BlogLayout } from '../../core/models/blog';
import { BlogEntry } from '../../core/data/blog.api';

@Component({
  selector: 'app-blog-card',
  imports: [RouterLink],
  templateUrl: './blog-card.html',
  host: { style: 'display: contents' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BlogCard {
  readonly post = input.required<BlogEntry>();
  readonly layout = input<BlogLayout>('grid');
  protected readonly link = computed(() => ['/blog', this.post().categorySlug, this.post().slug]);

}
