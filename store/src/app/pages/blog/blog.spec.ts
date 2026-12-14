import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { PageVisibilityService } from '../../core/data/page-visibility.service';
import { BlogArticle } from '../blog-article/blog-article';
import { Blog } from './blog';
import { PageHeaderService } from '../../core/page-header.service';

describe('Dynamic blog', () => {
  let http: HttpTestingController;
  const category = {
    id: 1,
    documentId: 'cat-one',
    slug: 'conseils',
    name: 'Conseils',
    isActive: true,
  };
  const article = {
    id: 1,
    documentId: 'post-one',
    slug: 'choisir-un-canape',
    title: 'Choisir un canape',
    image: '/uploads/product/canape.jpg',
    authorName: 'Equipe',
    readingTime: 4,
    category,
    content: [
      { type: 'paragraph', children: [{ type: 'text', text: 'Un contenu venant de Strapi.' }] },
    ],
  };
  const params = new BehaviorSubject(convertToParamMap({}));
  const slugs = new BehaviorSubject(convertToParamMap({ slug: article.slug }));
  const response = (data: unknown[], page = 1, pageCount = 1) => ({
    data,
    meta: { pagination: { page, pageSize: 12, pageCount, total: data.length } },
  });

  beforeEach(() => {
    params.next(convertToParamMap({}));
    slugs.next(convertToParamMap({ slug: article.slug }));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { queryParamMap: params, paramMap: slugs } },
        { provide: PageVisibilityService, useValue: { isVisible: () => true } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('renders API cards in grid with real media and slug links without layout controls', async () => {
    const fixture = TestBed.createComponent(Blog);
    http.expectOne((req) => req.url === '/api/blog-categories').flush(response([category]));
    http.expectOne((req) => req.url === '/api/blogs').flush(response([article]));
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.textContent).toContain(article.title);
    expect(element.querySelector('.post-img img')?.getAttribute('src')).toBe(article.image);
    expect(element.querySelector('.post-title a')?.getAttribute('href')).toBe(
      `/blog/conseils/${article.slug}`,
    );
    expect(element.querySelector('h1')?.textContent).toBe('Blog');
    expect(element.querySelector('.layout-options')).toBeNull();
    expect(element.querySelector('.list-card')).toBeNull();
    expect(element.querySelector('.post-meta')?.textContent).toContain('Equipe');
    expect(element.querySelectorAll('.read-more-btn')).toHaveLength(1);
    expect(element.querySelector('.post-content .read-more-btn')).not.toBeNull();
  });

  it('keeps an article without an image readable with its action inside the content', async () => {
    const fixture = TestBed.createComponent(Blog);
    http.expectOne((req) => req.url === '/api/blog-categories').flush(response([category]));
    http.expectOne((req) => req.url === '/api/blogs').flush(response([{ ...article, image: null }]));
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.post-img')).toBeNull();
    expect(fixture.nativeElement.querySelector('.post-content')?.textContent).toContain(article.title);
    expect(fixture.nativeElement.querySelector('.post-content .read-more-btn')).not.toBeNull();
  });

  it('shows an explicit empty state without demonstration articles', async () => {
    const fixture = TestBed.createComponent(Blog);
    http.expectOne((req) => req.url === '/api/blog-categories').flush(response([]));
    http.expectOne((req) => req.url === '/api/blogs').flush(response([]));
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Aucun article disponible pour le moment');
    expect(fixture.nativeElement.querySelector('app-blog-card')).toBeNull();
  });

  it('passes category and page to the API and preserves category in pagination', async () => {
    slugs.next(convertToParamMap({ category: 'conseils' }));
    params.next(convertToParamMap({ page: '2' }));
    const fixture = TestBed.createComponent(Blog);
    http.expectOne((req) => req.url === '/api/blog-categories').flush(response([category]));
    const request = http.expectOne((req) => req.url === '/api/blogs');
    expect(request.request.params.get('categoryDocumentId')).toBe('cat-one');
    expect(request.request.params.get('pagination[page]')).toBe('2');
    request.flush(response([article], 2, 3));
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('h1')?.textContent).toBe('Conseils');
    const next: HTMLAnchorElement = fixture.nativeElement.querySelector(
      'nav[aria-label="Pagination du blog"] a:last-child',
    );
    expect(next.getAttribute('href')).toContain('/blog/conseils?');
    expect(next.getAttribute('href')).toContain('page=3');
    expect(TestBed.inject(PageHeaderService).override()?.config.crumbs).toEqual([
      { label: 'Accueil', link: '/' },
      { label: 'Blog', link: '/blog' },
      { label: 'Conseils' },
    ]);
    params.next(convertToParamMap({}));
    http.expectOne((req) => req.url === '/api/blog-categories').flush(response([category]));
    const filtered = http.expectOne((req) => req.url === '/api/blogs');
    expect(filtered.request.params.get('pagination[page]')).toBe('1');
    filtered.flush(response([]));
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('h1')?.textContent).toBe('Conseils');
    expect(fixture.nativeElement.textContent).toContain('dans cette catégorie');
  });

  it('distinguishes API errors from empty data and retries', async () => {
    const fixture = TestBed.createComponent(Blog);
    http
      .expectOne((req) => req.url === '/api/blog-categories')
      .flush({}, { status: 403, statusText: 'Forbidden' });
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('La requête a été refusée');
    expect(fixture.nativeElement.textContent).not.toContain('Aucun article');
    fixture.nativeElement.querySelector('button').click();
    http.expectOne((req) => req.url === '/api/blog-categories').flush(response([category]));
    http.expectOne((req) => req.url === '/api/blogs').flush(response([article]));
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain(article.title);
  });

  it('rejects an unknown category instead of displaying all posts', async () => {
    slugs.next(convertToParamMap({ category: 'unknown' }));
    const fixture = TestBed.createComponent(Blog);
    http.expectOne((req) => req.url === '/api/blog-categories').flush(response([category]));
    http.expectNone((req) => req.url === '/api/blogs');
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Catégorie de blog introuvable');
  });

  it('loads rich article content once and links related posts without including itself', async () => {
    slugs.next(convertToParamMap({ category: 'conseils', slug: article.slug }));
    const fixture = TestBed.createComponent(BlogArticle);
    http.expectOne(`/api/blogs/${article.slug}`).flush({ data: article });
    const related = http.expectOne((req) => req.url === '/api/blogs');
    expect(related.request.params.get('categoryDocumentId')).toBe(category.documentId);
    related.flush(
      response([article, { ...article, slug: 'entretenir-un-canape', title: 'Entretien' }]),
    );
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('h1')?.textContent).toBe(article.title);
    expect(TestBed.inject(PageHeaderService).override()?.config).toEqual({
      title: article.title,
      back: '/blog/conseils',
      crumbs: [
        { label: 'Accueil', link: '/' },
        { label: 'Blog', link: '/blog' },
        { label: 'Conseils', link: '/blog/conseils' },
        { label: article.title },
      ],
    });
    expect(fixture.nativeElement.textContent).toContain('Un contenu venant de Strapi.');
    const links = fixture.nativeElement.querySelectorAll('.blog-related-list a');
    expect(links.length).toBe(1);
    expect(links[0].getAttribute('href')).toBe('/blog/conseils/entretenir-un-canape');
    expect(fixture.nativeElement.querySelector('.blog-article-category')?.getAttribute('href')).toBe('/blog/conseils');
    slugs.next(convertToParamMap({ category: 'conseils', slug: 'entretenir-un-canape' }));
    http
      .expectOne('/api/blogs/entretenir-un-canape')
      .flush({ data: { ...article, slug: 'entretenir-un-canape', title: 'Entretien' } });
    http.expectOne((req) => req.url === '/api/blogs').flush(response([]));
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('h1')?.textContent).toBe('Entretien');
    expect(fixture.nativeElement.querySelector('.blog-related')).toBeNull();
    expect(TestBed.inject(PageHeaderService).override()?.config.crumbs.at(-1)?.label).toBe('Entretien');
    fixture.destroy();
    expect(TestBed.inject(PageHeaderService).override()).toBeNull();
  });

  it('shows missing or unpublished article instead of static content', async () => {
    const fixture = TestBed.createComponent(BlogArticle);
    http
      .expectOne(`/api/blogs/${article.slug}`)
      .flush({}, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Article introuvable ou non publié.');
    expect(fixture.nativeElement.querySelector('article')).toBeNull();
    http.expectNone((req) => req.url === '/api/blogs');
  });

  it('rejects an article URL with the wrong category', async () => {
    slugs.next(convertToParamMap({ category: 'wrong-category', slug: article.slug }));
    const fixture = TestBed.createComponent(BlogArticle);
    http.expectOne(`/api/blogs/${article.slug}`).flush({ data: article });
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Article introuvable ou non publié.');
    expect(fixture.nativeElement.querySelector('article')).toBeNull();
    http.expectNone((req) => req.url === '/api/blogs');
  });
});
