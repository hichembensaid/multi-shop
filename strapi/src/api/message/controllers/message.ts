import { factories } from '@strapi/strapi';
import { ContactMessageError, parseContactMessage } from '../../../utils/contact-message';
import { ContactProofVerifier, ContactProtectionError, contactClientIp } from '../../../utils/contact-protection';

export default factories.createCoreController('api::message.message', ({ strapi }) => {
  const keys = strapi.config.get<string[]>('server.app.keys');
  const proofs = new ContactProofVerifier(keys?.[0]);
  return {
    async challenge(ctx) {
      ctx.set('Cache-Control', 'no-store');
      return { data: proofs.issue(contactClientIp(ctx)) };
    },

    async submit(ctx) {
      let data: ReturnType<typeof parseContactMessage>;
      try {
        data = parseContactMessage(ctx.request.body);
        const website: unknown = ctx.request.body.website;
        if (website !== undefined && website !== '') throw new ContactProtectionError('La verification anti-robot est invalide.');
        proofs.consume(ctx.request.body.proof, contactClientIp(ctx));
      } catch (error) {
        if (error instanceof ContactMessageError) return ctx.badRequest(error.message);
        if (error instanceof ContactProtectionError) {
          if (error.status === 429) {
            ctx.set('Retry-After', '300');
            ctx.status = 429;
            return { error: { status: 429, name: 'TooManyRequestsError', message: error.message } };
          }
          return ctx.badRequest(error.message);
        }
        throw error;
      }
      const created = await strapi.documents('api::message.message').create({ data });
      ctx.status = 201;
      // The public endpoint returns only a receipt, never the private correspondence.
      return { data: { documentId: created.documentId } };
    },

    async find(ctx) {
      ctx.query.sort = ['createdAt:desc', 'id:desc'];
      return super.find(ctx);
    },

    async markRead(ctx) {
      const documents = strapi.documents('api::message.message');
      const current = await documents.findOne({ documentId: ctx.params.id });
      if (!current) return ctx.notFound('Message introuvable.');
      const updated = current.isRead ? current : await documents.update({
        documentId: ctx.params.id, data: { isRead: true },
      });
      return this.transformResponse(await this.sanitizeOutput(updated, ctx));
    },
  };
});
