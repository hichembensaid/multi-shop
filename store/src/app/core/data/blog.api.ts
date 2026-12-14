import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { API_CONFIG } from '../api/api-config';
import { mapBlog } from '../api/strapi-mappers';
import { StrapiClient } from '../api/strapi-client';
import { Page, StrapiBlockNode, StrapiBlog, StrapiBlogCategory } from '../api/strapi.types';
import { BlogArticle } from '../models/blog';

export type BlogEntry = BlogArticle & {
  slug: string;
  categorySlug: string;
  categoryDocumentId?: string;
  blocks: StrapiBlockNode[];
};
export interface BlogCategoryEntry { documentId: string; slug: string; label: string }

@Injectable({ providedIn: 'root' })
export class BlogApi {
  private readonly client = inject(StrapiClient);
  private readonly origin = inject(API_CONFIG).mediaUrl;

  articles(options: { page?: number; pageSize?: number; featured?: boolean; categoryDocumentId?: string } = {}): Observable<Page<BlogEntry>> {
    return this.client
      .list<StrapiBlog>('blogs', {
        page: options.page,
        pageSize: options.pageSize ?? 12,
        extra: { isFeatured: options.featured ? true : undefined, categoryDocumentId: options.categoryDocumentId },
      })
      .pipe(map((page) => ({ ...page, items: page.items.map((entry) => this.entry(entry)) })));
  }

  article(slug: string): Observable<BlogEntry> {
    return this.client.one<StrapiBlog>(`blogs/${slug}`).pipe(map((entry) => this.entry(entry)));
  }

  categories(): Observable<BlogCategoryEntry[]> {
    return this.client
      .list<StrapiBlogCategory>('blog-categories', { pageSize: 100 })
      .pipe(map((page) => page.items.filter((c) => c.isActive !== false)
        .map((c) => ({ documentId: c.documentId, slug: c.slug, label: c.name }))));
  }

  private entry(entry: StrapiBlog): BlogEntry {
    return {
      ...mapBlog(entry, this.origin),
      categorySlug: entry.category?.slug ?? '',
      categoryDocumentId: entry.category?.documentId,
      blocks: entry.content ?? [],
    };
  }
}
